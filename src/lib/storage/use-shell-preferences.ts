"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  clampRightPanelWidth,
  createShellPreferences,
  DEFAULT_SHELL_PREFERENCES,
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
  const [railCollapsed, setRailCollapsedState] = useState<boolean>(
    !DEFAULT_SHELL_PREFERENCES.railExpanded,
  );
  const [rightPanelWidth, setRightPanelWidthState] = useState<number>(
    DEFAULT_SHELL_PREFERENCES.rightPanelWidth,
  );
  const [minimapVisible, setMinimapVisibleState] = useState<boolean>(
    DEFAULT_SHELL_PREFERENCES.minimapVisible,
  );
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);

  const railCollapsedRef = useRef(railCollapsed);
  const rightPanelWidthRef = useRef(rightPanelWidth);
  const minimapVisibleRef = useRef(minimapVisible);

  const userChangedRailRef = useRef(false);
  const userChangedWidthRef = useRef(false);
  const userChangedMinimapRef = useRef(false);

  const persistCurrent = useCallback(() => {
    const repository = getDepthRepository();
    void repository
      .saveShellPreferences(
        createShellPreferences({
          railExpanded: !railCollapsedRef.current,
          rightPanelWidth: rightPanelWidthRef.current,
          minimapVisible: minimapVisibleRef.current,
        }),
      )
      .catch(() => {
        // Non-fatal: the active session still reflects the chosen shell state.
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const repository = getDepthRepository();

    void repository
      .getShellPreferences()
      .then((saved) => {
        if (cancelled || !saved) {
          return;
        }
        if (!userChangedRailRef.current) {
          const nextCollapsed = !saved.railExpanded;
          railCollapsedRef.current = nextCollapsed;
          setRailCollapsedState(nextCollapsed);
        }
        if (!userChangedWidthRef.current) {
          const nextWidth = clampRightPanelWidth(saved.rightPanelWidth);
          rightPanelWidthRef.current = nextWidth;
          setRightPanelWidthState(nextWidth);
        }
        if (!userChangedMinimapRef.current) {
          minimapVisibleRef.current = saved.minimapVisible;
          setMinimapVisibleState(saved.minimapVisible);
        }
      })
      .catch(() => {
        // Keep defaults if preferences cannot be read.
      })
      .finally(() => {
        if (!cancelled) {
          setPreferencesHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setRailCollapsed = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      userChangedRailRef.current = true;
      const resolved =
        typeof next === "function" ? next(railCollapsedRef.current) : next;
      railCollapsedRef.current = resolved;
      setRailCollapsedState(resolved);
      persistCurrent();
    },
    [persistCurrent],
  );

  const setRailCollapsedTransient = useCallback((collapsed: boolean) => {
    railCollapsedRef.current = collapsed;
    setRailCollapsedState(collapsed);
  }, []);

  const setRightPanelWidth = useCallback(
    (
      next: number | ((previous: number) => number),
      options?: { persist?: boolean },
    ) => {
      userChangedWidthRef.current = true;
      const raw =
        typeof next === "function" ? next(rightPanelWidthRef.current) : next;
      const resolved = clampRightPanelWidth(raw);
      rightPanelWidthRef.current = resolved;
      setRightPanelWidthState(resolved);
      if (options?.persist !== false) {
        persistCurrent();
      }
    },
    [persistCurrent],
  );

  const setMinimapVisible = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      userChangedMinimapRef.current = true;
      const resolved =
        typeof next === "function" ? next(minimapVisibleRef.current) : next;
      minimapVisibleRef.current = resolved;
      setMinimapVisibleState(resolved);
      persistCurrent();
    },
    [persistCurrent],
  );

  return {
    railCollapsed,
    rightPanelWidth,
    minimapVisible,
    preferencesHydrated,
    setRailCollapsed,
    setRailCollapsedTransient,
    setRightPanelWidth,
    setMinimapVisible,
  };
}
