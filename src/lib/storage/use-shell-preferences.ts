"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  createShellPreferencesController,
  type ShellPreferencesController,
  type ShellPreferencesSnapshot,
} from "@/lib/storage/shell-preferences";

export interface ShellPreferencesPersistence {
  railCollapsed: boolean;
  rightPanelWidth: number;
  minimapVisible: boolean;
  preferencesHydrated: boolean;
  setRailCollapsed: (next: boolean | ((previous: boolean) => boolean)) => void;
  setRailCollapsedTransient: (collapsed: boolean) => void;
  setRightPanelWidth: (
    next: number | ((previous: number) => number),
    options?: { persist?: boolean },
  ) => void;
  setMinimapVisible: (next: boolean | ((previous: boolean) => boolean)) => void;
}

export function useShellPreferences(): ShellPreferencesPersistence {
  const controllerRef = useRef<ShellPreferencesController | null>(null);
  const getController = useCallback(() => {
    controllerRef.current ??= createShellPreferencesController(getDepthRepository());
    return controllerRef.current;
  }, []);

  const [snapshot, setSnapshot] = useState<ShellPreferencesSnapshot>(() =>
    getController().getSnapshot(),
  );

  useEffect(() => {
    let cancelled = false;
    void getController()
      .hydrate()
      .then((nextSnapshot) => {
        if (!cancelled) {
          setSnapshot(nextSnapshot);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [getController]);

  const setRailCollapsed = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      const nextSnapshot = getController().setRailExpanded((previousExpanded) => {
        const nextCollapsed =
          typeof next === "function" ? next(!previousExpanded) : next;
        return !nextCollapsed;
      });
      setSnapshot(nextSnapshot);
    },
    [getController],
  );

  const setRailCollapsedTransient = useCallback(
    (collapsed: boolean) => {
      setSnapshot(getController().setRailExpandedTransient(!collapsed));
    },
    [getController],
  );

  const setRightPanelWidth = useCallback(
    (
      next: number | ((previous: number) => number),
      options?: { persist?: boolean },
    ) => {
      setSnapshot(getController().setRightPanelWidth(next, options));
    },
    [getController],
  );

  const setMinimapVisible = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      setSnapshot(getController().setMinimapVisible(next));
    },
    [getController],
  );

  return {
    railCollapsed: !snapshot.railExpanded,
    rightPanelWidth: snapshot.rightPanelWidth,
    minimapVisible: snapshot.minimapVisible,
    preferencesHydrated: snapshot.hydrated,
    setRailCollapsed,
    setRailCollapsedTransient,
    setRightPanelWidth,
    setMinimapVisible,
  };
}
