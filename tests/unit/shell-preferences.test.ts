import { describe, expect, it } from "vitest";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  createShellPreferences,
  DEFAULT_SHELL_PREFERENCES,
  sanitizeShellPreferences,
} from "@/lib/storage/shell-preferences";

describe("shell preferences storage", () => {
  it("defaults to the compact 56px icon rail (railExpanded: false)", () => {
    expect(DEFAULT_SHELL_PREFERENCES.railExpanded).toBe(false);
  });

  it("sanitizes valid shell preferences and rejects malformed payloads", () => {
    expect(
      sanitizeShellPreferences({
        railExpanded: true,
        updatedAt: "2026-12-25T10:00:00.000Z",
      }),
    ).toEqual({
      railExpanded: true,
      updatedAt: "2026-12-25T10:00:00.000Z",
    });

    expect(
      sanitizeShellPreferences({
        railExpanded: false,
      }),
    ).toEqual({
      railExpanded: false,
      updatedAt: new Date(0).toISOString(),
    });

    expect(sanitizeShellPreferences(null)).toBeNull();
    expect(sanitizeShellPreferences({})).toBeNull();
    expect(sanitizeShellPreferences({ railExpanded: "yes" })).toBeNull();
  });

  it("persists and restores rail expansion preference through the repository interface", async () => {
    const repository = new MemoryDepthRepository();
    expect(await repository.getShellPreferences()).toBeNull();

    const expanded = createShellPreferences(true, "2026-12-25T10:05:00.000Z");
    await repository.saveShellPreferences(expanded);
    expect(await repository.getShellPreferences()).toEqual(expanded);

    const collapsed = createShellPreferences(false, "2026-12-25T10:06:00.000Z");
    await repository.saveShellPreferences(collapsed);
    expect(await repository.getShellPreferences()).toEqual(collapsed);
  });
});
