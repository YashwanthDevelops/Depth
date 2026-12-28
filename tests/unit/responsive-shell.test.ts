import { describe, expect, it } from "vitest";
import {
  DESKTOP_MIN_WIDTH,
  MOBILE_MAX_WIDTH,
  TABLET_MAX_WIDTH,
  resolveNavPresentation,
  resolveViewportTier,
} from "@/lib/shell/responsive";

describe("responsive shell breakpoints", () => {
  it("maps mobile widths (360, 390, 430) to mobile tier and mobile-sheet", () => {
    for (const width of [360, 390, 430, MOBILE_MAX_WIDTH]) {
      const tier = resolveViewportTier(width);
      expect(tier).toBe("mobile");
      expect(resolveNavPresentation(tier)).toBe("mobile-sheet");
    }
  });

  it("maps tablet widths (768..1023) to tablet tier and tablet-overlay", () => {
    for (const width of [768, 820, TABLET_MAX_WIDTH]) {
      const tier = resolveViewportTier(width);
      expect(tier).toBe("tablet");
      expect(resolveNavPresentation(tier)).toBe("tablet-overlay");
    }
  });

  it("maps desktop widths (1024, 1366, 1440, 1920) to desktop tier and desktop-rail", () => {
    for (const width of [DESKTOP_MIN_WIDTH, 1366, 1440, 1920]) {
      const tier = resolveViewportTier(width);
      expect(tier).toBe("desktop");
      expect(resolveNavPresentation(tier)).toBe("desktop-rail");
    }
  });
});
