export const themes = ["Dark", "Light", "System", "Pure Black"] as const;
export const densities = ["Compact", "Comfortable"] as const;
export const typographies = ["Standard", "Large"] as const;
export const visualizations = ["Standard", "High Contrast"] as const;
export const motions = ["System", "Reduced", "Full"] as const;

export type Theme = (typeof themes)[number];
export type Density = (typeof densities)[number];
export type Typography = (typeof typographies)[number];
export type Visualization = (typeof visualizations)[number];
export type MotionPreference = (typeof motions)[number];
export type EffectiveMotion = "reduced" | "full";

export interface AppearancePreferences {
  theme: Theme;
  density: Density;
  typography: Typography;
  visualization: Visualization;
  motion: MotionPreference;
}

export const appearanceKeys = {
  theme: "depth.theme",
  density: "depth.density",
  typography: "depth.typography",
  visualization: "depth.visualization",
  motion: "depth.motion",
} as const;

export const themeKey = appearanceKeys.theme;

export const DEFAULT_APPEARANCE_PREFERENCES: AppearancePreferences = {
  theme: "Dark",
  density: "Compact",
  typography: "Standard",
  visualization: "Standard",
  motion: "System",
};

export interface AppearanceStoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveChoice<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  if (raw && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return fallback;
}

export function resolveEffectiveMotion(
  motion: MotionPreference,
  osPrefersReduced: boolean,
): EffectiveMotion {
  if (motion === "Reduced" || osPrefersReduced) {
    return "reduced";
  }
  return "full";
}

export function isDefaultAppearance(prefs: AppearancePreferences): boolean {
  return (
    prefs.theme === DEFAULT_APPEARANCE_PREFERENCES.theme &&
    prefs.density === DEFAULT_APPEARANCE_PREFERENCES.density &&
    prefs.typography === DEFAULT_APPEARANCE_PREFERENCES.typography &&
    prefs.visualization === DEFAULT_APPEARANCE_PREFERENCES.visualization &&
    prefs.motion === DEFAULT_APPEARANCE_PREFERENCES.motion
  );
}

export function readAppearancePreferences(
  storage: Pick<AppearanceStoragePort, "getItem"> | null | undefined,
): AppearancePreferences {
  if (!storage) {
    return { ...DEFAULT_APPEARANCE_PREFERENCES };
  }
  try {
    return {
      theme: resolveChoice(
        storage.getItem(appearanceKeys.theme),
        themes,
        DEFAULT_APPEARANCE_PREFERENCES.theme,
      ),
      density: resolveChoice(
        storage.getItem(appearanceKeys.density),
        densities,
        DEFAULT_APPEARANCE_PREFERENCES.density,
      ),
      typography: resolveChoice(
        storage.getItem(appearanceKeys.typography),
        typographies,
        DEFAULT_APPEARANCE_PREFERENCES.typography,
      ),
      visualization: resolveChoice(
        storage.getItem(appearanceKeys.visualization),
        visualizations,
        DEFAULT_APPEARANCE_PREFERENCES.visualization,
      ),
      motion: resolveChoice(
        storage.getItem(appearanceKeys.motion),
        motions,
        DEFAULT_APPEARANCE_PREFERENCES.motion,
      ),
    };
  } catch {
    return { ...DEFAULT_APPEARANCE_PREFERENCES };
  }
}

export function readAppearanceFromDataset(
  dataset: Record<string, string | undefined>,
): AppearancePreferences {
  return {
    theme: resolveChoice(dataset.theme, themes, DEFAULT_APPEARANCE_PREFERENCES.theme),
    density: resolveChoice(
      dataset.density,
      densities,
      DEFAULT_APPEARANCE_PREFERENCES.density,
    ),
    typography: resolveChoice(
      dataset.typography,
      typographies,
      DEFAULT_APPEARANCE_PREFERENCES.typography,
    ),
    visualization: resolveChoice(
      dataset.visualization,
      visualizations,
      DEFAULT_APPEARANCE_PREFERENCES.visualization,
    ),
    motion: resolveChoice(
      dataset.motion,
      motions,
      DEFAULT_APPEARANCE_PREFERENCES.motion,
    ),
  };
}

export function writeAppearancePreferences(
  storage: Pick<AppearanceStoragePort, "setItem" | "removeItem"> | null | undefined,
  prefs: AppearancePreferences,
): void {
  if (!storage) {
    return;
  }
  const entries: readonly [string, string, string][] = [
    [appearanceKeys.theme, prefs.theme, DEFAULT_APPEARANCE_PREFERENCES.theme],
    [appearanceKeys.density, prefs.density, DEFAULT_APPEARANCE_PREFERENCES.density],
    [
      appearanceKeys.typography,
      prefs.typography,
      DEFAULT_APPEARANCE_PREFERENCES.typography,
    ],
    [
      appearanceKeys.visualization,
      prefs.visualization,
      DEFAULT_APPEARANCE_PREFERENCES.visualization,
    ],
    [
      appearanceKeys.motion,
      prefs.motion,
      DEFAULT_APPEARANCE_PREFERENCES.motion,
    ],
  ];
  try {
    for (const [key, value, fallback] of entries) {
      if (value === fallback) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, value);
      }
    }
  } catch {
    // Keep the live preview available when browser storage is blocked.
  }
}

export function resetAppearanceStorage(
  storage: Pick<AppearanceStoragePort, "removeItem"> | null | undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    for (const key of Object.values(appearanceKeys)) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors when browser storage is blocked.
  }
}

export function applyAppearanceToDocument(
  root: { dataset: Record<string, string | undefined> },
  prefs: AppearancePreferences,
): void {
  root.dataset.theme = prefs.theme;
  root.dataset.density = prefs.density;
  root.dataset.typography = prefs.typography;
  root.dataset.visualization = prefs.visualization;
  root.dataset.motion = prefs.motion;
}

export function buildAppearanceHydrationScript(): string {
  const entries = [
    ["theme", appearanceKeys.theme, themes],
    ["density", appearanceKeys.density, densities],
    ["typography", appearanceKeys.typography, typographies],
    ["visualization", appearanceKeys.visualization, visualizations],
    ["motion", appearanceKeys.motion, motions],
  ] as const;

  return `try{var d=document.documentElement.dataset;${entries
    .map(
      ([attr, key, allowed]) =>
        `var v_${attr}=localStorage.getItem(${JSON.stringify(key)});if(${JSON.stringify(allowed)}.includes(v_${attr}))d.${attr}=v_${attr};`,
    )
    .join("")}}catch{}`;
}
