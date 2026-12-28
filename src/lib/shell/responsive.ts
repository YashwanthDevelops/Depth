export type ViewportTier = "mobile" | "tablet" | "desktop";

export type NavPresentation = "mobile-sheet" | "tablet-overlay" | "desktop-rail";

export const MOBILE_MAX_WIDTH = 767;
export const TABLET_MAX_WIDTH = 1023;
export const DESKTOP_MIN_WIDTH = 1024;

export function resolveViewportTier(width: number): ViewportTier {
  if (width <= MOBILE_MAX_WIDTH) {
    return "mobile";
  }
  if (width <= TABLET_MAX_WIDTH) {
    return "tablet";
  }
  return "desktop";
}

export function resolveNavPresentation(tier: ViewportTier): NavPresentation {
  switch (tier) {
    case "mobile":
      return "mobile-sheet";
    case "tablet":
      return "tablet-overlay";
    case "desktop":
      return "desktop-rail";
  }
}
