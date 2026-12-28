import { describe, expect, it } from "vitest";
import {
  deriveWorkspaceQueueState,
  formatLastRefreshed,
  formatQueueCount,
  hasKnownQueueCounts,
} from "@/lib/learning/workspace-queue-state";

describe("workspace-queue-state", () => {
  it("returns loading state with unknown counts while hydrating", () => {
    const state = deriveWorkspaceQueueState({
      isLoading: true,
      loadFailed: false,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: false,
      lastRefreshedAt: null,
      visibleCount: 0,
      totalAttempts: 0,
      totalScheduled: 0,
      hasActiveFilters: false,
    });

    expect(state.kind).toBe("loading");
    expect(hasKnownQueueCounts(state.kind)).toBe(false);
    expect(formatQueueCount(0, state.kind)).toBe("—");
    expect(formatQueueCount(12, state.kind)).toBe("—");
  });

  it("returns failed-no-cache with unknown counts when load fails without a saved copy", () => {
    const state = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: true,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: false,
      lastRefreshedAt: null,
      visibleCount: 0,
      totalAttempts: 0,
      totalScheduled: 0,
      hasActiveFilters: false,
    });

    expect(state.kind).toBe("failed-no-cache");
    expect(hasKnownQueueCounts(state.kind)).toBe(false);
    expect(formatQueueCount(0, state.kind)).toBe("—");
  });

  it("returns stale state when offline with a saved copy and preserves known counts", () => {
    const state = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: false,
      isOffline: true,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 4,
      totalAttempts: 10,
      totalScheduled: 6,
      hasActiveFilters: false,
    });

    expect(state.kind).toBe("stale");
    expect(state.showStaleBanner).toBe(true);
    expect(hasKnownQueueCounts(state.kind)).toBe(true);
    expect(formatQueueCount(4, state.kind)).toBe("4");
  });

  it("surfaces failed-save banner without hiding the working queue", () => {
    const state = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: true,
      isOffline: false,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 3,
      totalAttempts: 5,
      totalScheduled: 3,
      hasActiveFilters: false,
    });

    expect(state.kind).toBe("failed-save");
    expect(state.showSaveFailedBanner).toBe(true);
    expect(hasKnownQueueCounts(state.kind)).toBe(true);
    expect(formatQueueCount(3, state.kind)).toBe("3");
  });

  it("distinguishes first-use, filtered-empty, caught-up, and ready states", () => {
    const firstUse = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 0,
      totalAttempts: 0,
      totalScheduled: 0,
      hasActiveFilters: false,
    });
    expect(firstUse.kind).toBe("first-use");
    expect(firstUse.emptyKind).toBe("first-use");

    const filteredEmpty = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 0,
      totalAttempts: 5,
      totalScheduled: 2,
      hasActiveFilters: true,
    });
    expect(filteredEmpty.kind).toBe("filtered-empty");
    expect(filteredEmpty.emptyKind).toBe("filtered-empty");

    const caughtUp = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 0,
      totalAttempts: 5,
      totalScheduled: 2,
      hasActiveFilters: false,
    });
    expect(caughtUp.kind).toBe("caught-up");
    expect(caughtUp.emptyKind).toBe("caught-up");

    const ready = deriveWorkspaceQueueState({
      isLoading: false,
      loadFailed: false,
      saveFailed: false,
      isOffline: false,
      hasSavedCopy: true,
      lastRefreshedAt: "2026-12-22T09:42:00.000Z",
      visibleCount: 2,
      totalAttempts: 5,
      totalScheduled: 2,
      hasActiveFilters: false,
    });
    expect(ready.kind).toBe("ready");
    expect(ready.emptyKind).toBeNull();
  });

  it("formats last refreshed timestamp safely and returns null for invalid input", () => {
    expect(formatLastRefreshed(null)).toBeNull();
    expect(formatLastRefreshed("not-a-date")).toBeNull();
    const formatted = formatLastRefreshed("2026-12-22T09:42:00.000Z");
    expect(formatted).toBeTruthy();
  });
});
