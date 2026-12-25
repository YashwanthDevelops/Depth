"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDepthRepository } from "@/lib/storage/repository";
import {
  createShellPreferences,
  DEFAULT_SHELL_PREFERENCES,
} from "@/lib/storage/shell-preferences";

export interface ShellPreferencesPersistence {
  railCollapsed: boolean;
  preferencesHydrated: boolean;
  setRailCollapsed: (next: boolean | ((previous: boolean) => boolean)) => void;
  setRailCollapsedTransient: (collapsed: boolean) => void;
}

export function useShellPreferences(): ShellPreferencesPersistence {
  const [railCollapsed, setRailCollapsedState] = useState<boolean>(
    !DEFAULT_SHELL_PREFERENCES.railExpanded,
  );
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);
  const railCollapsedRef = useRef(railCollapsed);
  const userChangedRailRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const repository = getDepthRepository();

    void repository
      .getShellPreferences()
      .then((saved) => {
        if (cancelled || userChangedRailRef.current || !saved) {
          return;
        }
        const nextCollapsed = !saved.railExpanded;
        railCollapsedRef.current = nextCollapsed;
        setRailCollapsedState(nextCollapsed);
      })
      .catch(() => {
        // Keep the compact 56px icon rail default if preferences cannot be read.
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

      const repository = getDepthRepository();
      void repository
        .saveShellPreferences(createShellPreferences(!resolved))
        .catch(() => {
          // Non-fatal: the active session still reflects the toggled rail state.
        });
    },
    [],
  );

  const setRailCollapsedTransient = useCallback((collapsed: boolean) => {
    railCollapsedRef.current = collapsed;
    setRailCollapsedState(collapsed);
  }, []);

  return {
    railCollapsed,
    preferencesHydrated,
    setRailCollapsed,
    setRailCollapsedTransient,
  };
}
