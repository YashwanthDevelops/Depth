export const DEFAULT_RIGHT_PANEL_WIDTH = 360;
export const MIN_RIGHT_PANEL_WIDTH = 320;
export const MAX_RIGHT_PANEL_WIDTH = 480;
export const RIGHT_PANEL_KEYBOARD_STEP = 16;
export const RIGHT_PANEL_KEYBOARD_LARGE_STEP = 32;

export interface ShellPreferences {
  railExpanded: boolean;
  rightPanelWidth: number;
  minimapVisible: boolean;
  updatedAt: string;
}

export const DEFAULT_SHELL_PREFERENCES: ShellPreferences = {
  railExpanded: false,
  rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
  minimapVisible: false,
  updatedAt: new Date(0).toISOString(),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function clampRightPanelWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return DEFAULT_RIGHT_PANEL_WIDTH;
  }
  return Math.min(
    MAX_RIGHT_PANEL_WIDTH,
    Math.max(MIN_RIGHT_PANEL_WIDTH, Math.round(width)),
  );
}

export function computeNextRightPanelWidth(
  currentWidth: number,
  key: string,
  shiftKey: boolean = false,
): number | null {
  const safeCurrent = clampRightPanelWidth(currentWidth);
  const step = shiftKey
    ? RIGHT_PANEL_KEYBOARD_LARGE_STEP
    : RIGHT_PANEL_KEYBOARD_STEP;

  switch (key) {
    case "ArrowLeft":
      return clampRightPanelWidth(safeCurrent + step);
    case "ArrowRight":
      return clampRightPanelWidth(safeCurrent - step);
    case "Home":
      return MIN_RIGHT_PANEL_WIDTH;
    case "End":
      return MAX_RIGHT_PANEL_WIDTH;
    default:
      return null;
  }
}

export function sanitizeShellPreferences(
  value: unknown,
): ShellPreferences | null {
  if (!isRecord(value)) {
    return null;
  }
  if (typeof value.railExpanded !== "boolean") {
    return null;
  }

  const rightPanelWidth =
    typeof value.rightPanelWidth === "number"
      ? clampRightPanelWidth(value.rightPanelWidth)
      : DEFAULT_RIGHT_PANEL_WIDTH;

  const minimapVisible =
    typeof value.minimapVisible === "boolean" ? value.minimapVisible : false;

  const updatedAt =
    typeof value.updatedAt === "string" && value.updatedAt.length > 0
      ? value.updatedAt
      : new Date(0).toISOString();

  return {
    railExpanded: value.railExpanded,
    rightPanelWidth,
    minimapVisible,
    updatedAt,
  };
}

export function createShellPreferences(
  input: {
    railExpanded: boolean;
    rightPanelWidth?: number;
    minimapVisible?: boolean;
  },
  nowIso: string = new Date().toISOString(),
): ShellPreferences {
  return {
    railExpanded: input.railExpanded,
    rightPanelWidth: clampRightPanelWidth(
      input.rightPanelWidth ?? DEFAULT_RIGHT_PANEL_WIDTH,
    ),
    minimapVisible: input.minimapVisible ?? false,
    updatedAt: nowIso,
  };
}

export interface ShellPreferencesSnapshot {
  railExpanded: boolean;
  rightPanelWidth: number;
  minimapVisible: boolean;
  hydrated: boolean;
}

export interface ShellPreferencesRepositoryPort {
  getShellPreferences(): Promise<ShellPreferences | null>;
  saveShellPreferences(preferences: ShellPreferences): Promise<void>;
}

export interface ShellPreferencesController {
  getSnapshot(): ShellPreferencesSnapshot;
  hydrate(): Promise<ShellPreferencesSnapshot>;
  setRailExpanded(
    next: boolean | ((previous: boolean) => boolean),
  ): ShellPreferencesSnapshot;
  setRailExpandedTransient(expanded: boolean): ShellPreferencesSnapshot;
  setRightPanelWidth(
    next: number | ((previous: number) => number),
    options?: { persist?: boolean },
  ): ShellPreferencesSnapshot;
  setMinimapVisible(
    next: boolean | ((previous: boolean) => boolean),
  ): ShellPreferencesSnapshot;
}

export function createShellPreferencesController(
  repository: ShellPreferencesRepositoryPort,
): ShellPreferencesController {
  let state: ShellPreferencesSnapshot = {
    railExpanded: DEFAULT_SHELL_PREFERENCES.railExpanded,
    rightPanelWidth: DEFAULT_SHELL_PREFERENCES.rightPanelWidth,
    minimapVisible: DEFAULT_SHELL_PREFERENCES.minimapVisible,
    hydrated: false,
  };
  let persistedRailExpanded = DEFAULT_SHELL_PREFERENCES.railExpanded;

  let userChangedRail = false;
  let userChangedWidth = false;
  let userChangedMinimap = false;
  let hasTransientRailOverride = false;
  let pendingPersist = false;
  let hydratePromise: Promise<ShellPreferencesSnapshot> | null = null;

  const getSnapshot = (): ShellPreferencesSnapshot => ({ ...state });

  const persistCurrent = (): Promise<void> =>
    repository
      .saveShellPreferences(
        createShellPreferences({
          railExpanded: persistedRailExpanded,
          rightPanelWidth: state.rightPanelWidth,
          minimapVisible: state.minimapVisible,
        }),
      )
      .catch(() => {
        // Non-fatal: the active session still reflects the chosen shell state.
      });

  const schedulePersist = () => {
    if (state.hydrated) {
      void persistCurrent();
    } else {
      pendingPersist = true;
    }
  };

  return {
    getSnapshot,

    hydrate() {
      if (!hydratePromise) {
        hydratePromise = (async () => {
          try {
            const saved = await repository.getShellPreferences();
            if (saved) {
              if (!userChangedRail) {
                persistedRailExpanded = saved.railExpanded;
              }
              state = {
                ...state,
                railExpanded:
                  userChangedRail || hasTransientRailOverride
                    ? state.railExpanded
                    : saved.railExpanded,
                rightPanelWidth: userChangedWidth
                  ? state.rightPanelWidth
                  : clampRightPanelWidth(saved.rightPanelWidth),
                minimapVisible: userChangedMinimap
                  ? state.minimapVisible
                  : saved.minimapVisible,
              };
            }
          } catch {
            // Keep defaults and any user changes if preferences cannot be read.
          }

          while (pendingPersist) {
            pendingPersist = false;
            await persistCurrent();
          }
          state = { ...state, hydrated: true };
          return getSnapshot();
        })();
      }
      return hydratePromise;
    },

    setRailExpanded(next) {
      userChangedRail = true;
      hasTransientRailOverride = false;
      const resolved =
        typeof next === "function" ? next(state.railExpanded) : next;
      persistedRailExpanded = resolved;
      state = { ...state, railExpanded: resolved };
      schedulePersist();
      return getSnapshot();
    },

    setRailExpandedTransient(expanded) {
      hasTransientRailOverride = true;
      state = { ...state, railExpanded: expanded };
      return getSnapshot();
    },

    setRightPanelWidth(next, options) {
      userChangedWidth = true;
      const raw =
        typeof next === "function" ? next(state.rightPanelWidth) : next;
      const resolved = clampRightPanelWidth(raw);
      state = { ...state, rightPanelWidth: resolved };
      if (options?.persist !== false) {
        schedulePersist();
      }
      return getSnapshot();
    },

    setMinimapVisible(next) {
      userChangedMinimap = true;
      const resolved =
        typeof next === "function" ? next(state.minimapVisible) : next;
      state = { ...state, minimapVisible: resolved };
      schedulePersist();
      return getSnapshot();
    },
  };
}
