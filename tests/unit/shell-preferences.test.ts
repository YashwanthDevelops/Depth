import { describe, expect, it } from "vitest";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  clampRightPanelWidth,
  computeNextRightPanelWidth,
  createShellPreferences,
  createShellPreferencesController,
  DEFAULT_RIGHT_PANEL_WIDTH,
  DEFAULT_SHELL_PREFERENCES,
  MAX_RIGHT_PANEL_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
  RIGHT_PANEL_KEYBOARD_LARGE_STEP,
  RIGHT_PANEL_KEYBOARD_STEP,
  sanitizeShellPreferences,
  type ShellPreferences,
  type ShellPreferencesRepositoryPort,
} from "@/lib/storage/shell-preferences";

function createTestPreferencesRepo(
  getShellPreferences: () => Promise<ShellPreferences | null>,
): {
  repository: ShellPreferencesRepositoryPort;
  savedWrites: ShellPreferences[];
} {
  const savedWrites: ShellPreferences[] = [];
  return {
    savedWrites,
    repository: {
      getShellPreferences,
      saveShellPreferences: async (preferences) => {
        savedWrites.push(preferences);
      },
    },
  };
}

describe("shell preferences storage", () => {
  it("defaults to compact icon rail, 360px right panel, and hidden minimap", () => {
    expect(DEFAULT_SHELL_PREFERENCES.railExpanded).toBe(false);
    expect(DEFAULT_SHELL_PREFERENCES.rightPanelWidth).toBe(DEFAULT_RIGHT_PANEL_WIDTH);
    expect(DEFAULT_RIGHT_PANEL_WIDTH).toBe(360);
    expect(MIN_RIGHT_PANEL_WIDTH).toBe(320);
    expect(MAX_RIGHT_PANEL_WIDTH).toBe(480);
    expect(DEFAULT_SHELL_PREFERENCES.minimapVisible).toBe(false);
  });

  it("clamps right panel widths and computes keyboard resize steps cleanly", () => {
    expect(clampRightPanelWidth(200)).toBe(MIN_RIGHT_PANEL_WIDTH);
    expect(clampRightPanelWidth(600)).toBe(MAX_RIGHT_PANEL_WIDTH);
    expect(clampRightPanelWidth(412.6)).toBe(413);
    expect(clampRightPanelWidth(Number.NaN)).toBe(DEFAULT_RIGHT_PANEL_WIDTH);
    expect(clampRightPanelWidth(Number.POSITIVE_INFINITY)).toBe(DEFAULT_RIGHT_PANEL_WIDTH);

    // Moving the vertical separator left widens the right panel; moving right narrows it
    expect(computeNextRightPanelWidth(360, "ArrowLeft")).toBe(
      360 + RIGHT_PANEL_KEYBOARD_STEP,
    );
    expect(computeNextRightPanelWidth(360, "ArrowLeft", true)).toBe(
      360 + RIGHT_PANEL_KEYBOARD_LARGE_STEP,
    );
    expect(computeNextRightPanelWidth(360, "ArrowRight")).toBe(
      360 - RIGHT_PANEL_KEYBOARD_STEP,
    );
    expect(computeNextRightPanelWidth(360, "ArrowRight", true)).toBe(
      360 - RIGHT_PANEL_KEYBOARD_LARGE_STEP,
    );
    expect(computeNextRightPanelWidth(476, "ArrowLeft")).toBe(MAX_RIGHT_PANEL_WIDTH);
    expect(computeNextRightPanelWidth(324, "ArrowRight")).toBe(MIN_RIGHT_PANEL_WIDTH);
    expect(computeNextRightPanelWidth(400, "Home")).toBe(MIN_RIGHT_PANEL_WIDTH);
    expect(computeNextRightPanelWidth(400, "End")).toBe(MAX_RIGHT_PANEL_WIDTH);
    expect(computeNextRightPanelWidth(400, "Enter")).toBeNull();
  });

  it("sanitizes valid and legacy shell preferences and rejects malformed payloads", () => {
    expect(
      sanitizeShellPreferences({
        railExpanded: true,
        rightPanelWidth: 440,
        minimapVisible: true,
        updatedAt: "2026-12-25T10:00:00.000Z",
      }),
    ).toEqual({
      railExpanded: true,
      rightPanelWidth: 440,
      minimapVisible: true,
      updatedAt: "2026-12-25T10:00:00.000Z",
    });

    // Legacy payloads without rightPanelWidth or minimapVisible fall back to defaults
    expect(
      sanitizeShellPreferences({
        railExpanded: false,
      }),
    ).toEqual({
      railExpanded: false,
      rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
      updatedAt: new Date(0).toISOString(),
    });

    // Out-of-bounds rightPanelWidth is clamped cleanly
    expect(
      sanitizeShellPreferences({
        railExpanded: false,
        rightPanelWidth: 999,
        minimapVisible: false,
        updatedAt: "2026-12-25T10:00:00.000Z",
      }),
    ).toEqual({
      railExpanded: false,
      rightPanelWidth: MAX_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
      updatedAt: "2026-12-25T10:00:00.000Z",
    });

    expect(sanitizeShellPreferences(null)).toBeNull();
    expect(sanitizeShellPreferences({})).toBeNull();
    expect(sanitizeShellPreferences({ railExpanded: "yes" })).toBeNull();
  });

  it("persists and restores rail, right panel width, and minimap preferences through the repository interface", async () => {
    const repository = new MemoryDepthRepository();
    expect(await repository.getShellPreferences()).toBeNull();

    const saved = createShellPreferences(
      { railExpanded: true, rightPanelWidth: 456, minimapVisible: true },
      "2026-12-25T10:05:00.000Z",
    );
    await repository.saveShellPreferences(saved);
    expect(await repository.getShellPreferences()).toEqual(saved);

    const updated = createShellPreferences(
      { railExpanded: false, rightPanelWidth: 320, minimapVisible: false },
      "2026-12-25T10:06:00.000Z",
    );
    await repository.saveShellPreferences(updated);
    expect(await repository.getShellPreferences()).toEqual(updated);
  });

  it("defers pre-hydration writes, merges with loaded preferences, and awaits the flush before marking hydrated", async () => {
    let resolveLoad!: (value: ShellPreferences | null) => void;
    let resolveSave!: () => void;
    const savedWrites: ShellPreferences[] = [];
    const repository: ShellPreferencesRepositoryPort = {
      getShellPreferences: () =>
        new Promise<ShellPreferences | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveShellPreferences: (preferences) => {
        savedWrites.push(preferences);
        return new Promise<void>((resolve) => {
          resolveSave = resolve;
        });
      },
    };

    const controller = createShellPreferencesController(repository);
    const hydrationPromise = controller.hydrate();

    // User toggles minimap before IndexedDB hydration resolves
    const preHydrationSnapshot = controller.setMinimapVisible(true);
    expect(preHydrationSnapshot).toEqual({
      railExpanded: false,
      rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
      minimapVisible: true,
      hydrated: false,
    });
    // Must not overwrite IndexedDB with stale defaults while hydration is in flight
    expect(savedWrites).toEqual([]);

    // Hydration resolves with previously saved expanded rail and custom panel width
    resolveLoad(
      createShellPreferences(
        { railExpanded: true, rightPanelWidth: 440, minimapVisible: false },
        "2026-12-25T10:00:00.000Z",
      ),
    );

    // Wait a microtask: flush write has started, but hydrated remains false until save settles
    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(1);
    expect(controller.getSnapshot().hydrated).toBe(false);

    resolveSave();
    const hydratedSnapshot = await hydrationPromise;

    expect(hydratedSnapshot).toEqual({
      railExpanded: true,
      rightPanelWidth: 440,
      minimapVisible: true,
      hydrated: true,
    });
    expect(savedWrites[0]).toMatchObject({
      railExpanded: true,
      rightPanelWidth: 440,
      minimapVisible: true,
    });
  });

  it("keeps transient rail updates out of IndexedDB and skips writes during live pointer drag", async () => {
    const { repository, savedWrites } = createTestPreferencesRepo(async () =>
      createShellPreferences(
        { railExpanded: true, rightPanelWidth: 380, minimapVisible: false },
        "2026-12-25T10:00:00.000Z",
      ),
    );

    const controller = createShellPreferencesController(repository);
    await controller.hydrate();
    expect(savedWrites).toHaveLength(0);

    // Transient rail collapse (e.g., focus mode) updates live state without persisting or leaking
    controller.setRailExpandedTransient(false);
    expect(controller.getSnapshot().railExpanded).toBe(false);
    expect(savedWrites).toHaveLength(0);

    // Live drag updates state without spamming IndexedDB
    controller.setRightPanelWidth(432, { persist: false });
    expect(controller.getSnapshot().rightPanelWidth).toBe(432);
    expect(savedWrites).toHaveLength(0);

    // Pointer-up commit persists clamped width while preserving the persisted railExpanded=true
    controller.setRightPanelWidth(520, { persist: true });
    expect(controller.getSnapshot().rightPanelWidth).toBe(MAX_RIGHT_PANEL_WIDTH);
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      railExpanded: true,
      rightPanelWidth: MAX_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
    });
  });

  it("still persists a pre-hydration change when reading saved preferences fails", async () => {
    const { repository, savedWrites } = createTestPreferencesRepo(async () => {
      throw new Error("IndexedDB read failed");
    });

    const controller = createShellPreferencesController(repository);
    const hydrationPromise = controller.hydrate();
    controller.setRailExpanded(true);

    const snapshot = await hydrationPromise;
    expect(snapshot).toEqual({
      railExpanded: true,
      rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
      hydrated: true,
    });
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      railExpanded: true,
      rightPanelWidth: DEFAULT_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
    });
  });

  it("deduplicates concurrent hydrate calls under React StrictMode", async () => {
    let readCount = 0;
    const { repository } = createTestPreferencesRepo(async () => {
      readCount += 1;
      return createShellPreferences(
        { railExpanded: true, rightPanelWidth: 420, minimapVisible: true },
        "2026-12-25T10:00:00.000Z",
      );
    });

    const controller = createShellPreferencesController(repository);
    const [first, second] = await Promise.all([
      controller.hydrate(),
      controller.hydrate(),
    ]);

    expect(readCount).toBe(1);
    expect(first).toEqual({
      railExpanded: true,
      rightPanelWidth: 420,
      minimapVisible: true,
      hydrated: true,
    });
    expect(second).toEqual(first);
  });

  it("flushes a second preference edit made while the pre-hydration flush write is in flight", async () => {
    let resolveLoad!: (value: ShellPreferences | null) => void;
    const resolveSaves: Array<() => void> = [];
    const savedWrites: ShellPreferences[] = [];
    const repository: ShellPreferencesRepositoryPort = {
      getShellPreferences: () =>
        new Promise<ShellPreferences | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveShellPreferences: (preferences) => {
        savedWrites.push(preferences);
        return new Promise<void>((resolve) => {
          resolveSaves.push(resolve);
        });
      },
    };

    const controller = createShellPreferencesController(repository);
    const hydrationPromise = controller.hydrate();

    // First edit before hydration resolves
    controller.setMinimapVisible(true);
    expect(savedWrites).toHaveLength(0);

    // Hydration read resolves -> starts pre-hydration flush write #1
    resolveLoad(
      createShellPreferences(
        { railExpanded: false, rightPanelWidth: 420, minimapVisible: false },
        "2026-12-25T10:00:00.000Z",
      ),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      railExpanded: false,
      rightPanelWidth: 420,
      minimapVisible: true,
    });
    expect(controller.getSnapshot().hydrated).toBe(false);

    // Second edit arrives while flush write #1 is still pending
    controller.setRailExpanded(true);
    expect(savedWrites).toHaveLength(1);

    // Resolve flush write #1 -> must immediately start flush write #2 with the second edit
    resolveSaves[0]!();
    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(2);
    expect(savedWrites[1]).toMatchObject({
      railExpanded: true,
      rightPanelWidth: 420,
      minimapVisible: true,
    });
    expect(controller.getSnapshot().hydrated).toBe(false);

    // Resolve flush write #2 -> hydration completes
    resolveSaves[1]!();
    const snapshot = await hydrationPromise;
    expect(snapshot).toEqual({
      railExpanded: true,
      rightPanelWidth: 420,
      minimapVisible: true,
      hydrated: true,
    });
  });
});
