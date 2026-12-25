import { describe, expect, it } from "vitest";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  clampRightPanelWidth,
  computeNextRightPanelWidth,
  createShellPreferences,
  DEFAULT_RIGHT_PANEL_WIDTH,
  DEFAULT_SHELL_PREFERENCES,
  MAX_RIGHT_PANEL_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
  RIGHT_PANEL_KEYBOARD_LARGE_STEP,
  RIGHT_PANEL_KEYBOARD_STEP,
  sanitizeShellPreferences,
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
});
