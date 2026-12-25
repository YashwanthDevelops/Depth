export interface ShellPreferences {
  railExpanded: boolean;
  updatedAt: string;
}

export const DEFAULT_SHELL_PREFERENCES: ShellPreferences = {
  railExpanded: false,
  updatedAt: new Date(0).toISOString(),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
  const updatedAt =
    typeof value.updatedAt === "string" && value.updatedAt.length > 0
      ? value.updatedAt
      : new Date(0).toISOString();

  return {
    railExpanded: value.railExpanded,
    updatedAt,
  };
}

export function createShellPreferences(
  railExpanded: boolean,
  nowIso: string = new Date().toISOString(),
): ShellPreferences {
  return {
    railExpanded,
    updatedAt: nowIso,
  };
}
