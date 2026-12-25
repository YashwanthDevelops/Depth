"use client";

import { useCallback, useEffect, useState } from "react";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  createShellPreferencesController,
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
  const [controller] = useState(() =>
    createShellPreferencesController(getDepthRepository()),
  );
  const [snapshot, setSnapshot] = useState<ShellPreferencesSnapshot>(() =>
    controller.getSnapshot(),
  );

  useEffect(() => {
    let cancelled = false;
    void controller.hydrate().then((nextSnapshot) => {
      if (!cancelled) {
        setSnapshot(nextSnapshot);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [controller]);

  const setRailCollapsed = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      const nextSnapshot = controller.setRailExpanded((previousExpanded) => {
        const nextCollapsed =
          typeof next === "function" ? next(!previousExpanded) : next;
        return !nextCollapsed;
      });
      setSnapshot(nextSnapshot);
    },
    [controller],
  );

  const setRailCollapsedTransient = useCallback(
    (collapsed: boolean) => {
      setSnapshot(controller.setRailExpandedTransient(!collapsed));
    },
    [controller],
  );

  const setRightPanelWidth = useCallback(
    (
      next: number | ((previous: number) => number),
      options?: { persist?: boolean },
    ) => {
      setSnapshot(controller.setRightPanelWidth(next, options));
    },
    [controller],
  );

  const setMinimapVisible = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      setSnapshot(controller.setMinimapVisible(next));
    },
    [controller],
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
