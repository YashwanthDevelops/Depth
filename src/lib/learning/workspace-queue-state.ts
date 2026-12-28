export type WorkspaceQueueStateKind =
  | "loading"
  | "failed-no-cache"
  | "failed-save"
  | "stale"
  | "first-use"
  | "filtered-empty"
  | "caught-up"
  | "ready";

export type WorkspaceEmptyStateKind =
  | "first-use"
  | "filtered-empty"
  | "caught-up";

export interface WorkspaceQueueStateInput {
  isLoading: boolean;
  loadFailed: boolean;
  saveFailed: boolean;
  isOffline: boolean;
  hasSavedCopy: boolean;
  lastRefreshedAt: string | number | null;
  visibleCount: number;
  totalAttempts: number;
  totalScheduled: number;
  hasActiveFilters: boolean;
}

export interface WorkspaceQueueState {
  kind: WorkspaceQueueStateKind;
  countsKnown: boolean;
  showStaleBanner: boolean;
  showSaveFailedBanner: boolean;
  emptyKind: WorkspaceEmptyStateKind | null;
  lastRefreshedLabel: string | null;
}

export function hasKnownQueueCounts(kind: WorkspaceQueueStateKind): boolean {
  return kind !== "loading" && kind !== "failed-no-cache";
}

export function formatQueueCount(
  value: number | null,
  kind: WorkspaceQueueStateKind,
): string {
  if (!hasKnownQueueCounts(kind) || value === null || !Number.isFinite(value)) {
    return "—";
  }
  return String(value);
}

export function formatLastRefreshed(
  value: string | number | null,
): string | null {
  if (value === null || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function resolveEmptyKind(
  input: WorkspaceQueueStateInput,
): WorkspaceEmptyStateKind | null {
  if (input.visibleCount > 0) return null;
  if (input.hasActiveFilters) return "filtered-empty";
  if (input.totalAttempts === 0 && input.totalScheduled === 0) {
    return "first-use";
  }
  return "caught-up";
}

export function deriveWorkspaceQueueState(
  input: WorkspaceQueueStateInput,
): WorkspaceQueueState {
  const lastRefreshedLabel = input.hasSavedCopy
    ? formatLastRefreshed(input.lastRefreshedAt)
    : null;

  if (input.isLoading) {
    return {
      kind: "loading",
      countsKnown: false,
      showStaleBanner: false,
      showSaveFailedBanner: false,
      emptyKind: null,
      lastRefreshedLabel,
    };
  }

  if (input.loadFailed && !input.hasSavedCopy) {
    return {
      kind: "failed-no-cache",
      countsKnown: false,
      showStaleBanner: false,
      showSaveFailedBanner: false,
      emptyKind: null,
      lastRefreshedLabel: null,
    };
  }

  const emptyKind = resolveEmptyKind(input);
  const showStaleBanner = input.isOffline && input.hasSavedCopy;
  const showSaveFailedBanner = input.saveFailed;

  let kind: WorkspaceQueueStateKind;
  if (showSaveFailedBanner) {
    kind = "failed-save";
  } else if (showStaleBanner) {
    kind = "stale";
  } else if (emptyKind !== null) {
    kind = emptyKind;
  } else {
    kind = "ready";
  }

  return {
    kind,
    countsKnown: true,
    showStaleBanner,
    showSaveFailedBanner,
    emptyKind,
    lastRefreshedLabel,
  };
}
