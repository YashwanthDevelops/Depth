import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { SessionDurationLike } from "@/lib/planner/plan-engine";
import {
  MIN_PACE_SAMPLE_COUNT,
  applyRecoveryOption,
  computeForecast,
  computeRecoveryOptions,
  estimateSolvingPace,
} from "@/lib/planner/forecast";
import {
  DEFAULT_CYCLE_BUDGET,
  DEFAULT_MOCK_DURATION_MINUTES,
  DEFAULT_WEEKDAY_MINUTES,
  type MockSlot,
  type PlannedTask,
  type PreparationCycle,
} from "@/lib/planner/types";
import { addStudyDays } from "@/lib/learning/study-day";

const curriculum = loadPracticeCurriculum();
const easyQuestions = curriculum.orderedQuestions.filter((q) => q.difficulty === "Easy");
const mediumQuestions = curriculum.orderedQuestions.filter((q) => q.difficulty === "Medium");
const hardQuestions = curriculum.orderedQuestions.filter((q) => q.difficulty === "Hard");

function makeAttempt(
  id: string,
  questionId: string,
  leetcodeId: number,
  overrides?: Partial<AttemptRecord>,
): AttemptRecord {
  return {
    id,
    questionId,
    leetcodeId,
    outcome: "independent_with_difficulty",
    recordedAt: "2026-01-10T10:00:00.000Z",
    ...overrides,
  };
}

function makeSession(
  id: string,
  intervals: readonly {
    question: string;
    kind: string;
    start: number;
    end?: number;
    credit?: number;
  }[],
): SessionDurationLike & {
  intervals: readonly {
    question: string;
    kind: string;
    start: number;
    end?: number;
    credit?: number;
  }[];
} {
  return {
    id,
    started: 0,
    ended: 100 * 60_000,
    intervals,
  };
}

describe("forecast pace estimator", () => {
  it("falls back to baseline 15/30/45 solve + 5/10/15 reflection when history is insufficient", () => {
    const q = mediumQuestions[0]!;
    const attempts: AttemptRecord[] = [
      makeAttempt("a1", q.id, q.leetcodeId, { durationMs: 50 * 60_000 }),
      makeAttempt("a2", q.id, q.leetcodeId, { durationMs: 55 * 60_000 }),
    ];

    const pace = estimateSolvingPace({
      attempts,
      sessions: [],
      curriculum,
    });

    expect(pace.minSampleCount).toBe(MIN_PACE_SAMPLE_COUNT);
    expect(pace.estimatorName).toBe("median");
    expect(pace.hasAnyPersonalPace).toBe(false);

    expect(pace.byDifficulty.Easy.usedPersonalPace).toBe(false);
    expect(pace.byDifficulty.Easy.source).toBe("baseline_fallback");
    expect(pace.byDifficulty.Easy.estimatedSolveMinutes).toBe(15);
    expect(pace.byDifficulty.Easy.reflectionMinutes).toBe(5);
    expect(pace.byDifficulty.Easy.estimatedTotalMinutes).toBe(20);
    expect(pace.byDifficulty.Easy.sampleCount).toBe(0);

    expect(pace.byDifficulty.Medium.usedPersonalPace).toBe(false);
    expect(pace.byDifficulty.Medium.sampleCount).toBe(2);
    expect(pace.byDifficulty.Medium.estimatedSolveMinutes).toBe(30);
    expect(pace.byDifficulty.Medium.reflectionMinutes).toBe(10);
    expect(pace.byDifficulty.Medium.estimatedTotalMinutes).toBe(40);
    expect(pace.byDifficulty.Medium.explanation).toMatch(/2\/3/);
    expect(pace.byDifficulty.Medium.explanation).toMatch(/baseline/i);

    expect(pace.byDifficulty.Hard.estimatedSolveMinutes).toBe(45);
    expect(pace.byDifficulty.Hard.reflectionMinutes).toBe(15);
    expect(pace.byDifficulty.Hard.estimatedTotalMinutes).toBe(60);
  });

  it("uses personal median solve time once valid samples reach threshold and counts reflection once", () => {
    const q = mediumQuestions[0]!;
    const attempts: AttemptRecord[] = [
      makeAttempt("a1", q.id, q.leetcodeId, { durationMs: 40 * 60_000 }),
      makeAttempt("a2", q.id, q.leetcodeId, { durationMs: 50 * 60_000 }),
      makeAttempt("a3", q.id, q.leetcodeId, { durationMs: 120 * 60_000 }), // outlier
    ];

    const pace = estimateSolvingPace({
      attempts,
      sessions: [],
      curriculum,
    });

    expect(pace.hasAnyPersonalPace).toBe(true);
    expect(pace.byDifficulty.Medium.usedPersonalPace).toBe(true);
    expect(pace.byDifficulty.Medium.source).toBe("personal_median");
    expect(pace.byDifficulty.Medium.sampleCount).toBe(3);
    // Median of [40, 50, 120] is 50 (not mean 70)
    expect(pace.byDifficulty.Medium.estimatedSolveMinutes).toBe(50);
    // Reflection counted once (10m for Medium)
    expect(pace.byDifficulty.Medium.reflectionMinutes).toBe(10);
    expect(pace.byDifficulty.Medium.estimatedTotalMinutes).toBe(60);
    expect(pace.byDifficulty.Medium.explanation).toMatch(/median/i);
  });

  it("excludes breaks, reflection intervals, missing durations, zero durations, and deleted attempts", () => {
    const q = easyQuestions[0]!;
    const qHard = hardQuestions[0]!;
    const sessions = [
      makeSession("s1", [
        { question: q.id, kind: "New work", start: 0, end: 20 * 60_000 },
        { question: q.id, kind: "break", start: 20 * 60_000, end: 35 * 60_000 },
        { question: q.id, kind: "New work", start: 35 * 60_000, end: 40 * 60_000 },
        { question: q.id, kind: "Reflection", start: 40 * 60_000, end: 50 * 60_000 },
      ]),
    ];

    const attempts: AttemptRecord[] = [
      // Session intervals yield 20 + 5 = 25m (excludes 15m break and 10m reflection)
      makeAttempt("a1", q.id, q.leetcodeId, { sessionId: "s1", durationMs: 50 * 60_000 }),
      makeAttempt("a2", q.id, q.leetcodeId, { durationMs: 25 * 60_000 }),
      makeAttempt("a3", q.id, q.leetcodeId, { durationMs: 25 * 60_000 }),
      // Missing / invalid durations — must be excluded
      makeAttempt("a4", q.id, q.leetcodeId, { durationMs: undefined }),
      makeAttempt("a5", q.id, q.leetcodeId, { durationMs: 0 }),
      makeAttempt("a6", q.id, q.leetcodeId, { durationMs: -60_000 }),
      // Deleted attempt — must be excluded
      makeAttempt("a7", qHard.id, qHard.leetcodeId, {
        durationMs: 90 * 60_000,
        deletedAt: "2026-01-11T10:00:00.000Z",
      }),
    ];

    const pace = estimateSolvingPace({
      attempts,
      sessions,
      curriculum,
    });

    expect(pace.byDifficulty.Easy.sampleCount).toBe(3);
    expect(pace.byDifficulty.Easy.usedPersonalPace).toBe(true);
    expect(pace.byDifficulty.Easy.estimatedSolveMinutes).toBe(25);
    expect(pace.byDifficulty.Easy.estimatedTotalMinutes).toBe(30); // 25 + 5 reflection
    expect(pace.byDifficulty.Hard.sampleCount).toBe(0);
    expect(pace.excludedMissingDurationCount).toBe(3);
    expect(pace.excludedBreakIntervalsCount).toBe(1);
  });
});

function makeTask(overrides: Partial<PlannedTask> & Pick<PlannedTask, "id" | "practiceNumber" | "scheduledDate">): PlannedTask {
  return {
    cycleId: "cycle-fc",
    questionId: `lc-${overrides.practiceNumber}`,
    topicId: "topic-1",
    region: "Foundations",
    title: `Task ${overrides.practiceNumber}`,
    difficulty: "Medium",
    kind: "new",
    generatedDate: overrides.scheduledDate,
    originalDueDate: overrides.scheduledDate,
    pinned: false,
    pinnedDate: null,
    estimateMinutes: 40,
    solveMinutes: 30,
    reflectionMinutes: 10,
    status: "pending",
    phase: 1,
    isDelayedReturn: false,
    ...overrides,
  };
}

function makeCycle(overrides?: Partial<PreparationCycle>): PreparationCycle {
  const startDate = "2026-01-05";
  const endDate = addStudyDays(startDate, 9);
  return {
    id: "cycle-fc",
    type: "full",
    status: "active",
    startDate,
    targetEndDate: endDate,
    originalEndDate: endDate,
    legacyChoice: "archive_clean",
    createdAt: "2026-01-05T08:00:00.000Z",
    updatedAt: "2026-01-05T08:00:00.000Z",
    budget: { ...DEFAULT_CYCLE_BUDGET, weeklyBufferPercent: 0 },
    weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
    dayOverrides: {},
    pauses: [],
    tasks: [],
    mockDurationMinutes: DEFAULT_MOCK_DURATION_MINUTES,
    mockSlots: [],
    customMilestones: [],
    extraWorkOptInDays: [],
    ...overrides,
  };
}

describe("capacity-aware finish date forecast", () => {
  it("projects later finish when personal pace is slower than baseline", () => {
    const startDate = "2026-01-05";
    const cycle = makeCycle({
      startDate,
      targetEndDate: addStudyDays(startDate, 1), // 2 days: Jan 5 and Jan 6
      originalEndDate: addStudyDays(startDate, 1),
      weekdayMinutes: [120, 120, 120, 120, 120, 120, 120],
      budget: { ...DEFAULT_CYCLE_BUDGET, dailyBudgetMinutes: 120, newSolvingMinutes: 90, reflectionMinutes: 30, revisionMinutes: 0, weeklyBufferPercent: 0 },
      tasks: [
        makeTask({ id: "t1", practiceNumber: 1, scheduledDate: startDate, difficulty: "Medium" }),
        makeTask({ id: "t2", practiceNumber: 2, scheduledDate: startDate, difficulty: "Medium" }),
        makeTask({ id: "t3", practiceNumber: 3, scheduledDate: addStudyDays(startDate, 1), difficulty: "Medium" }),
        makeTask({ id: "t4", practiceNumber: 4, scheduledDate: addStudyDays(startDate, 1), difficulty: "Medium" }),
      ],
    });

    const baselinePace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const baseForecast = computeForecast({ cycle, todayKey: startDate, pace: baselinePace });
    expect(baseForecast.feasible).toBe(true);
    expect(baseForecast.status).toBe("on_track");
    expect(baseForecast.projectedFinishDate).toBe(addStudyDays(startDate, 1));
    expect(baseForecast.targetGapDays).toBe(0);
    expect(baseForecast.overflowMinutes).toBe(0);

    // Slower pace: Medium = 60m solve + 10m reflection = 70m per task (280m total > 240m in 2 days)
    const q = mediumQuestions[0]!;
    const slowerPace = estimateSolvingPace({
      attempts: [
        makeAttempt("s1", q.id, q.leetcodeId, { durationMs: 60 * 60_000 }),
        makeAttempt("s2", q.id, q.leetcodeId, { durationMs: 60 * 60_000 }),
        makeAttempt("s3", q.id, q.leetcodeId, { durationMs: 60 * 60_000 }),
      ],
      sessions: [],
      curriculum,
    });
    const slowForecast = computeForecast({ cycle, todayKey: startDate, pace: slowerPace });
    expect(slowForecast.feasible).toBe(true);
    expect(slowForecast.status).toBe("late");
    expect(slowForecast.projectedFinishDate).toBe(addStudyDays(startDate, 3));
    expect(slowForecast.targetGapDays).toBe(2);
    expect(slowForecast.overflowMinutes).toBeGreaterThan(0);
  });

  it("accounts for mock reservations, weekly buffer, rest overrides, pauses and missed days", () => {
    const startDate = "2026-01-05"; // Mon
    const todayKey = "2026-01-07"; // Wed (2 missed days: Jan 5 and Jan 6)
    const mockSlot: MockSlot = {
      id: "ms-1",
      cycleId: "cycle-fc",
      pairId: "mock-pair-01",
      pairOrder: 1,
      label: "Mock 01",
      phase: 2,
      scheduledDate: todayKey,
      generatedDate: todayKey,
      originalDate: todayKey,
      durationMinutes: 60,
      pinned: false,
      pinnedDate: null,
      status: "scheduled",
    };
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-08",
      originalEndDate: "2026-01-08",
      weekdayMinutes: [120, 120, 120, 120, 120, 120, 120],
      budget: {
        ...DEFAULT_CYCLE_BUDGET,
        dailyBudgetMinutes: 120,
        newSolvingMinutes: 90,
        reflectionMinutes: 30,
        revisionMinutes: 0,
        weeklyBufferPercent: 10,
      },
      dayOverrides: {
        "2026-01-08": { dayKey: "2026-01-08", kind: "rest", minutes: 0, reason: "Rest" },
      },
      mockSlots: [mockSlot],
      tasks: [
        makeTask({ id: "m1", practiceNumber: 1, scheduledDate: "2026-01-05", difficulty: "Medium" }),
        makeTask({ id: "m2", practiceNumber: 2, scheduledDate: "2026-01-06", difficulty: "Medium" }),
        makeTask({ id: "m3", practiceNumber: 3, scheduledDate: "2026-01-07", difficulty: "Medium" }),
      ],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const fc = computeForecast({ cycle, todayKey, pace });

    expect(fc.missedTaskCount).toBe(2);
    expect(fc.missedDaysCount).toBe(2);
    expect(fc.feasible).toBe(true);
    // Wed: 120 - 60 mock = 60, 10% buffer => 54m (holds 1 Medium 40m).
    // Thu: rest (0m).
    // Fri: 120, 10% buffer => 108m (holds 2 Medium 80m).
    expect(fc.projectedFinishDate).toBe("2026-01-09");
    expect(fc.targetGapDays).toBe(1);
    expect(fc.overflowTaskCount).toBe(2);
    expect(fc.overflowMinutes).toBe(80);
  });

  it("explains infeasibility when no future capacity exists", () => {
    const startDate = "2026-01-05";
    const cycle = makeCycle({
      startDate,
      weekdayMinutes: [0, 0, 0, 0, 0, 0, 0],
      tasks: [makeTask({ id: "t1", practiceNumber: 1, scheduledDate: startDate })],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const fc = computeForecast({ cycle, todayKey: startDate, pace });

    expect(fc.feasible).toBe(false);
    expect(fc.status).toBe("infeasible");
    expect(fc.projectedFinishDate).toBeNull();
    expect(fc.targetGapDays).toBeNull();
    expect(fc.infeasibilityReason).toMatch(/no available study capacity/i);
  });

  it("preserves pinned task dates and original due dates in forecast placements", () => {
    const startDate = "2026-01-05";
    const pinnedDate = "2026-01-08";
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-10",
      originalEndDate: "2026-01-10",
      tasks: [
        makeTask({
          id: "pinned-1",
          practiceNumber: 1,
          scheduledDate: pinnedDate,
          originalDueDate: "2026-01-05",
          pinned: true,
          pinnedDate,
        }),
        makeTask({
          id: "free-1",
          practiceNumber: 2,
          scheduledDate: startDate,
          originalDueDate: startDate,
        }),
      ],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const fc = computeForecast({ cycle, todayKey: startDate, pace });

    const pinnedPlacement = fc.placements.find((p) => p.taskId === "pinned-1");
    expect(pinnedPlacement?.projectedDate).toBe(pinnedDate);
    expect(pinnedPlacement?.pinned).toBe(true);
    expect(fc.projectedFinishDate).toBe(pinnedDate);
  });
});

describe("recovery option preview and application", () => {
  it("previews rebalancing, extra time, and deadline extension without mutating the cycle", () => {
    const startDate = "2026-01-05";
    const todayKey = "2026-01-07"; // 2 missed days
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-08",
      originalEndDate: "2026-01-08",
      weekdayMinutes: [80, 80, 80, 80, 80, 80, 80],
      budget: {
        ...DEFAULT_CYCLE_BUDGET,
        dailyBudgetMinutes: 80,
        newSolvingMinutes: 60,
        reflectionMinutes: 20,
        revisionMinutes: 0,
        protectedNewSolvingMinutes: 90,
        weeklyBufferPercent: 0,
      },
      tasks: [
        makeTask({ id: "t1", practiceNumber: 1, scheduledDate: "2026-01-05", originalDueDate: "2026-01-05" }),
        makeTask({ id: "t2", practiceNumber: 2, scheduledDate: "2026-01-06", originalDueDate: "2026-01-06" }),
        makeTask({ id: "t3", practiceNumber: 3, scheduledDate: "2026-01-07", originalDueDate: "2026-01-07" }),
        makeTask({ id: "t4", practiceNumber: 4, scheduledDate: "2026-01-08", originalDueDate: "2026-01-08" }),
        makeTask({
          id: "t5",
          practiceNumber: 5,
          scheduledDate: "2026-01-08",
          originalDueDate: "2026-01-08",
          pinned: true,
          pinnedDate: "2026-01-08",
        }),
      ],
    });
    const beforeSnapshot = JSON.stringify(cycle);

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const options = computeRecoveryOptions({ cycle, todayKey, pace });

    expect(options.map((o) => o.id)).toEqual(["rebalance", "extra_time", "extend_deadline"]);
    // Cycle is completely unchanged by preview
    expect(JSON.stringify(cycle)).toBe(beforeSnapshot);

    const rebalance = options.find((o) => o.id === "rebalance")!;
    expect(rebalance.available).toBe(true);
    expect(rebalance.movedTaskCount).toBeGreaterThanOrEqual(2);

    const extraTime = options.find((o) => o.id === "extra_time")!;
    expect(extraTime.available).toBe(true);
    expect(extraTime.extraMinutesPerDay).toBeGreaterThan(0);
    expect(extraTime.targetGapDays).toBeLessThanOrEqual(0);
    expect(extraTime.projectedFinishDate).toBe("2026-01-08");

    const extend = options.find((o) => o.id === "extend_deadline")!;
    expect(extend.available).toBe(true);
    expect(extend.extensionDays).toBeGreaterThan(0);
    expect(extend.targetGapDays).toBe(0);
  });

  it("applies only the chosen option while preserving all task IDs, pins, and original due dates", () => {
    const startDate = "2026-01-05";
    const todayKey = "2026-01-07";
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-08",
      originalEndDate: "2026-01-08",
      weekdayMinutes: [80, 80, 80, 80, 80, 80, 80],
      budget: {
        ...DEFAULT_CYCLE_BUDGET,
        dailyBudgetMinutes: 80,
        newSolvingMinutes: 60,
        reflectionMinutes: 20,
        revisionMinutes: 0,
        protectedNewSolvingMinutes: 90,
        weeklyBufferPercent: 0,
      },
      tasks: [
        makeTask({ id: "t1", practiceNumber: 1, scheduledDate: "2026-01-05", originalDueDate: "2026-01-05" }),
        makeTask({ id: "t2", practiceNumber: 2, scheduledDate: "2026-01-06", originalDueDate: "2026-01-06" }),
        makeTask({ id: "t3", practiceNumber: 3, scheduledDate: "2026-01-07", originalDueDate: "2026-01-07" }),
        makeTask({
          id: "t4",
          practiceNumber: 4,
          scheduledDate: "2026-01-08",
          originalDueDate: "2026-01-08",
          pinned: true,
          pinnedDate: "2026-01-08",
        }),
      ],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const options = computeRecoveryOptions({ cycle, todayKey, pace });
    const extend = options.find((o) => o.id === "extend_deadline")!;

    const applied = applyRecoveryOption(cycle, extend, "2026-01-07T09:00:00.000Z");

    expect(applied.tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(applied.tasks.find((t) => t.id === "t1")?.originalDueDate).toBe("2026-01-05");
    expect(applied.tasks.find((t) => t.id === "t4")?.scheduledDate).toBe("2026-01-08");
    expect(applied.tasks.find((t) => t.id === "t4")?.pinned).toBe(true);
    expect(applied.originalEndDate).toBe("2026-01-08");
    expect(applied.targetEndDate).toBe(extend.targetEndDate);
    expect(applied.weekdayMinutes).toEqual(cycle.weekdayMinutes);

    const extraTime = options.find((o) => o.id === "extra_time")!;
    const appliedExtra = applyRecoveryOption(cycle, extraTime, "2026-01-07T09:00:00.000Z");
    expect(appliedExtra.tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(appliedExtra.targetEndDate).toBe("2026-01-08");
    expect(appliedExtra.weekdayMinutes[1]).toBe(80 + extraTime.extraMinutesPerDay);
    expect(appliedExtra.budget.dailyBudgetMinutes).toBe(80 + extraTime.extraMinutesPerDay);

    const rebalance = options.find((o) => o.id === "rebalance")!;
    const appliedRebalance = applyRecoveryOption(cycle, rebalance, "2026-01-07T09:00:00.000Z");
    expect(appliedRebalance.tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(appliedRebalance.tasks.find((t) => t.id === "t4")?.scheduledDate).toBe("2026-01-08");
    expect(appliedRebalance.tasks.find((t) => t.id === "t1")?.originalDueDate).toBe("2026-01-05");
  });

  it("deduplicates same-session same-question intervals and break counts in estimateSolvingPace", () => {
    const q = easyQuestions[0]!;
    const sessions = [
      makeSession("s-dup", [
        { question: q.id, kind: "New work", start: 0, end: 22 * 60_000 },
        { question: q.id, kind: "break", start: 22 * 60_000, end: 30 * 60_000 },
      ]),
    ];
    const attempts: AttemptRecord[] = [
      makeAttempt("a1", q.id, q.leetcodeId, { sessionId: "s-dup", durationMs: 30 * 60_000 }),
      makeAttempt("a2", q.id, q.leetcodeId, { sessionId: "s-dup", durationMs: 30 * 60_000 }),
    ];

    const pace = estimateSolvingPace({ attempts, sessions, curriculum });
    expect(pace.byDifficulty.Easy.sampleCount).toBe(1);
    expect(pace.excludedBreakIntervalsCount).toBe(1);
  });

  it("preserves protected 90m new solving on ordinary days when reviews compete and counts reflection tasks once", () => {
    const startDate = "2026-01-05";
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-12",
      originalEndDate: "2026-01-12",
      weekdayMinutes: [180, 180, 180, 180, 180, 180, 180],
      budget: {
        ...DEFAULT_CYCLE_BUDGET,
        dailyBudgetMinutes: 180,
        newSolvingMinutes: 120,
        revisionMinutes: 30,
        reflectionMinutes: 30,
        protectedNewSolvingMinutes: 90,
        weeklyBufferPercent: 0,
      },
      tasks: [
        makeTask({ id: "r1", practiceNumber: 1, scheduledDate: startDate, kind: "revision", difficulty: "Medium" }),
        makeTask({ id: "r2", practiceNumber: 2, scheduledDate: startDate, kind: "revision", difficulty: "Medium" }),
        makeTask({ id: "r3", practiceNumber: 3, scheduledDate: startDate, kind: "revision", difficulty: "Medium" }),
        makeTask({ id: "n1", practiceNumber: 10, scheduledDate: startDate, kind: "new", difficulty: "Medium" }),
        makeTask({ id: "n2", practiceNumber: 11, scheduledDate: startDate, kind: "new", difficulty: "Medium" }),
        makeTask({ id: "ref1", practiceNumber: 12, scheduledDate: startDate, kind: "reflection", difficulty: "Medium" }),
      ],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const fc = computeForecast({ cycle, todayKey: startDate, pace });

    // Both new tasks (40m + 40m = 80m <= 90m protected) stay on day 1 despite 3 competing reviews
    expect(fc.placements.find((p) => p.taskId === "n1")?.projectedDate).toBe(startDate);
    expect(fc.placements.find((p) => p.taskId === "n2")?.projectedDate).toBe(startDate);
    // Reflection-only task counts only reflection minutes (10m for Medium), not 40m
    expect(fc.placements.find((p) => p.taskId === "ref1")?.estimatedMinutes).toBe(10);
    expect(fc.placements.find((p) => p.taskId === "ref1")?.solveMinutes).toBe(0);
  });

  it("keeps extra_time preview aligned with custom dayOverrides on apply", () => {
    const startDate = "2026-01-05";
    const cycle = makeCycle({
      startDate,
      targetEndDate: "2026-01-06",
      originalEndDate: "2026-01-06",
      weekdayMinutes: [80, 80, 80, 80, 80, 80, 80],
      dayOverrides: {
        "2026-01-06": { dayKey: "2026-01-06", kind: "custom", minutes: 60, reason: "Short day" },
      },
      budget: {
        ...DEFAULT_CYCLE_BUDGET,
        dailyBudgetMinutes: 80,
        newSolvingMinutes: 60,
        reflectionMinutes: 20,
        revisionMinutes: 0,
        protectedNewSolvingMinutes: 90,
        weeklyBufferPercent: 0,
      },
      tasks: [
        makeTask({ id: "t1", practiceNumber: 1, scheduledDate: "2026-01-05" }),
        makeTask({ id: "t2", practiceNumber: 2, scheduledDate: "2026-01-05" }),
        makeTask({ id: "t3", practiceNumber: 3, scheduledDate: "2026-01-06" }),
        makeTask({ id: "t4", practiceNumber: 4, scheduledDate: "2026-01-06" }),
      ],
    });

    const pace = estimateSolvingPace({ attempts: [], sessions: [], curriculum });
    const options = computeRecoveryOptions({ cycle, todayKey: startDate, pace });
    const extraTime = options.find((o) => o.id === "extra_time")!;
    expect(extraTime.available).toBe(true);

    const applied = applyRecoveryOption(cycle, extraTime, "2026-01-05T09:00:00.000Z");
    expect(applied.dayOverrides["2026-01-06"]?.minutes).toBe(60 + extraTime.extraMinutesPerDay);
  });
});
