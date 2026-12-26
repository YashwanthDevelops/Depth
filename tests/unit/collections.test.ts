import { describe, expect, it } from "vitest";
import type { AttemptRecord } from "@/lib/learning/attempts";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
} from "@/lib/learning/spaced-repetition";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  computeCollectionProgress,
  createEmptyCollectionsState,
  evaluateSmartCollection,
  exportCollectionJson,
  importCollectionJson,
  type ProblemCollection,
} from "@/lib/collections/collections";

describe("collections and smart rules engine", () => {
  const curriculum = loadPracticeCurriculum();
  const easyQ = curriculum.orderedQuestions.find((q) => q.difficulty === "Easy")!;
  const hardQ = curriculum.orderedQuestions.find((q) => q.difficulty === "Hard")!;
  const medQ = curriculum.orderedQuestions.find((q) => q.difficulty === "Medium")!;

  const makeAttempt = (overrides: Partial<AttemptRecord>): AttemptRecord => ({
    id: `att-${Math.random().toString(36).slice(2)}`,
    questionId: easyQ.id,
    leetcodeId: easyQ.leetcodeId,
    outcome: "independent_with_difficulty",
    recordedAt: "2026-11-01T10:00:00.000Z",
    ...overrides,
  });

  it("evaluates smart collection conditions accurately", () => {
    const attempts: AttemptRecord[] = [
      // easyQ: slow (40m > 15m target) + repeated help
      makeAttempt({
        id: "a1",
        questionId: easyQ.id,
        leetcodeId: easyQ.leetcodeId,
        outcome: "solved_with_help",
        assistance: 2,
        durationMs: 40 * 60_000,
        recordedAt: "2026-11-01T10:00:00.000Z",
      }),
      makeAttempt({
        id: "a2",
        questionId: easyQ.id,
        leetcodeId: easyQ.leetcodeId,
        outcome: "solved_with_help",
        assistance: 3,
        durationMs: 45 * 60_000,
        recordedAt: "2026-11-03T10:00:00.000Z",
      }),
      // hardQ: consecutive failures, no independent solve
      makeAttempt({
        id: "a3",
        questionId: hardQ.id,
        leetcodeId: hardQ.leetcodeId,
        outcome: "could_not_solve",
        gaveUp: true,
        recordedAt: "2026-11-02T10:00:00.000Z",
      }),
      makeAttempt({
        id: "a4",
        questionId: hardQ.id,
        leetcodeId: hardQ.leetcodeId,
        outcome: "could_not_solve",
        recordedAt: "2026-11-04T10:00:00.000Z",
      }),
      // medQ: independent solve (should not match failures)
      makeAttempt({
        id: "a5",
        questionId: medQ.id,
        leetcodeId: medQ.leetcodeId,
        outcome: "confident_and_optimal",
        durationMs: 12 * 60_000,
        recordedAt: "2026-11-01T10:00:00.000Z",
      }),
    ];

    const nowMs = Date.parse("2026-11-30T10:00:00.000Z");
    const learning = deriveLearningState(curriculum, attempts, [], DEFAULT_LEARNING_SETTINGS, nowMs);
    const questions = [easyQ, medQ, hardQ];

    const slow = evaluateSmartCollection(
      { conditions: ["slow"], match: "all" },
      questions,
      learning,
      attempts,
      DEFAULT_LEARNING_SETTINGS,
    );
    expect(slow).toContain(easyQ.id);
    expect(slow).not.toContain(medQ.id);

    const repeatedHelp = evaluateSmartCollection(
      { conditions: ["repeated_help"], match: "all" },
      questions,
      learning,
      attempts,
      DEFAULT_LEARNING_SETTINGS,
    );
    expect(repeatedHelp).toEqual([easyQ.id]);

    const consecutiveFailures = evaluateSmartCollection(
      { conditions: ["consecutive_failures"], match: "all" },
      questions,
      learning,
      attempts,
      DEFAULT_LEARNING_SETTINGS,
    );
    expect(consecutiveFailures).toEqual([hardQ.id]);

    const hardNoInd = evaluateSmartCollection(
      { conditions: ["hard_no_independent"], match: "all" },
      questions,
      learning,
      attempts,
      DEFAULT_LEARNING_SETTINGS,
    );
    expect(hardNoInd).toEqual([hardQ.id]);

    const overdue = evaluateSmartCollection(
      { conditions: ["overdue"], match: "all" },
      questions,
      learning,
      attempts,
      DEFAULT_LEARNING_SETTINGS,
    );
    expect(overdue).toContain(easyQ.id);
    expect(overdue).toContain(hardQ.id);
  });

  it("computes collection progress and supports JSON export/import round-trip", () => {
    const nowMs = Date.parse("2026-11-10T10:00:00.000Z");
    const learning = deriveLearningState(curriculum, [], [], DEFAULT_LEARNING_SETTINGS, nowMs);
    const progress = computeCollectionProgress([easyQ.id, medQ.id], learning);
    expect(progress.total).toBe(2);
    expect(progress.unseen).toBe(2);
    expect(progress.completionPercent).toBe(0);

    const col: ProblemCollection = {
      id: "col-1",
      name: "Core Drills",
      description: "Focused warmups",
      kind: "manual",
      questionIds: [easyQ.id, medQ.id],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    };
    const json = exportCollectionJson(col);
    const imported = importCollectionJson(json);
    expect(imported).not.toBeNull();
    expect(imported?.name).toBe("Core Drills");
    expect(imported?.questionIds).toEqual([easyQ.id, medQ.id]);
    expect(createEmptyCollectionsState().collections).toEqual([]);
  });
});
