import { describe, expect, it } from "vitest";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { DEFAULT_LEARNING_SETTINGS } from "@/lib/learning/spaced-repetition";
import { createEmptyPlannerState } from "@/lib/planner/types";
import { deriveAnalyticsSnapshot } from "@/lib/analytics/analytics";
import {
  buildTopicMatrixModel,
  computeAlignedSegments,
  sortTopicMatrixRows,
} from "@/lib/analytics/topic-matrix";

const NOW_MS = Date.parse("2026-04-10T10:00:00+05:30");

function makeCurriculum(topicSizes: number[]): PracticeCurriculum {
  let practiceNumber = 1;
  const topics = topicSizes.map((size, tIdx) => {
    const topicId = `topic-${tIdx + 1}`;
    const title = `Topic ${tIdx + 1}`;
    const questions = Array.from({ length: size }, (_, qIdx) => {
      const num = practiceNumber++;
      return {
        id: `lc-${num}`,
        leetcodeId: num,
        practiceNumber: num,
        topicId,
        topicNumber: tIdx + 1,
        topicTitle: title,
        subtopicId: `sub-${tIdx + 1}`,
        subtopicTitle: "Core",
        title: `Question ${num}`,
        url: `https://leetcode.com/problems/question-${num}/`,
        difficulty: (qIdx % 3 === 0 ? "Easy" : qIdx % 3 === 1 ? "Medium" : "Hard") as
          | "Easy"
          | "Medium"
          | "Hard",
        priorReview: false,
      };
    });

    return {
      id: topicId,
      number: tIdx + 1,
      title,
      region: "Foundations" as const,
      questionCount: size,
      priorReviewCount: 0,
      subtopics: [
        {
          id: `sub-${tIdx + 1}`,
          topicId,
          title: "Core",
          order: 1,
          questions,
        },
      ],
    };
  });

  return {
    topicCount: topics.length,
    subtopicCount: topics.length,
    questionCount: practiceNumber - 1,
    priorReviewCount: 0,
    topics,
    orderedQuestions: topics.flatMap((topic) => topic.subtopics.flatMap((subtopic) => subtopic.questions)),
  };
}

function makeAttempt(
  id: string,
  questionId: string,
  outcome: AttemptRecord["outcome"],
  recordedAt = "2026-04-09T10:00:00+05:30",
): AttemptRecord {
  return {
    id,
    questionId,
    leetcodeId: Number(questionId.slice(3)),
    outcome,
    recordedAt,
    mode: "full_solve",
    assistance: outcome === "confident_and_optimal" || outcome === "independent_with_difficulty" ? 0 : 2,
    gaveUp: outcome === "could_not_solve",
    durationMs: 15 * 60_000,
  };
}

describe("topic-matrix model", () => {
  it("computes aligned segments for no data, partial data, and large selections", () => {
    // No data (0 active questions)
    expect(computeAlignedSegments(0, 0, 10)).toEqual({
      filledSegments: 0,
      segmentCount: 10,
    });

    // Zero progress on active questions
    expect(computeAlignedSegments(0, 12, 10)).toEqual({
      filledSegments: 0,
      segmentCount: 10,
    });

    // Partial data: 1 out of 50 should still show at least 1 filled segment so progress is visible
    expect(computeAlignedSegments(1, 50, 10)).toEqual({
      filledSegments: 1,
      segmentCount: 10,
    });

    // Exact half
    expect(computeAlignedSegments(5, 10, 10)).toEqual({
      filledSegments: 5,
      segmentCount: 10,
    });

    // Full completion on large selection
    expect(computeAlignedSegments(120, 120, 10)).toEqual({
      filledSegments: 10,
      segmentCount: 10,
    });
  });

  it("handles no data state with reconciled zero denominators and null percentages", () => {
    const curriculum = makeCurriculum([0, 0]);
    const snapshot = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts: [],
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-10"),
      cycleScopeId: "all_history",
      topicScopeId: "all",
      nowMs: NOW_MS,
    });

    const model = buildTopicMatrixModel(snapshot);
    expect(model.totalActiveQuestions).toBe(0);
    expect(model.denominatorsReconciled).toBe(true);
    expect(model.overview.map((m) => [m.id, m.numerator, m.denominator, m.percent])).toEqual([
      ["coverage", 0, 0, null],
      ["independent", 0, 0, null],
      ["mastery", 0, 0, null],
    ]);
    expect(model.rows).toHaveLength(2);
    expect(model.rows[0]?.metrics.coverage).toMatchObject({
      numerator: 0,
      denominator: 0,
      percent: null,
      filledSegments: 0,
    });
  });

  it("reconciles denominators with active questions across partial data and large selections", () => {
    // 25 topics with 10 questions each = 250 active questions
    const curriculum = makeCurriculum(Array.from({ length: 25 }, () => 10));
    const attempts: AttemptRecord[] = [
      // Topic 1: 2 covered, 1 independent (confident_and_optimal)
      makeAttempt("a1", "lc-1", "confident_and_optimal"),
      makeAttempt("a2", "lc-2", "solved_with_help"),
      // Topic 2: 1 covered, 0 independent
      makeAttempt("a3", "lc-11", "could_not_solve"),
    ];

    const snapshot = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts,
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-10"),
      cycleScopeId: "all_history",
      topicScopeId: "all",
      nowMs: NOW_MS,
    });

    const model = buildTopicMatrixModel(snapshot);
    expect(model.totalActiveQuestions).toBe(250);
    expect(model.denominatorsReconciled).toBe(true);
    expect(model.rows).toHaveLength(25);

    const overviewById = new Map(model.overview.map((m) => [m.id, m]));
    expect(overviewById.get("coverage")).toMatchObject({
      numerator: 3,
      denominator: 250,
      percent: 1.2,
      unit: "%",
    });
    expect(overviewById.get("independent")).toMatchObject({
      numerator: 1,
      denominator: 250,
      percent: 0.4,
      unit: "%",
    });

    const topic1 = model.rows[0]!;
    expect(topic1.metrics.coverage).toMatchObject({
      numerator: 2,
      denominator: 10,
      percent: 20,
      filledSegments: 2,
      segmentCount: 10,
    });
    expect(topic1.metrics.independent).toMatchObject({
      numerator: 1,
      denominator: 10,
      percent: 10,
      filledSegments: 1,
      segmentCount: 10,
    });

    // Sorting by coverage descending puts Topic 1 first, then Topic 2
    const sorted = sortTopicMatrixRows(model.rows, "coverage");
    expect(sorted[0]?.topicId).toBe("topic-1");
    expect(sorted[1]?.topicId).toBe("topic-2");
  });

  it("normalizes segment counts and reconciles scoped denominators with active topic questions", () => {
    const curriculum = makeCurriculum([12, 8, 10]);
    const archivedQuestion = {
      ...curriculum.topics[0]!.subtopics[0]!.questions[0]!,
      id: "lc-archived-1",
      leetcodeId: 9001,
      title: "Archived Question 1",
    };
    const snapshot = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [archivedQuestion],
      questionMetadataById: new Map(),
      attempts: [
        makeAttempt("a1", "lc-1", "confident_and_optimal"),
        makeAttempt("a-archived", "lc-archived-1", "confident_and_optimal"),
      ],
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-10"),
      cycleScopeId: "all_history",
      topicScopeId: "topic-2",
      nowMs: NOW_MS,
    });

    const model = buildTopicMatrixModel(snapshot, 8);
    expect(model.segmentCount).toBe(8);
    expect(model.rows[0]?.metrics.coverage.segmentCount).toBe(8);
    expect(buildTopicMatrixModel(snapshot, 0).segmentCount).toBe(1);

    expect(model.totalActiveQuestions).toBe(30);
    expect(model.denominatorsReconciled).toBe(true);
    expect(model.rows).toHaveLength(3);
    expect(model.rows[0]).toMatchObject({ activeCount: 12, archivedCount: 1 });
    expect(model.rows[0]?.metrics.coverage).toMatchObject({
      numerator: 1,
      denominator: 12,
      percent: 8.3,
      filledSegments: 1,
      segmentCount: 8,
    });

    expect(model.overview.map((m) => [m.id, m.numerator, m.denominator])).toEqual([
      ["coverage", 0, 8],
      ["independent", 0, 8],
      ["mastery", 0, 8],
    ]);
  });

  it("sorts by due reviews descending with curriculum tie-break without mutating input", () => {
    const curriculum = makeCurriculum([10, 10, 10]);
    const snapshot = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts: [],
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-10"),
      cycleScopeId: "all_history",
      topicScopeId: "all",
      nowMs: NOW_MS,
    });
    const model = buildTopicMatrixModel(snapshot);
    const rows = model.rows.map((row, i) => ({ ...row, dueCount: i === 2 ? 5 : i === 0 ? 2 : 2 }));
    const sorted = sortTopicMatrixRows(rows, "due");
    expect(sorted.map((r) => r.topicId)).toEqual(["topic-3", "topic-1", "topic-2"]);
    expect(rows[0]?.topicId).toBe("topic-1");
  });
});
