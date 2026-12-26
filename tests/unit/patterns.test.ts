import { describe, expect, it } from "vitest";
import type { AttemptRecord } from "@/lib/learning/attempts";
import {
  computeWeakPatterns,
  createPatternEntry,
  findPatternsForTarget,
  searchPatterns,
} from "@/lib/knowledge/patterns";

describe("patterns", () => {
  it("associates cues, multiple questions, templates and mistakes while concealing blind questions", () => {
    const pattern = createPatternEntry({
      id: "pat-sliding-window",
      name: "Variable Sliding Window",
      summary: "Expand right, shrink left when constraint breaks.",
      recognitionCues: ["longest subarray", "at most k distinct"],
      topicIds: ["topic-6"],
      questionIds: ["q-1", "q-2", "q-blind"],
      templateIds: ["tpl-window-variable"],
      mistakeTags: ["edge cases"],
      nowIso: "2026-12-26T10:00:00.000Z",
    });

    const visible = searchPatterns([pattern], "longest", new Set(["q-blind"]));
    expect(visible).toHaveLength(1);
    expect(visible[0].questionIds).toEqual(["q-1", "q-2"]);

    const linked = findPatternsForTarget([pattern], { questionId: "q-2" });
    expect(linked.map((p) => p.id)).toEqual(["pat-sliding-window"]);
    const concealedLinked = findPatternsForTarget([pattern], {
      questionId: "q-blind",
      concealedQuestionIds: new Set(["q-blind"]),
    });
    expect(concealedLinked).toHaveLength(0);
  });

  it("identifies weak patterns from failed or assisted attempts", () => {
    const pattern = createPatternEntry({
      id: "pat-bs",
      name: "Binary Search on Answer",
      questionIds: ["q-10", "q-11"],
      mistakeTags: ["off-by-one"],
      nowIso: "2026-12-26T10:00:00.000Z",
    });
    const attempts: AttemptRecord[] = [
      {
        id: "a-1",
        questionId: "q-10",
        leetcodeId: 10,
        outcome: "could_not_solve",
        durationMs: 25 * 60_000,
        assistance: 2,
        tags: ["edge cases"],
        recordedAt: "2026-12-26T09:00:00.000Z",
      },
      {
        id: "a-2",
        questionId: "q-11",
        leetcodeId: 11,
        outcome: "solved_with_help",
        durationMs: 30 * 60_000,
        assistance: 1,
        tags: [],
        recordedAt: "2026-12-26T09:30:00.000Z",
      },
    ];

    const weak = computeWeakPatterns([pattern], attempts, new Set());
    expect(weak).toHaveLength(1);
    expect(weak[0].pattern.id).toBe("pat-bs");
    expect(weak[0].strugglingCount).toBe(2);
    expect(weak[0].practiceQuestionIds).toEqual(["q-10", "q-11"]);
  });
});
