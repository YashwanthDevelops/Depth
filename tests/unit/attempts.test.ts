import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  ATTEMPT_OUTCOMES,
  createAttemptRecord,
  deriveCurriculumProgress,
  getAttemptOutcomeMeta,
  isIndependentOutcome,
  sanitizeAttemptRecord,
  sanitizeAttemptRecords,
} from "@/lib/learning/attempts";

describe("attempt outcomes and local progress calculation", () => {
  it("rejects a duplicate with conflicting question identities before counting credit", () => {
    const curriculum = loadPracticeCurriculum();
    const [first, second] = curriculum.orderedQuestions;
    const valid = createAttemptRecord(first, "confident_and_optimal", "2026-12-25T10:00:00Z", "a");
    const conflicting = { ...valid, id: "b", questionId: second.id };
    const progress = deriveCurriculumProgress(curriculum, [valid, conflicting]);

    expect(progress.overall).toMatchObject({ coveredCount: 1, independentCount: 1 });
    expect(sanitizeAttemptRecord(conflicting)).toBeNull();
  });

  it("defines the four required attempt outcomes and distinguishes unaided successes", () => {
    expect(ATTEMPT_OUTCOMES.map((item) => item.id)).toEqual([
      "could_not_solve",
      "solved_with_help",
      "independent_with_difficulty",
      "confident_and_optimal",
    ]);
    expect(ATTEMPT_OUTCOMES.map((item) => item.label)).toEqual([
      "Could not solve",
      "Solved with help",
      "Independent with difficulty",
      "Confident and optimal",
    ]);

    expect(isIndependentOutcome("could_not_solve")).toBe(false);
    expect(isIndependentOutcome("solved_with_help")).toBe(false);
    expect(isIndependentOutcome("independent_with_difficulty")).toBe(true);
    expect(isIndependentOutcome("confident_and_optimal")).toBe(true);

    expect(getAttemptOutcomeMeta("confident_and_optimal")).toMatchObject({
      id: "confident_and_optimal",
      label: "Confident and optimal",
      independent: true,
    });
  });

  it("creates, sanitizes, and chronologically sorts valid attempt records while rejecting malformed payloads", () => {
    const first = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "could_not_solve",
      "2026-12-25T10:00:00.000Z",
      "attempt-1",
    );
    const second = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "independent_with_difficulty",
      "2026-12-25T10:15:00.000Z",
      "attempt-2",
    );

    expect(first).toEqual({
      id: "attempt-1",
      questionId: "lc-485",
      leetcodeId: 485,
      outcome: "could_not_solve",
      recordedAt: "2026-12-25T10:00:00.000Z",
    });

    expect(sanitizeAttemptRecord(first)).toEqual(first);
    expect(sanitizeAttemptRecord(null)).toBeNull();
    expect(sanitizeAttemptRecord({ ...first, outcome: "unknown" })).toBeNull();
    expect(sanitizeAttemptRecord({ ...first, leetcodeId: -1 })).toBeNull();
    expect(sanitizeAttemptRecord({ ...first, questionId: "" })).toBeNull();
    expect(sanitizeAttemptRecord({ ...first, recordedAt: "not-a-date" })).toBeNull();

    const sanitizedList = sanitizeAttemptRecords([
      second,
      { id: "bad", questionId: "lc-1", leetcodeId: 1, outcome: "bad", recordedAt: "x" },
      first,
    ]);
    expect(sanitizedList).toEqual([first, second]);
  });

  it("keeps 30 prior solves separate from this pass when no attempts have been recorded", () => {
    const curriculum = loadPracticeCurriculum();
    const progress = deriveCurriculumProgress(curriculum, []);

    expect(progress.overall).toEqual({
      totalCount: 288,
      coveredCount: 0,
      independentCount: 0,
      priorReviewCount: 30,
    });

    const arraysTopic = progress.byTopic.get("topic-1");
    expect(arraysTopic).toEqual({
      totalCount: 12,
      coveredCount: 0,
      independentCount: 0,
      priorReviewCount: 5,
    });

    const runningStateSubtopic = progress.bySubtopic.get("topic-1-running-state");
    expect(runningStateSubtopic).toEqual({
      totalCount: 7,
      coveredCount: 0,
      independentCount: 0,
      priorReviewCount: 3,
    });

    expect(progress.byQuestion.get("lc-485")).toEqual({
      attemptCount: 0,
      covered: false,
      independent: false,
      latestAttempt: null,
    });
  });

  it("counts each attempted question once for coverage, counts only unaided successes for independent progress, and keeps prior experience separate", () => {
    const curriculum = loadPracticeCurriculum();

    // LC 485 (#1, Arrays -> Running state, priorReview: true):
    // attempt 1: could_not_solve, attempt 2: solved_with_help, attempt 3: independent_with_difficulty
    // LC 448 (#8, Arrays -> Index placement):
    // attempt 1: solved_with_help (covered only, not independent)
    // LC 41 (#10, Arrays -> Index placement):
    // attempt 1: confident_and_optimal, attempt 2: solved_with_help (still independent this pass, latest is solved_with_help)
    // Unknown question (should be ignored for curriculum totals)
    const attempts = [
      createAttemptRecord(
        { id: "lc-485", leetcodeId: 485 },
        "could_not_solve",
        "2026-12-25T10:00:00.000Z",
        "a-1",
      ),
      createAttemptRecord(
        { id: "lc-485", leetcodeId: 485 },
        "solved_with_help",
        "2026-12-25T10:05:00.000Z",
        "a-2",
      ),
      createAttemptRecord(
        { id: "lc-485", leetcodeId: 485 },
        "independent_with_difficulty",
        "2026-12-25T10:10:00.000Z",
        "a-3",
      ),
      createAttemptRecord(
        { id: "lc-448", leetcodeId: 448 },
        "solved_with_help",
        "2026-12-25T10:12:00.000Z",
        "a-4",
      ),
      createAttemptRecord(
        { id: "lc-41", leetcodeId: 41 },
        "confident_and_optimal",
        "2026-12-25T10:15:00.000Z",
        "a-5",
      ),
      createAttemptRecord(
        { id: "lc-41", leetcodeId: 41 },
        "solved_with_help",
        "2026-12-25T10:20:00.000Z",
        "a-6",
      ),
      createAttemptRecord(
        { id: "lc-999999", leetcodeId: 999999 },
        "confident_and_optimal",
        "2026-12-25T10:25:00.000Z",
        "a-unknown",
      ),
    ];

    const progress = deriveCurriculumProgress(curriculum, attempts);

    // 3 unique practice questions attempted, 2 solved unaided at least once, 30 prior solves unchanged
    expect(progress.overall).toEqual({
      totalCount: 288,
      coveredCount: 3,
      independentCount: 2,
      priorReviewCount: 30,
    });

    expect(progress.byTopic.get("topic-1")).toEqual({
      totalCount: 12,
      coveredCount: 3,
      independentCount: 2,
      priorReviewCount: 5,
    });

    expect(progress.bySubtopic.get("topic-1-running-state")).toEqual({
      totalCount: 7,
      coveredCount: 1,
      independentCount: 1,
      priorReviewCount: 3,
    });

    expect(progress.bySubtopic.get("topic-1-index-placement")).toEqual({
      totalCount: 3,
      coveredCount: 2,
      independentCount: 1,
      priorReviewCount: 1,
    });

    expect(progress.byQuestion.get("lc-485")).toEqual({
      attemptCount: 3,
      covered: true,
      independent: true,
      latestAttempt: attempts[2],
    });

    expect(progress.byQuestion.get("lc-448")).toEqual({
      attemptCount: 1,
      covered: true,
      independent: false,
      latestAttempt: attempts[3],
    });

    expect(progress.byQuestion.get("lc-41")).toEqual({
      attemptCount: 2,
      covered: true,
      independent: true,
      latestAttempt: attempts[5],
    });
  });
});
it("counts repeated attempts once per difficulty", () => {
  const curriculum = loadPracticeCurriculum();
  const question = curriculum.orderedQuestions[0];
  const progress = deriveCurriculumProgress(curriculum, [
    createAttemptRecord(question, "could_not_solve", "2026-12-25T10:00:00Z", "a"),
    createAttemptRecord(question, "confident_and_optimal", "2026-12-25T11:00:00Z", "b"),
  ]);
  expect(progress.byDifficulty.Easy).toMatchObject({ coveredCount: 1, independentCount: 1 });
  expect(progress.byDifficulty.Hard.coveredCount).toBe(0);
});
