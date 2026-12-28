import { describe, expect, it } from "vitest";
import { deriveTodayWorkspace } from "@/lib/shell/today-workspace";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState, QuestionLearningState } from "@/lib/learning/spaced-repetition";
import type { DaySummary } from "@/lib/planner/plan-engine";
import type { TodayPracticeQueue } from "@/lib/shell/today-queue";
import type { SolveSession } from "@/lib/learning/solve-session";

function makeQuestion(id: string, practiceNumber: number, title: string): PracticeQuestion {
  return {
    id,
    leetcodeId: 100 + practiceNumber,
    practiceNumber,
    title,
    url: `https://leetcode.com/problems/${id}/`,
    difficulty: "Medium",
    topicId: "topic-1",
    topicNumber: 1,
    topicTitle: "Arrays",
    subtopicId: "topic-1-sub-1",
    subtopicTitle: "Two pointers",
    priorReview: false,
  } as PracticeQuestion;
}

function makeQueue(questions: PracticeQuestion[]): TodayPracticeQueue {
  const items = questions.map((question, idx) => ({
    position: idx + 1,
    topicId: question.topicId,
    stepId: "step-1",
    stepNumber: 1,
    subtopicId: question.subtopicId,
    question,
  }));
  return {
    next: items[0] ?? null,
    items,
    remainingCount: items.length,
    coveredCount: 0,
    totalCount: items.length,
  };
}

function makeLearningState(
  todayKey: string,
  entries: Array<{ questionId: string; isDue: boolean; isOverdue: boolean; overdueDays: number }>,
): DerivedLearningState {
  const byQuestion = new Map<string, QuestionLearningState>();
  for (const e of entries) {
    byQuestion.set(e.questionId, {
      questionId: e.questionId,
      masteryState: e.isOverdue ? "weakened" : "learning",
      computedMasteryState: e.isOverdue ? "weakened" : "learning",
      everMastered: false,
      hasBaseline: true,
      independentReviewStreak: 0,
      recoveryStreak: 0,
      intervalDays: 1,
      dueDate: todayKey,
      originalDueDate: todayKey,
      overdueDays: e.overdueDays,
      isDue: e.isDue,
      isOverdue: e.isOverdue,
      heldForDuration: false,
      lastQualifyingDay: null,
      lastResultTier: null,
      effectiveAttemptCount: 1,
      qualifyingAttemptCount: 1,
      weakEventCount: 0,
      latestAttempt: null,
      manualDueOverride: null,
      manualMasteryOverride: null,
      explanation: "",
    });
  }
  return {
    todayKey,
    byQuestion,
    byTopic: new Map(),
    bySubtopic: new Map(),
    overall: {
      totalCount: entries.length,
      unseenCount: 0,
      learningCount: entries.length,
      practicingCount: 0,
      weakenedCount: 0,
      dueCount: entries.filter((e) => e.isDue).length,
      overdueCount: entries.filter((e) => e.isOverdue).length,
      masteredCount: 0,
    },
  };
}

function makeDaySummary(overrides: Partial<DaySummary> = {}): DaySummary {
  return {
    dayKey: "2026-12-29",
    phase: 1,
    capacityMinutes: 90,
    scheduledRevisionMinutes: 30,
    scheduledSolveMinutes: 45,
    scheduledReflectionMinutes: 15,
    scheduledMockMinutes: 0,
    scheduledTotalMinutes: 90,
    completedSessionMinutes: 20,
    overflowMinutes: 0,
    overloaded: false,
    isDayComplete: false,
    extraWorkOptedIn: false,
    isPaused: false,
    mockSlots: [],
    effectiveReviewMinutes: 30,
    effectiveNewSolvingMinutes: 45,
    effectiveReflectionMinutes: 15,
    override: null,
    tasks: [],
    ...overrides,
  } as DaySummary;
}

describe("deriveTodayWorkspace", () => {
  const q1 = makeQuestion("lc-1", 1, "Two Sum");
  const q2 = makeQuestion("lc-2", 2, "Best Time to Buy and Sell Stock");
  const q3 = makeQuestion("lc-3", 3, "Contains Duplicate");
  const questionById = new Map<string, PracticeQuestion>([
    [q1.id, q1],
    [q2.id, q2],
    [q3.id, q3],
  ]);

  it("prioritizes overdue reviews first and marks day status as overdue", () => {
    const result = deriveTodayWorkspace({
      todayKey: "2026-12-29",
      queue: makeQueue([q3]),
      questionById,
      learningState: makeLearningState("2026-12-29", [
        { questionId: q2.id, isDue: true, isOverdue: false, overdueDays: 0 },
        { questionId: q1.id, isDue: true, isOverdue: true, overdueDays: 3 },
      ]),
      daySummary: makeDaySummary({ overloaded: true, overflowMinutes: 25 }),
      hasStartDate: true,
      activeSession: null,
      attempts: [],
    });

    expect(result.dayStatus).toBe("overdue");
    expect(result.dueReviews.map((r) => r.question.id)).toEqual([q1.id, q2.id]);
    expect(result.dueReviews[0]?.overdueDays).toBe(3);
    expect(result.timeSummary.remainingMinutes).toBe(70);
    expect(result.timeSummary.reviewMinutes).toBe(30);
    expect(result.timeSummary.practiceMinutes).toBe(45);
    expect(result.timeSummary.reflectionMinutes).toBe(15);
    expect(result.timeSummary.isOverloaded).toBe(true);
    expect(result.timeSummary.overflowMinutes).toBe(25);
  });

  it("identifies a resumed day when an active session exists", () => {
    const activeSession = {
      id: "sess-1",
      started: Date.parse("2026-12-29T09:00:00Z"),
      queue: [q1.id, q2.id],
      activity: { kind: "question", question: q1.id },
      intervals: [],
      drafts: {},
      skips: [],
      attempts: [],
      settings: { minutes: 60, source: "Mixed", custom: [] },
      reminderAt: 0,
    } as unknown as SolveSession;

    const result = deriveTodayWorkspace({
      todayKey: "2026-12-29",
      queue: makeQueue([q1, q2]),
      questionById,
      learningState: makeLearningState("2026-12-29", []),
      daySummary: makeDaySummary(),
      hasStartDate: true,
      activeSession,
      attempts: [],
    });

    expect(result.dayStatus).toBe("resumed");
    expect(result.hasActiveSession).toBe(true);
  });

  it("identifies a caught-up day when planner marks day complete", () => {
    const result = deriveTodayWorkspace({
      todayKey: "2026-12-29",
      queue: makeQueue([q1]),
      questionById,
      learningState: makeLearningState("2026-12-29", []),
      daySummary: makeDaySummary({
        completedSessionMinutes: 90,
        isDayComplete: true,
        extraWorkOptedIn: false,
      }),
      hasStartDate: true,
      activeSession: null,
      attempts: [],
    });

    expect(result.dayStatus).toBe("caught-up");
    expect(result.timeSummary.remainingMinutes).toBe(0);
  });

  it("supports a learner without a start date using fallback estimates", () => {
    const result = deriveTodayWorkspace({
      todayKey: "2026-12-29",
      queue: makeQueue([q1, q2]),
      questionById,
      learningState: makeLearningState("2026-12-29", [
        { questionId: q1.id, isDue: true, isOverdue: false, overdueDays: 0 },
      ]),
      daySummary: null,
      hasStartDate: false,
      activeSession: null,
      attempts: [],
    });

    expect(result.dayStatus).toBe("no-start-date");
    expect(result.timeSummary.hasStartDate).toBe(false);
    expect(result.timeSummary.reviewMinutes).toBe(15);
    expect(result.timeSummary.practiceMinutes).toBeGreaterThan(0);
    expect(result.timeSummary.remainingMinutes).toBeGreaterThan(0);
  });

  it("builds chronological study journal for today while excluding deleted and unknown/blind questions", () => {
    const attempts: AttemptRecord[] = [
      {
        id: "att-1",
        questionId: q1.id,
        leetcodeId: q1.leetcodeId,
        outcome: "confident_and_optimal",
        recordedAt: "2026-12-29T08:15:00.000Z",
        durationMs: 12 * 60_000,
        note: "Hash map O(n) pass.\nRemember edge cases.",
      },
      {
        id: "att-2",
        questionId: q2.id,
        leetcodeId: q2.leetcodeId,
        outcome: "solved_with_help",
        recordedAt: "2026-12-29T10:30:00.000Z",
        durationMs: 18 * 60_000,
      },
      {
        id: "att-blind",
        questionId: "blind-secret-999",
        leetcodeId: 9999,
        outcome: "confident_and_optimal",
        recordedAt: "2026-12-29T11:00:00.000Z",
      },
      {
        id: "att-deleted",
        questionId: q3.id,
        leetcodeId: q3.leetcodeId,
        outcome: "could_not_solve",
        recordedAt: "2026-12-29T11:15:00.000Z",
        deletedAt: "2026-12-29T11:20:00.000Z",
      },
      {
        id: "att-yesterday",
        questionId: q3.id,
        leetcodeId: q3.leetcodeId,
        outcome: "confident_and_optimal",
        recordedAt: "2026-12-28T10:00:00.000Z",
      },
    ];

    const result = deriveTodayWorkspace({
      todayKey: "2026-12-29",
      queue: makeQueue([q3]),
      questionById,
      learningState: makeLearningState("2026-12-29", []),
      daySummary: makeDaySummary(),
      hasStartDate: true,
      activeSession: null,
      attempts,
    });

    expect(result.journalEntries).toHaveLength(2);
    expect(result.journalEntries[0]?.id).toBe("att-2");
    expect(result.journalEntries[1]?.id).toBe("att-1");
    expect(result.journalEntries[1]?.noteSnippet).toBe("Hash map O(n) pass.");
    expect(result.journalEntries[1]?.durationMinutes).toBe(12);
    expect(result.reflection.pendingCount).toBe(1);
  });
});
