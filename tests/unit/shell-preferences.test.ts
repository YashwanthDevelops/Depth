import { describe, expect, it } from "vitest";
import { MemoryDepthRepository, type DepthRepository } from "@/lib/storage/repository";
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
} from "@/lib/storage/shell-preferences";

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

  it("defers pre-hydration writes and merges them with loaded preferences so untouched fields are not clobbered", async () => {
    let resolveLoad!: (value: ShellPreferences | null) => void;
    const savedWrites: ShellPreferences[] = [];

    const repository: Pick<
      DepthRepository,
      "getShellPreferences" | "saveShellPreferences"
    > = {
      getShellPreferences: () =>
        new Promise<ShellPreferences | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveShellPreferences: async (preferences) => {
        savedWrites.push(preferences);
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
    const hydratedSnapshot = await hydrationPromise;

    expect(hydratedSnapshot).toEqual({
      railExpanded: true,
      rightPanelWidth: 440,
      minimapVisible: true,
      hydrated: true,
    });
    // Flushes one merged write preserving railExpanded=true and rightPanelWidth=440 alongside minimapVisible=true
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      railExpanded: true,
      rightPanelWidth: 440,
      minimapVisible: true,
    });
  });

  it("skips persistence during live pointer drag and transient rail updates, and persists when committed", async () => {
    const savedWrites: ShellPreferences[] = [];
    const repository: Pick<
      DepthRepository,
      "getShellPreferences" | "saveShellPreferences"
    > = {
      getShellPreferences: async () =>
        createShellPreferences(
          { railExpanded: true, rightPanelWidth: 380, minimapVisible: false },
          "2026-12-25T10:00:00.000Z",
        ),
      saveShellPreferences: async (preferences) => {
        savedWrites.push(preferences);
      },
    };

    const controller = createShellPreferencesController(repository);
    await controller.hydrate();
    expect(savedWrites).toHaveLength(0);

    // Transient rail collapse (e.g., focus mode) does not write to storage
    controller.setRailExpandedTransient(false);
    expect(controller.getSnapshot().railExpanded).toBe(false);
    expect(savedWrites).toHaveLength(0);

    // Live drag updates state without spamming IndexedDB
    controller.setRightPanelWidth(432, { persist: false });
    expect(controller.getSnapshot().rightPanelWidth).toBe(432);
    expect(savedWrites).toHaveLength(0);

    // Pointer-up commit persists clamped width
    controller.setRightPanelWidth(520, { persist: true });
    expect(controller.getSnapshot().rightPanelWidth).toBe(MAX_RIGHT_PANEL_WIDTH);
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      railExpanded: false,
      rightPanelWidth: MAX_RIGHT_PANEL_WIDTH,
      minimapVisible: false,
    });
  });

  it("still persists a pre-hydration change when reading saved preferences fails", async () => {
    const savedWrites: ShellPreferences[] = [];
    const repository: Pick<
      DepthRepository,
      "getShellPreferences" | "saveShellPreferences"
    > = {
      getShellPreferences: async () => {
        throw new Error("IndexedDB read failed");
      },
      saveShellPreferences: async (preferences) => {
        savedWrites.push(preferences);
      },
    };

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
    const repository: Pick<
      DepthRepository,
      "getShellPreferences" | "saveShellPreferences"
    > = {
      getShellPreferences: async () => {
        readCount += 1;
        return createShellPreferences(
          { railExpanded: true, rightPanelWidth: 420, minimapVisible: true },
          "2026-12-25T10:00:00.000Z",
        );
      },
      saveShellPreferences: async () => undefined,
    };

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
});
