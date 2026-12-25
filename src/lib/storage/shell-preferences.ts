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
