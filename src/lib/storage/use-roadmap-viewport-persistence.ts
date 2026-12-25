"use client";

import { useCallback, useEffect, useState } from "react";
import type { RoadmapViewMode } from "@/lib/roadmap/layout";
import { areViewportsEqual, type CanvasViewport } from "@/lib/roadmap/semantic-zoom";
import { getDepthRepository, type DepthRepository } from "@/lib/storage/repository";
import {
  DEFAULT_ROADMAP_VIEW,
  upsertViewportForMode,
  type RoadmapViewportState,
} from "@/lib/storage/viewport";

export type RoadmapViewportRepositoryPort = Pick<
  DepthRepository,
  "durable" | "getViewportState" | "saveViewportState"
>;

export type RoadmapViewportStorageStatus =
  | "loading"
  | "ready"
  | "memory-only"
  | "read-failed"
  | "write-failed";

export interface RoadmapViewportPersistenceSnapshot {
  savedViewportState: RoadmapViewportState | null;
  viewportHydrated: boolean;
  isViewportPersisted: boolean;
  storageStatus: RoadmapViewportStorageStatus;
  revision: number;
}

export interface RoadmapViewportPersistence
  extends RoadmapViewportPersistenceSnapshot {
  resetViewport: () => void;
  retryLoad: () => void;
  retrySave: () => void;
  commitViewport: (mode: RoadmapViewMode, viewport: CanvasViewport) => void;
}

export interface RoadmapViewportPersistenceController {
  getSnapshot: () => RoadmapViewportPersistenceSnapshot;
  subscribe: (
    listener: (snapshot: RoadmapViewportPersistenceSnapshot) => void,
  ) => () => void;
  mount: () => void;
  unmount: () => void;
  setOnRestore: (
    onRestore: (state: RoadmapViewportState) => RoadmapViewportState,
  ) => void;
  resetViewport: () => void;
  retryLoad: () => void;
  retrySave: () => void;
  commitViewport: (
    mode: RoadmapViewMode,
    viewport: CanvasViewport,
    expandedTopicIds: ReadonlySet<string>,
    renderRevision?: number,
  ) => void;
  whenIdle: () => Promise<void>;
}

export function createRoadmapViewportPersistenceController(
  repository: RoadmapViewportRepositoryPort,
  initialOnRestore: (state: RoadmapViewportState) => RoadmapViewportState,
): RoadmapViewportPersistenceController {
  let savedViewportState: RoadmapViewportState | null = null;
  let viewportHydrated = false;
  let pendingViewportSaves = 0;
  let storageStatus: RoadmapViewportStorageStatus = "loading";
  let durable = false;
  let readFailed = false;
  let saveFailed = false;
  let onRestore = initialOnRestore;
  let mounted = false;
  let loadGeneration = 0;
  let revision = 0;
  let loadPromise: Promise<void> = Promise.resolve();
  let savePromise: Promise<void> = Promise.resolve();
  const listeners = new Set<
    (snapshot: RoadmapViewportPersistenceSnapshot) => void
  >();

  const buildSnapshot = (): RoadmapViewportPersistenceSnapshot => ({
    savedViewportState,
    viewportHydrated,
    isViewportPersisted:
      durable &&
      pendingViewportSaves === 0 &&
      storageStatus !== "read-failed" &&
      storageStatus !== "write-failed",
    storageStatus,
    revision,
  });

  let snapshot = buildSnapshot();

  const emit = () => {
    snapshot = buildSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  const loadViewport = (remountOnRestore: boolean) => {
    const generation = ++loadGeneration;

    loadPromise = repository
      .getViewportState()
      .then((restored) => {
        if (!mounted || generation !== loadGeneration) {
          return;
        }
        readFailed = false;
        if (restored) {
          const normalized = onRestore(restored);
          savedViewportState = normalized;
          if (remountOnRestore) {
            revision += 1;
          }
        }
        storageStatus = !repository.durable
          ? "memory-only"
          : saveFailed
            ? "write-failed"
            : "ready";
      })
      .catch(() => {
        if (mounted && generation === loadGeneration) {
          readFailed = repository.durable;
          storageStatus = repository.durable ? "read-failed" : "memory-only";
        }
      })
      .finally(() => {
        if (mounted && generation === loadGeneration) {
          durable = repository.durable;
          viewportHydrated = true;
          emit();
        }
      });
  };

  const save = (nextState: RoadmapViewportState) => {
    savedViewportState = nextState;
    pendingViewportSaves += 1;
    emit();

    const currentSave = repository
      .saveViewportState(nextState)
      .then(() => {
        saveFailed = false;
        durable = repository.durable;
        storageStatus = repository.durable ? "ready" : "memory-only";
      })
      .catch(() => {
        saveFailed = true;
        storageStatus =
          storageStatus === "read-failed" ? storageStatus : "write-failed";
      })
      .finally(() => {
        pendingViewportSaves = Math.max(0, pendingViewportSaves - 1);
        emit();
      });

    savePromise = Promise.all([savePromise, currentSave]).then(() => undefined);
  };

  const resetViewport = () => {
    // Discard pending reads and camera animations from before the reset.
    loadGeneration += 1;
    viewportHydrated = true;
    readFailed = false;
    revision += 1;
    save({
      viewMode: DEFAULT_ROADMAP_VIEW,
      viewports: {},
      updatedAt: new Date().toISOString(),
    });
  };

  const retryLoad = () => {
    loadViewport(true);
  };

  const retrySave = () => {
    if (savedViewportState) {
      save(savedViewportState);
    }
  };

  const commitViewport = (
    mode: RoadmapViewMode,
    viewport: CanvasViewport,
    expandedTopicIds: ReadonlySet<string>,
    renderRevision: number = revision,
  ) => {
    if (renderRevision !== revision || readFailed) return;
    const current = savedViewportState;
    const savedIds = current?.expandedTopicIds ?? [];
    const sameLayout =
      savedIds.length === expandedTopicIds.size &&
      savedIds.every((id) => expandedTopicIds.has(id));
    if (
      current &&
      sameLayout &&
      current.viewMode === mode &&
      areViewportsEqual(current.viewports[mode], viewport) &&
      !saveFailed
    ) {
      return;
    }

    // Coordinates from either view are only valid for the layout that produced them.
    const nextState = upsertViewportForMode(
      sameLayout ? current : null,
      mode,
      viewport,
    );
    nextState.expandedTopicIds = [...expandedTopicIds];
    save(nextState);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    mount() {
      mounted = true;
      loadViewport(false);
    },
    unmount() {
      mounted = false;
      loadGeneration += 1;
    },
    setOnRestore(nextOnRestore) {
      onRestore = nextOnRestore;
    },
    resetViewport,
    retryLoad,
    retrySave,
    commitViewport,
    whenIdle: async () => {
      await loadPromise;
      await savePromise;
    },
  };
}

export function useRoadmapViewportPersistence(
  expandedTopicIds: ReadonlySet<string>,
  onRestore: (state: RoadmapViewportState) => RoadmapViewportState,
): RoadmapViewportPersistence {
  const [controller] = useState(() =>
    createRoadmapViewportPersistenceController(getDepthRepository(), onRestore),
  );
  const [snapshot, setSnapshot] = useState<RoadmapViewportPersistenceSnapshot>(
    () => controller.getSnapshot(),
  );

  useEffect(() => {
    controller.setOnRestore(onRestore);
  }, [controller, onRestore]);

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.mount();

    return () => {
      unsubscribe();
      controller.unmount();
    };
  }, [controller]);

  const commitViewport = useCallback(
    (mode: RoadmapViewMode, viewport: CanvasViewport) => {
      controller.commitViewport(
        mode,
        viewport,
        expandedTopicIds,
        snapshot.revision,
      );
    },
    [controller, expandedTopicIds, snapshot.revision],
  );

  return {
    revision: snapshot.revision,
    resetViewport: controller.resetViewport,
    retryLoad: controller.retryLoad,
    retrySave: controller.retrySave,
    savedViewportState: snapshot.savedViewportState,
    viewportHydrated: snapshot.viewportHydrated,
    isViewportPersisted: snapshot.isViewportPersisted,
    storageStatus: snapshot.storageStatus,
    commitViewport,
  };
}
