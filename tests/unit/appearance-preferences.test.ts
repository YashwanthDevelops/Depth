import { describe, expect, it } from "vitest";
import {
  appearanceKeys,
  applyAppearanceToDocument,
  buildAppearanceHydrationScript,
  DEFAULT_APPEARANCE_PREFERENCES,
  densities,
  isDefaultAppearance,
  motions,
  readAppearancePreferences,
  resetAppearanceStorage,
  resolveEffectiveMotion,
  themes,
  typographies,
  visualizations,
  writeAppearancePreferences,
} from "@/components/shell/appearance-preferences";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    snapshot() {
      return Object.fromEntries(store.entries());
    },
  };
}

describe("appearance preferences", () => {
  it("exposes Dark, Compact, Standard typography, and Standard visualization as defaults", () => {
    expect(themes).toEqual(["Dark", "Light", "System", "Pure Black"]);
    expect(densities).toEqual(["Compact", "Comfortable"]);
    expect(typographies).toEqual(["Standard", "Large"]);
    expect(visualizations).toEqual(["Standard", "High Contrast"]);
    expect(motions).toEqual(["System", "Reduced", "Full"]);
    expect(DEFAULT_APPEARANCE_PREFERENCES).toEqual({
      theme: "Dark",
      density: "Compact",
      typography: "Standard",
      visualization: "Standard",
      motion: "System",
    });
    expect(isDefaultAppearance(DEFAULT_APPEARANCE_PREFERENCES)).toBe(true);
    expect(
      isDefaultAppearance({
        ...DEFAULT_APPEARANCE_PREFERENCES,
        density: "Comfortable",
      }),
    ).toBe(false);
  });

  it("reads saved preferences and falls back to defaults for missing or invalid values", () => {
    const empty = createMemoryStorage();
    expect(readAppearancePreferences(empty)).toEqual(DEFAULT_APPEARANCE_PREFERENCES);

    const valid = createMemoryStorage({
      [appearanceKeys.theme]: "Light",
      [appearanceKeys.density]: "Comfortable",
      [appearanceKeys.typography]: "Large",
      [appearanceKeys.visualization]: "High Contrast",
      [appearanceKeys.motion]: "Reduced",
    });
    expect(readAppearancePreferences(valid)).toEqual({
      theme: "Light",
      density: "Comfortable",
      typography: "Large",
      visualization: "High Contrast",
      motion: "Reduced",
    });

    const malformed = createMemoryStorage({
      [appearanceKeys.theme]: "Neon",
      [appearanceKeys.density]: "Tiny",
      [appearanceKeys.typography]: "Huge",
      [appearanceKeys.visualization]: "Rainbow",
      [appearanceKeys.motion]: "Hyper",
    });
    expect(readAppearancePreferences(malformed)).toEqual(DEFAULT_APPEARANCE_PREFERENCES);
  });

  it("writes only non-default values and removes appearance keys on reset without touching unrelated storage", () => {
    const storage = createMemoryStorage({
      "depth.unrelated-progress": "keep-me",
    });

    writeAppearancePreferences(storage, {
      theme: "Pure Black",
      density: "Comfortable",
      typography: "Large",
      visualization: "High Contrast",
      motion: "Full",
    });

    expect(storage.snapshot()).toEqual({
      "depth.unrelated-progress": "keep-me",
      [appearanceKeys.theme]: "Pure Black",
      [appearanceKeys.density]: "Comfortable",
      [appearanceKeys.typography]: "Large",
      [appearanceKeys.visualization]: "High Contrast",
      [appearanceKeys.motion]: "Full",
    });

    // Returning a single field to default removes only that key
    writeAppearancePreferences(storage, {
      theme: "Dark",
      density: "Comfortable",
      typography: "Standard",
      visualization: "High Contrast",
      motion: "System",
    });

    expect(storage.snapshot()).toEqual({
      "depth.unrelated-progress": "keep-me",
      [appearanceKeys.density]: "Comfortable",
      [appearanceKeys.visualization]: "High Contrast",
    });

    // Reset removes all appearance keys while preserving unrelated keys
    resetAppearanceStorage(storage);
    expect(storage.snapshot()).toEqual({
      "depth.unrelated-progress": "keep-me",
    });
  });

  it("applies appearance data attributes to the document root cleanly", () => {
    const dataset: Record<string, string | undefined> = {};
    const root = { dataset };

    applyAppearanceToDocument(root, {
      theme: "Light",
      density: "Comfortable",
      typography: "Large",
      visualization: "High Contrast",
      motion: "Reduced",
    });

    expect(dataset).toEqual({
      theme: "Light",
      density: "Comfortable",
      typography: "Large",
      visualization: "High Contrast",
      motion: "Reduced",
    });

    applyAppearanceToDocument(root, DEFAULT_APPEARANCE_PREFERENCES);
    expect(dataset).toEqual({
      theme: "Dark",
      density: "Compact",
      typography: "Standard",
      visualization: "Standard",
      motion: "System",
    });
  });

  it("produces a pre-paint hydration script that restores all saved appearance preferences", () => {
    const script = buildAppearanceHydrationScript();
    const storage = createMemoryStorage({
      [appearanceKeys.theme]: "System",
      [appearanceKeys.density]: "Comfortable",
      [appearanceKeys.typography]: "Large",
      [appearanceKeys.visualization]: "High Contrast",
      [appearanceKeys.motion]: "Reduced",
    });
    const dataset: Record<string, string> = {};
    const fakeDocument = { documentElement: { dataset } };

    const runner = new Function("localStorage", "document", script);
    runner(storage, fakeDocument);

    expect(dataset).toEqual({
      theme: "System",
      density: "Comfortable",
      typography: "Large",
      visualization: "High Contrast",
      motion: "Reduced",
    });
  });

  it("resolves effective motion with OS reduced-motion precedence", () => {
    expect(resolveEffectiveMotion("System", false)).toBe("full");
    expect(resolveEffectiveMotion("System", true)).toBe("reduced");
    expect(resolveEffectiveMotion("Reduced", false)).toBe("reduced");
    expect(resolveEffectiveMotion("Reduced", true)).toBe("reduced");
    expect(resolveEffectiveMotion("Full", false)).toBe("full");
    expect(resolveEffectiveMotion("Full", true)).toBe("reduced");
  });
});
