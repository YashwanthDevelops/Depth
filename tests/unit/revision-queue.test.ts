import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { AttemptRecord } from "@/lib/learning/attempts";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
} from "@/lib/learning/spaced-repetition";
import {
  deriveMixedSessionQueue,
  derivePriorSolveAssessmentQueue,
  deriveRevisionWorkspace,
  deriveWeakPatterns,
} from "@/lib/learning/revision-queue";

function ist(date: string, time = "10:00:00"): string {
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

describe("revision queue, prioritization, overdue aging and weak-pattern detection", () => {
  const curriculum = loadPracticeCurriculum();
  const [q1, q2, q3, q4, q5, q6] = curriculum.orderedQuestions;

  it("prioritizes weakened -> failed -> full-solution -> assisted -> difficult -> confident and ages overdue items upward while preserving original due dates", () => {
    const attempts: AttemptRecord[] = [
      // q1: mastered then weakened via early reassessment on 2026-04-29 -> due 2026-04-30
      makeAttempt("w1", q1.id, "independent_with_difficulty", ist("2026-03-01")),
      makeAttempt("w2", q1.id, "independent_with_difficulty", ist("2026-03-08")),
      makeAttempt("w3", q1.id, "independent_with_difficulty", ist("2026-03-22")),
      makeAttempt("w4", q1.id, "confident_and_optimal", ist("2026-04-21")),
      makeAttempt("w5", q1.id, "could_not_solve", ist("2026-04-29"), { earlyReassessment: true }),
      // q2: failed on 2026-04-29 -> due 2026-04-30
      makeAttempt("f1", q2.id, "could_not_solve", ist("2026-04-29")),
      // q3: full solution on 2026-04-29 -> due 2026-04-30
      makeAttempt("fs1", q3.id, "solved_with_help", ist("2026-04-29"), { assistance: 4 }),
      // q4: assisted (hint) on 2026-04-26 -> due 2026-04-30
      makeAttempt("as1", q4.id, "solved_with_help", ist("2026-04-26"), { assistance: 1 }),
      // q5: independent with difficulty on 2026-04-23 -> due 2026-04-30
      makeAttempt("id1", q5.id, "independent_with_difficulty", ist("2026-04-23")),
      // q6: confident on 2026-04-16 -> due 2026-04-30
      makeAttempt("c1", q6.id, "confident_and_optimal", ist("2026-04-16")),
    ];

    const learning = deriveLearningState(
      curriculum,
      attempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(ist("2026-04-30", "12:00:00")),
    );

    const workspace = deriveRevisionWorkspace(
      curriculum,
      learning,
      DEFAULT_LEARNING_SETTINGS,
      { view: "due" },
    );

    expect(workspace.items.map((item) => item.question.id)).toEqual([
      q1.id,
      q2.id,
      q3.id,
      q4.id,
      q5.id,
      q6.id,
    ]);

    // Now test overdue aging: q6 was due 2026-04-15 (15 days overdue on 2026-04-30 -> +2 tiers = +20 -> score 30)
    // while q5 is due 2026-04-30 (0 overdue -> score 20). q6 ages above q5 while preserving original due date!
    const agedAttempts: AttemptRecord[] = [
      makeAttempt("id-fresh", q5.id, "independent_with_difficulty", ist("2026-04-23")),
      makeAttempt("conf-old", q6.id, "confident_and_optimal", ist("2026-04-01")),
    ];
    const agedLearning = deriveLearningState(
      curriculum,
      agedAttempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(ist("2026-04-30", "12:00:00")),
    );
    const agedWorkspace = deriveRevisionWorkspace(
      curriculum,
      agedLearning,
      DEFAULT_LEARNING_SETTINGS,
      { view: "due" },
    );
    expect(agedWorkspace.items[0].question.id).toBe(q6.id);
    expect(agedWorkspace.items[0].state.originalDueDate).toBe("2026-04-15");
    expect(agedWorkspace.items[0].state.overdueDays).toBe(15);
  });

  it("enforces minimum-evidence thresholds for weak-pattern practice", () => {
    const subtopic = curriculum.topics[0].subtopics[0];
    const [a, b] = subtopic.questions;

    // Only 1 question failed -> below minimum 2 questions threshold
    const single = deriveLearningState(
      curriculum,
      [makeAttempt("1", a.id, "could_not_solve", ist("2026-04-01"))],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(ist("2026-04-02")),
    );
    expect(deriveWeakPatterns(curriculum, single, DEFAULT_LEARNING_SETTINGS)).toEqual([]);

    // 2 questions failed in same subtopic -> meets threshold (>=2 questions, >=2 weak events)
    const two = deriveLearningState(
      curriculum,
      [
        makeAttempt("1", a.id, "could_not_solve", ist("2026-04-01")),
        makeAttempt("2", b.id, "solved_with_help", ist("2026-04-01"), { assistance: 3 }),
      ],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(ist("2026-04-02")),
    );
    const patterns = deriveWeakPatterns(curriculum, two, DEFAULT_LEARNING_SETTINGS);
    expect(patterns.length).toBe(1);
    expect(patterns[0]).toMatchObject({
      subtopicId: subtopic.id,
      weakEvents: 2,
      attemptedCount: 2,
    });
  });

  it("orders mixed sessions reviews-first by default, supports new-first, and lists prior-solve flags in curriculum order", () => {
    expect(deriveMixedSessionQueue(["lc-10", "lc-20"], ["lc-1", "lc-2"], "reviews_first")).toEqual([
      "lc-10",
      "lc-20",
      "lc-1",
      "lc-2",
    ]);
    expect(deriveMixedSessionQueue(["lc-10", "lc-20"], ["lc-1", "lc-2"], "new_first")).toEqual([
      "lc-1",
      "lc-2",
      "lc-10",
      "lc-20",
    ]);

    const emptyLearning = deriveLearningState(
      curriculum,
      [],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(ist("2026-04-01")),
    );
    const priorQueue = derivePriorSolveAssessmentQueue(curriculum, emptyLearning);
    expect(priorQueue.length).toBe(30);
    for (let i = 1; i < priorQueue.length; i++) {
      expect(priorQueue[i].practiceNumber).toBeGreaterThan(priorQueue[i - 1].practiceNumber);
    }
  });
});
