import { describe, expect, it } from "vitest";
import { resolveFocusTrapTarget } from "@/lib/shell/focus-trap";

describe("resolveFocusTrapTarget", () => {
  const first = { id: "first" };
  const middle = { id: "middle" };
  const last = { id: "last" };
  const outside = { id: "outside" };
  const focusables = [first, middle, last];

  it("wraps forward Tab from last element to first element", () => {
    expect(
      resolveFocusTrapTarget(focusables, last, false),
    ).toBe(first);
  });

  it("wraps backward Shift+Tab from first element to last element", () => {
    expect(
      resolveFocusTrapTarget(focusables, first, true),
    ).toBe(last);
  });

  it("returns null when Tab moves within the middle of the container", () => {
    expect(
      resolveFocusTrapTarget(focusables, middle, false),
    ).toBeNull();
    expect(
      resolveFocusTrapTarget(focusables, middle, true),
    ).toBeNull();
  });

  it("pulls focus into the container when activeElement is outside", () => {
    expect(
      resolveFocusTrapTarget(focusables, outside, false),
    ).toBe(first);
    expect(
      resolveFocusTrapTarget(focusables, outside, true),
    ).toBe(last);
    expect(
      resolveFocusTrapTarget(focusables, null, false),
    ).toBe(first);
  });

  it("returns null when there are no focusable elements", () => {
    expect(resolveFocusTrapTarget([], null, false)).toBeNull();
  });
});
