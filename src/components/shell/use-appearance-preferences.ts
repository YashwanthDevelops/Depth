"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
  appearanceKeys,
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE_PREFERENCES,
  isDefaultAppearance,
  readAppearanceFromDataset,
  readAppearancePreferences,
  resetAppearanceStorage,
  writeAppearancePreferences,
  type AppearancePreferences,
  type Density,
  type MotionPreference,
  type Theme,
  type Typography,
  type Visualization,
} from "./appearance-preferences";

export const APPEARANCE_CHANGE_EVENT = "depth:appearance-change";
const APPEARANCE_STORAGE_KEYS = new Set<string>(Object.values(appearanceKeys));

function emitAppearanceChange(next: AppearancePreferences) {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent<AppearancePreferences>(APPEARANCE_CHANGE_EVENT, {
      detail: next,
    }),
  );
}

export function useAppearancePreferences() {
  const [preferences, setPreferences] = useState<AppearancePreferences>(
    DEFAULT_APPEARANCE_PREFERENCES,
  );

  useLayoutEffect(() => {
    const fromDataset = readAppearanceFromDataset(document.documentElement.dataset);
    setPreferences(fromDataset);
  }, []);

  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<AppearancePreferences>).detail;
      if (detail) {
        setPreferences(detail);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && !APPEARANCE_STORAGE_KEYS.has(event.key)) {
        return;
      }
      const next = readAppearancePreferences(window.localStorage);
      applyAppearanceToDocument(document.documentElement, next);
      setPreferences(next);
    };

    window.addEventListener(APPEARANCE_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(APPEARANCE_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const update = useCallback((patch: Partial<AppearancePreferences>) => {
    setPreferences((current) => {
      const next: AppearancePreferences = { ...current, ...patch };
      applyAppearanceToDocument(document.documentElement, next);
      writeAppearancePreferences(window.localStorage, next);
      emitAppearanceChange(next);
      return next;
    });
  }, []);

  const setTheme = useCallback(
    (theme: Theme) => update({ theme }),
    [update],
  );
  const setDensity = useCallback(
    (density: Density) => update({ density }),
    [update],
  );
  const setTypography = useCallback(
    (typography: Typography) => update({ typography }),
    [update],
  );
  const setVisualization = useCallback(
    (visualization: Visualization) => update({ visualization }),
    [update],
  );
  const setMotion = useCallback(
    (motion: MotionPreference) => update({ motion }),
    [update],
  );

  const resetAppearance = useCallback(() => {
    const defaults = { ...DEFAULT_APPEARANCE_PREFERENCES };
    applyAppearanceToDocument(document.documentElement, defaults);
    resetAppearanceStorage(window.localStorage);
    setPreferences(defaults);
    emitAppearanceChange(defaults);
  }, []);

  return {
    preferences,
    isDefault: isDefaultAppearance(preferences),
    setTheme,
    setDensity,
    setTypography,
    setVisualization,
    setMotion,
    resetAppearance,
  };
}
