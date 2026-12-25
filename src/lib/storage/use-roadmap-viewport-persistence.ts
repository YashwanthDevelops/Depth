"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoadmapViewMode } from "@/lib/roadmap/layout";
import { areViewportsEqual, type CanvasViewport } from "@/lib/roadmap/semantic-zoom";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  upsertViewportForMode,
  type RoadmapViewportState,
} from "@/lib/storage/viewport";

export interface RoadmapViewportPersistence {
  savedViewportState: RoadmapViewportState | null;
  viewportHydrated: boolean;
  isViewportPersisted: boolean;
  commitViewport: (mode: RoadmapViewMode, viewport: CanvasViewport) => void;
}

export function useRoadmapViewportPersistence(
  onRestoreViewMode: (viewMode: RoadmapViewMode) => void,
): RoadmapViewportPersistence {
  const [savedViewportState, setSavedViewportState] =
    useState<RoadmapViewportState | null>(null);
  const [viewportHydrated, setViewportHydrated] = useState(false);
  const [pendingViewportSaves, setPendingViewportSaves] = useState(0);
  const savedViewportStateRef = useRef<RoadmapViewportState | null>(null);
  const onRestoreViewModeRef = useRef(onRestoreViewMode);

  useEffect(() => {
    onRestoreViewModeRef.current = onRestoreViewMode;
  }, [onRestoreViewMode]);

  useEffect(() => {
    let cancelled = false;
    const repository = getDepthRepository();

    void repository
      .getViewportState()
      .then((restored) => {
        if (cancelled) {
          return;
        }
        if (restored) {
          savedViewportStateRef.current = restored;
          setSavedViewportState(restored);
          onRestoreViewModeRef.current(restored.viewMode);
        }
      })
      .catch(() => {
        // Non-fatal: fall back to default fitted view if storage read fails
      })
      .finally(() => {
        if (!cancelled) {
          setViewportHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const commitViewport = useCallback(
    (mode: RoadmapViewMode, viewport: CanvasViewport) => {
      const current = savedViewportStateRef.current;
      if (
        current &&
        current.viewMode === mode &&
        areViewportsEqual(current.viewports[mode], viewport)
      ) {
        return;
      }

      const nextState = upsertViewportForMode(current, mode, viewport);
      savedViewportStateRef.current = nextState;
      setSavedViewportState(nextState);
      setPendingViewportSaves((count) => count + 1);

      const repository = getDepthRepository();
      void repository
        .saveViewportState(nextState)
        .catch(() => {
          // Non-fatal: keep in-memory state if storage write fails
        })
        .finally(() => {
          setPendingViewportSaves((count) => Math.max(0, count - 1));
        });
    },
    [],
  );

  return {
    savedViewportState,
    viewportHydrated,
    isViewportPersisted: pendingViewportSaves === 0,
    commitViewport,
  };
}
