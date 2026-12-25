"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoadmapViewMode } from "@/lib/roadmap/layout";
import { areViewportsEqual, type CanvasViewport } from "@/lib/roadmap/semantic-zoom";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  DEFAULT_ROADMAP_VIEW,
  upsertViewportForMode,
  type RoadmapViewportState,
} from "@/lib/storage/viewport";

export interface RoadmapViewportPersistence {
  savedViewportState: RoadmapViewportState | null;
  viewportHydrated: boolean;
  isViewportPersisted: boolean;
  storageStatus: "loading" | "ready" | "memory-only" | "read-failed" | "write-failed";
  resetViewport: () => void;
  retryLoad: () => void;
  retrySave: () => void;
  revision: number;
  commitViewport: (mode: RoadmapViewMode, viewport: CanvasViewport) => void;
}

export function useRoadmapViewportPersistence(
  expandedTopicIds: ReadonlySet<string>,
  onRestore: (state: RoadmapViewportState) => RoadmapViewportState,
): RoadmapViewportPersistence {
  const [savedViewportState, setSavedViewportState] =
    useState<RoadmapViewportState | null>(null);
  const [viewportHydrated, setViewportHydrated] = useState(false);
  const [pendingViewportSaves, setPendingViewportSaves] = useState(0);
  const [storageStatus, setStorageStatus] =
    useState<RoadmapViewportPersistence["storageStatus"]>("loading");
  const [durable, setDurable] = useState(false);
  const savedViewportStateRef = useRef<RoadmapViewportState | null>(null);
  const saveFailedRef = useRef(false);
  const onRestoreRef = useRef(onRestore);

  useEffect(() => {
    onRestoreRef.current = onRestore;
  }, [onRestore]);

  const loadViewport = useCallback(
    (isCancelled: () => boolean = () => false) => {
      const repository = getDepthRepository();

      void repository
        .getViewportState()
        .then((restored) => {
          if (isCancelled()) {
            return;
          }
          if (restored) {
            const normalized = onRestoreRef.current(restored);
            savedViewportStateRef.current = normalized;
            setSavedViewportState(normalized);
          }
          setDurable(repository.durable);
          setStorageStatus(repository.durable ? "ready" : "memory-only");
        })
        .catch(() => {
          if (!isCancelled()) {
            setStorageStatus(repository.durable ? "read-failed" : "memory-only");
          }
        })
        .finally(() => {
          if (!isCancelled()) {
            setViewportHydrated(true);
          }
        });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    loadViewport(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadViewport]);

  const [revision, setRevision] = useState(0);
  const revisionRef = useRef(0);
  const save = useCallback((nextState: RoadmapViewportState) => {
    savedViewportStateRef.current = nextState;
    setSavedViewportState(nextState);
    setPendingViewportSaves((count) => count + 1);

    const repository = getDepthRepository();
    void repository
      .saveViewportState(nextState)
      .then(() => {
        saveFailedRef.current = false;
        setStorageStatus(repository.durable ? "ready" : "memory-only");
      })
      .catch(() => {
        saveFailedRef.current = true;
        setStorageStatus((status) => status === "read-failed" ? status : "write-failed");
      })
      .finally(() => {
        setPendingViewportSaves((count) => Math.max(0, count - 1));
      });
  }, []);

  const resetViewport = useCallback(() => {
    // Ignore late camera animations from the canvas being replaced.
    setRevision(++revisionRef.current);
    save({ viewMode: DEFAULT_ROADMAP_VIEW, viewports: {}, updatedAt: new Date().toISOString() });
  }, [save]);

  const retryLoad = useCallback(() => {
    loadViewport();
  }, [loadViewport]);

  const retrySave = useCallback(() => {
    const pending = savedViewportStateRef.current;
    if (pending) {
      save(pending);
    }
  }, [save]);

  const commitViewport = useCallback(
    (mode: RoadmapViewMode, viewport: CanvasViewport) => {
      if (revision !== revisionRef.current) return;
      const current = savedViewportStateRef.current;
      const savedIds = current?.expandedTopicIds ?? [];
      const sameLayout = savedIds.length === expandedTopicIds.size &&
        savedIds.every((id) => expandedTopicIds.has(id));
      if (
        current &&
        sameLayout &&
        current.viewMode === mode &&
        areViewportsEqual(current.viewports[mode], viewport) &&
        !saveFailedRef.current
      ) {
        return;
      }

      // Coordinates from either view are only valid for the layout that produced them.
      const nextState = upsertViewportForMode(sameLayout ? current : null, mode, viewport);
      nextState.expandedTopicIds = [...expandedTopicIds];
      save(nextState);
    },
    [expandedTopicIds, revision, save],
  );

  return {
    revision,
    resetViewport,
    retryLoad,
    retrySave,
    savedViewportState,
    viewportHydrated,
    isViewportPersisted:
      durable &&
      pendingViewportSaves === 0 &&
      storageStatus !== "read-failed" &&
      storageStatus !== "write-failed",
    storageStatus,
    commitViewport,
  };
}
