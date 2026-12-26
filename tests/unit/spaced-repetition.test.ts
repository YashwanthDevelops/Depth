import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { AttemptRecord } from "@/lib/learning/attempts";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";

const MIN = 60_000;

function istTimestamp(date: string, time = "10:00:00"): string {
  return `${date}T${time}+05:30`;
}

function makeAttempt(
  id: string,
  questionId: string,
  outcome: AttemptRecord["outcome"],
  recordedAt: string,
  extra: Partial<AttemptRecord> = {},
): AttemptRecord {
  return {
    id,
    questionId,
    leetcodeId: Number(questionId.slice(3)),
    outcome,
    recordedAt,
    ...extra,
  };
}

describe("spaced repetition, mastery and chronological replay", () => {
  const curriculum = loadPracticeCurriculum();
  const easyQ = curriculum.orderedQuestions.find((q) => q.difficulty === "Easy")!;

  it("applies configurable reset intervals (1, 2, 3, 4, 7, 14) and uses the weakest qualifying result per study day", () => {
    const cases: Array<{
      id: string;
      outcome: AttemptRecord["outcome"];
      assistance?: number;
      expectedDays: number;
    }> = [
      { id: "a1", outcome: "could_not_solve", expectedDays: 1 },
      { id: "a2", outcome: "solved_with_help", assistance: 4, expectedDays: 1 },
      { id: "a3", outcome: "solved_with_help", assistance: 3, expectedDays: 2 },
      { id: "a4", outcome: "solved_with_help", assistance: 2, expectedDays: 3 },
      { id: "a5", outcome: "solved_with_help", expectedDays: 3 },
      { id: "a6", outcome: "solved_with_help", assistance: 1, expectedDays: 4 },
      { id: "a7", outcome: "independent_with_difficulty", expectedDays: 7 },
      { id: "a8", outcome: "confident_and_optimal", expectedDays: 14 },
    ];

    for (const c of cases) {
      const state = deriveLearningState(
        curriculum,
        [
          makeAttempt(c.id, easyQ.id, c.outcome, istTimestamp("2026-04-01"), {
            assistance: c.assistance,
          }),
        ],
        [],
        DEFAULT_LEARNING_SETTINGS,
        Date.parse(istTimestamp("2026-04-01", "18:00:00")),
      );
      const q = state.byQuestion.get(easyQ.id)!;
      expect(q.intervalDays).toBe(c.expectedDays);
    }

    // Same-day failure then confident success -> weakest qualifying result (failure = 1 day) governs
    const sameDay = deriveLearningState(
      curriculum,
      [
        makeAttempt("fail", easyQ.id, "could_not_solve", istTimestamp("2026-04-01", "09:00:00")),
        makeAttempt("win", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-01", "14:00:00")),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-01", "18:00:00")),
    );
    const qSame = sameDay.byQuestion.get(easyQ.id)!;
    expect(qSame.intervalDays).toBe(1);
    expect(qSame.dueDate).toBe("2026-04-02");
    expect(qSame.masteryState).toBe("learning");
    expect(qSame.effectiveAttemptCount).toBe(2);
  });

  it("advances 7 -> 14 -> 30 -> 60 -> 90, holds above 2x target while preserving independence, and reaches mastery after 3 distinct scheduled reviews", () => {
    const attempts: AttemptRecord[] = [
      // Baseline: 2026-04-01 -> 7d (due 2026-04-08)
      makeAttempt("1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-01"), {
        durationMs: 12 * MIN,
      }),
      // Review 1 on 2026-04-08, > 2x target (Easy target 15m -> 31m > 30m): hold at 7d (due 2026-04-15), still counts as independent review 1
      makeAttempt("2", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-08"), {
        durationMs: 31 * MIN,
      }),
      // Review 2 on 2026-04-15, within target: advance 7 -> 14d (due 2026-04-29), review 2
      makeAttempt("3", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-15"), {
        durationMs: 14 * MIN,
      }),
      // Review 3 on 2026-04-29: advance 14 -> 30d (due 2026-05-29), reaches Mastered!
      makeAttempt("4", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-29"), {
        durationMs: 10 * MIN,
      }),
      // Review 4 on 2026-05-29: advance 30 -> 60d (due 2026-07-28)
      makeAttempt("5", easyQ.id, "confident_and_optimal", istTimestamp("2026-05-29"), {
        durationMs: 9 * MIN,
      }),
      // Review 5 on 2026-07-28: advance 60 -> 90d (due 2026-10-26)
      makeAttempt("6", easyQ.id, "confident_and_optimal", istTimestamp("2026-07-28"), {
        durationMs: 8 * MIN,
      }),
      // Review 6 on 2026-10-26: capped at 90d (due 2027-01-24)
      makeAttempt("7", easyQ.id, "confident_and_optimal", istTimestamp("2026-10-26"), {
        durationMs: 8 * MIN,
      }),
    ];

    const atHold = deriveLearningState(
      curriculum,
      attempts.slice(0, 2),
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-08", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(atHold.intervalDays).toBe(7);
    expect(atHold.dueDate).toBe("2026-04-15");
    expect(atHold.heldForDuration).toBe(true);
    expect(atHold.masteryState).toBe("practicing");
    expect(atHold.independentReviewStreak).toBe(1);

    const atMastered = deriveLearningState(
      curriculum,
      attempts.slice(0, 4),
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-29", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(atMastered.intervalDays).toBe(30);
    expect(atMastered.dueDate).toBe("2026-05-29");
    expect(atMastered.masteryState).toBe("mastered");
    expect(atMastered.everMastered).toBe(true);

    const atCap = deriveLearningState(
      curriculum,
      attempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-10-26", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(atCap.intervalDays).toBe(90);
    expect(atCap.dueDate).toBe("2027-01-24");
    expect(atCap.masteryState).toBe("mastered");
  });

  it("weakens mastered items on failure/assistance while preserving past mastery and recovers after 2 qualifying independent reviews", () => {
    const baseMastery: AttemptRecord[] = [
      makeAttempt("1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-01")),
      makeAttempt("2", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-08")),
      makeAttempt("3", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-22")),
      makeAttempt("4", easyQ.id, "confident_and_optimal", istTimestamp("2026-05-22")),
    ];

    // Fail on due date 2026-07-21 -> weakened, reset to 1 day (2026-07-22), everMastered preserved
    const weakened = deriveLearningState(
      curriculum,
      [
        ...baseMastery,
        makeAttempt("5", easyQ.id, "could_not_solve", istTimestamp("2026-07-21")),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-07-21", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(weakened.masteryState).toBe("weakened");
    expect(weakened.everMastered).toBe(true);
    expect(weakened.intervalDays).toBe(1);
    expect(weakened.recoveryStreak).toBe(0);

    // 1st independent recovery review on 2026-07-22 -> still weakened (recovery 1/2), due 2026-07-29
    const rec1 = deriveLearningState(
      curriculum,
      [
        ...baseMastery,
        makeAttempt("5", easyQ.id, "could_not_solve", istTimestamp("2026-07-21")),
        makeAttempt("6", easyQ.id, "independent_with_difficulty", istTimestamp("2026-07-22")),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-07-22", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(rec1.masteryState).toBe("weakened");
    expect(rec1.recoveryStreak).toBe(1);
    expect(rec1.dueDate).toBe("2026-07-29");

    // 2nd independent recovery review on 2026-07-29 -> recovered to mastered!
    const rec2 = deriveLearningState(
      curriculum,
      [
        ...baseMastery,
        makeAttempt("5", easyQ.id, "could_not_solve", istTimestamp("2026-07-21")),
        makeAttempt("6", easyQ.id, "independent_with_difficulty", istTimestamp("2026-07-22")),
        makeAttempt("7", easyQ.id, "confident_and_optimal", istTimestamp("2026-07-29")),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-07-29", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(rec2.masteryState).toBe("mastered");
    expect(rec2.everMastered).toBe(true);
  });

  it("keeps extra practice schedule intact, allows explicit early reassessment without advancing mastery, and excludes non-full-solve modes from mastery", () => {
    const baseline = makeAttempt("1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-01"));
    // Due 2026-04-08. Extra practice on 2026-04-04 leaves due date 2026-04-08 intact.
    const extra = makeAttempt("2", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-04"));
    const afterExtra = deriveLearningState(
      curriculum,
      [baseline, extra],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-04", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterExtra.dueDate).toBe("2026-04-08");
    expect(afterExtra.independentReviewStreak).toBe(0);

    // Explicit early reassessment on 2026-04-04 reschedules without advancing mastery
    const early = makeAttempt("3", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-04"), {
      earlyReassessment: true,
    });
    const afterEarly = deriveLearningState(
      curriculum,
      [baseline, early],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-04", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterEarly.dueDate).toBe("2026-04-18"); // 14d from 2026-04-04
    expect(afterEarly.independentReviewStreak).toBe(0);

    // Non-full-solve mode (recall) on due date does not advance mastery
    const recallAttempt = makeAttempt("4", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-08"), {
      mode: "recall",
    });
    const afterRecall = deriveLearningState(
      curriculum,
      [baseline, recallAttempt],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-08", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterRecall.dueDate).toBe("2026-04-08");
    expect(afterRecall.independentReviewStreak).toBe(0);
  });

  it("applies manual overrides with explanations and reconciles state when earlier attempts are edited or deleted", () => {
    const override: QuestionOverride = {
      questionId: easyQ.id,
      manualDueDate: "2026-04-20",
      manualDueReason: "Exam week",
      manualMastery: "mastered",
      manualMasteryReason: "Verified in mock",
      updatedAt: istTimestamp("2026-04-02"),
    };
    const attempts = [
      makeAttempt("1", easyQ.id, "could_not_solve", istTimestamp("2026-04-01")),
      makeAttempt("2", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-02")),
    ];
    const withOverride = deriveLearningState(
      curriculum,
      attempts,
      [override],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-03")),
    ).byQuestion.get(easyQ.id)!;
    expect(withOverride.dueDate).toBe("2026-04-20");
    expect(withOverride.originalDueDate).toBe("2026-04-09");
    expect(withOverride.masteryState).toBe("mastered");
    expect(withOverride.explanation).toContain("Exam week");

    // Soft-deleting the failure attempt replays chronologically so 2026-04-02 becomes baseline
    const afterDelete = deriveLearningState(
      curriculum,
      [
        { ...attempts[0], deletedAt: istTimestamp("2026-04-03") },
        attempts[1],
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-03")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterDelete.effectiveAttemptCount).toBe(1);
    expect(afterDelete.dueDate).toBe("2026-04-09");
    expect(afterDelete.masteryState).toBe("practicing");
  });

  it("does not count a failed first attempt as baseline and lets newer attempts supersede stale overrides", () => {
    // Fail on day 1 -> NOT baseline; 3 independent solves after baseline are still required for mastery
    const afterFailThenBaseline = deriveLearningState(
      curriculum,
      [
        makeAttempt("f1", easyQ.id, "could_not_solve", istTimestamp("2026-04-01")),
        makeAttempt("b1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-02")),
        makeAttempt("r1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-09")),
        makeAttempt("r2", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-23")),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-23", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterFailThenBaseline.independentReviewStreak).toBe(2);
    expect(afterFailThenBaseline.masteryState).toBe("practicing");

    // Manual override created on 2026-04-02 is superseded by a qualifying review on 2026-04-10
    const override: QuestionOverride = {
      questionId: easyQ.id,
      manualDueDate: "2026-04-10",
      manualDueReason: "Deferred",
      manualMastery: "mastered",
      manualMasteryReason: "Legacy",
      updatedAt: istTimestamp("2026-04-02"),
    };
    const afterNewerAttempt = deriveLearningState(
      curriculum,
      [
        makeAttempt("b", easyQ.id, "independent_with_difficulty", istTimestamp("2026-04-01")),
        makeAttempt("newer", easyQ.id, "could_not_solve", istTimestamp("2026-04-10")),
      ],
      [override],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-10", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(afterNewerAttempt.manualDueOverride).toBeNull();
    expect(afterNewerAttempt.manualMasteryOverride).toBeNull();
    expect(afterNewerAttempt.dueDate).toBe("2026-04-11");
    expect(afterNewerAttempt.masteryState).toBe("learning");
  });

  it("never gives a fast independent early reassessment a shorter interval than a slow one", () => {
    const base: AttemptRecord[] = [
      makeAttempt("1", easyQ.id, "independent_with_difficulty", istTimestamp("2026-03-01")),
      makeAttempt("2", easyQ.id, "independent_with_difficulty", istTimestamp("2026-03-08")),
      makeAttempt("3", easyQ.id, "independent_with_difficulty", istTimestamp("2026-03-22")),
      // Now at 30d interval (due 2026-04-21)
    ];
    const fastEarly = deriveLearningState(
      curriculum,
      [
        ...base,
        makeAttempt("4", easyQ.id, "confident_and_optimal", istTimestamp("2026-04-01"), {
          earlyReassessment: true,
          durationMs: 10 * MIN,
        }),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(istTimestamp("2026-04-01", "18:00:00")),
    ).byQuestion.get(easyQ.id)!;
    expect(fastEarly.intervalDays).toBe(30);
    expect(fastEarly.dueDate).toBe("2026-05-01");
  });
});
