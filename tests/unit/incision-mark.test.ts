import { describe, expect, it } from "vitest";
import {
  INCISION_PATH_D,
  INCISION_VIEWBOX,
  WORDMARK_RATIO,
  wordmarkFontSize,
} from "@/components/ui/incision-mark";

describe("Incision identity baseline", () => {
  it("preserves the approved F0 Incision SVG geometry verbatim", () => {
    expect(INCISION_VIEWBOX).toBe("0 0 48 48");
    expect(INCISION_PATH_D).toBe(
      "M4 5H26C37 5 44 13 44 24S37 43 26 43H19L23 34H26C38 34 38 14 26 14H14L4 24ZM4 30L16 18H25L14 43H4Z",
    );
  });

  it("computes the W1 wordmark size proportionally to mark height", () => {
    expect(WORDMARK_RATIO).toBe(0.84);
    expect(wordmarkFontSize(22)).toBeCloseTo(18.48, 2);
    expect(wordmarkFontSize(18)).toBeCloseTo(15.12, 2);
  });
});
