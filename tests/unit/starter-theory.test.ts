import { describe, expect, it } from "vitest";
import curriculum from "@/lib/curriculum/practice-curriculum.json";
import {
  STARTER_THEORY_BY_TOPIC_ID,
  STARTER_THEORY_VERSION,
  accumulateActiveTheoryTime,
  mergeStarterTheoryWithOverride,
} from "@/lib/knowledge/starter-theory";

describe("starter theory", () => {
  it("supplies concise starter theory with all required sections for all 25 topics", () => {
    const topicIds = curriculum.topics.map((t) => t.id);
    expect(topicIds).toHaveLength(25);
    for (const id of topicIds) {
      const theory = STARTER_THEORY_BY_TOPIC_ID[id];
      expect(theory, `missing theory for ${id}`).toBeDefined();
      expect(theory.intuition.trim().length).toBeGreaterThan(10);
      expect(theory.operations.trim().length).toBeGreaterThan(5);
      expect(theory.complexity.trim().length).toBeGreaterThan(5);
      expect(theory.recognition.trim().length).toBeGreaterThan(5);
      expect(theory.pitfalls.trim().length).toBeGreaterThan(5);
      expect(theory.prerequisites.trim().length).toBeGreaterThan(2);
      expect(theory.order).toBeGreaterThanOrEqual(1);
      expect(theory.order).toBeLessThanOrEqual(25);
      expect(theory.javaGuidance.trim().length).toBeGreaterThan(5);
    }
  });

  it("keeps personal additions safe across starter reference updates", () => {
    const merged = mergeStarterTheoryWithOverride("topic-1", {
      topicId: "topic-1",
      baseVersion: STARTER_THEORY_VERSION - 1,
      personalNotes: "My custom invariant reminder",
      personalPitfalls: "Watch for n == 0",
      personalJavaNotes: "Prefer Arrays.copyOf",
      updatedAt: "2026-12-26T10:00:00.000Z",
    });

    expect(merged).not.toBeNull();
    expect(merged!.starter.intuition.length).toBeGreaterThan(10);
    expect(merged!.personalNotes).toBe("My custom invariant reminder");
    expect(merged!.personalPitfalls).toBe("Watch for n == 0");
    expect(merged!.personalJavaNotes).toBe("Prefer Arrays.copyOf");
    expect(merged!.hasNewerStarterVersion).toBe(true);
  });

  it("counts overlapping active theory time intervals only once", () => {
    const first = accumulateActiveTheoryTime(
      undefined,
      { startMs: 1_000, endMs: 11_000 }, // 10s
      "topic-1",
      "2026-12-26T10:00:00.000Z",
    );
    expect(first.totalActiveSeconds).toBe(10);

    // Overlaps [6_000, 11_000] and adds [11_000, 21_000] => total 20s, not 25s
    const second = accumulateActiveTheoryTime(
      first,
      { startMs: 6_000, endMs: 21_000 },
      "topic-1",
      "2026-12-26T10:00:21.000Z",
    );
    expect(second.totalActiveSeconds).toBe(20);

    // Duplicate exact interval adds 0s
    const third = accumulateActiveTheoryTime(
      second,
      { startMs: 1_000, endMs: 11_000 },
      "topic-1",
      "2026-12-26T10:00:22.000Z",
    );
    expect(third.totalActiveSeconds).toBe(20);

    // Invalid (end <= start) ignored
    const fourth = accumulateActiveTheoryTime(
      third,
      { startMs: 50_000, endMs: 40_000 },
      "topic-1",
      "2026-12-26T10:00:25.000Z",
    );
    expect(fourth.totalActiveSeconds).toBe(20);
  });
});
