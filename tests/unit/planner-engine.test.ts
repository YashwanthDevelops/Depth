import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { addStudyDays, diffStudyDays } from "@/lib/learning/study-day";
import {
  DEFAULT_CYCLE_BUDGET,
  DEFAULT_WEEKDAY_MINUTES,
  createEmptyPlannerState,
  type PreparationCycle,
} from "@/lib/planner/types";
import {
  bulkMoveTasks,
  computeDaySummary,
  computeMilestones,
  estimateTaskMinutes,
  extendCycle,
  generate90DayPlan,
  getEffectiveDayCapacity,
  getWeeklyBufferSummary,
  moveDayTasks,
  moveTask,
  moveUnfinishedWorkForward,
  pauseCycle,
  previewPlanImpact,
  recordUndoSnapshot,
  restoreGeneratedPlan,
  resumeCycle,
  setDayOverride,
  startCycle,
  toggleTaskPin,
  undoLastPlannerAction,
  completeCycle,
  startAnotherPass,
} from "@/lib/planner/plan-engine";
import { DEFAULT_LEARNING_SETTINGS, deriveLearningState } from "@/lib/learning/spaced-repetition";

const curriculum = loadPracticeCurriculum();
const studyPath = buildStudyPath(curriculum);

describe("planner engine", () => {
  it("estimates Easy/Medium/Hard at 20/40/60 minutes with reflection 5/10/15 counted once", () => {
    expect(estimateTaskMinutes("Easy")).toEqual({
      solveMinutes: 15,
      reflectionMinutes: 5,
      totalMinutes: 20,
    });
    expect(estimateTaskMinutes("Medium")).toEqual({
      solveMinutes: 30,
      reflectionMinutes: 10,
      totalMinutes: 40,
    });
    expect(estimateTaskMinutes("Hard")).toEqual({
      solveMinutes: 45,
      reflectionMinutes: 15,
      totalMinutes: 60,
    });
  });

  it("generates a provisional 90-day plan in practice order including delayed return item 101", () => {
    const startDate = "2026-01-05";
    const plan = generate90DayPlan({
      cycleId: "cycle-1",
      type: "full",
      startDate,
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      dayOverrides: {},
      studyPath,
    });

    expect(plan.tasks.length).toBe(curriculum.questionCount);
    expect(plan.tasks[0]?.practiceNumber).toBe(1);
    const delayedReturn = plan.tasks.find((t) => t.practiceNumber === 101);
    expect(delayedReturn).toBeDefined();
    expect(delayedReturn?.isDelayedReturn).toBe(true);

    // Three 30-day phases: 1 (days 1-30), 2 (days 31-60), 3 (days 61-90)
    for (const task of plan.tasks) {
      const offset = diffStudyDays(startDate, task.scheduledDate);
      expect(offset).toBeGreaterThanOrEqual(0);
      if (offset < 30) expect(task.phase).toBe(1);
      else if (offset < 60) expect(task.phase).toBe(2);
      else expect(task.phase).toBe(3);
    }

    // Practice order is non-decreasing across generated dates
    for (let i = 1; i < plan.tasks.length; i += 1) {
      expect(plan.tasks[i]!.practiceNumber).toBeGreaterThan(plan.tasks[i - 1]!.practiceNumber);
      expect(diffStudyDays(plan.tasks[i - 1]!.scheduledDate, plan.tasks[i]!.scheduledDate)).toBeGreaterThanOrEqual(0);
    }
  });

  it("respects weekday availability, holidays, rest days, extra time, and 10% weekly buffer", () => {
    const startDate = "2026-01-05"; // Monday
    const holiday = "2026-01-06";
    const extraDay = "2026-01-10"; // Saturday
    const weekdayMinutes = [0, 240, 240, 240, 240, 240, 120]; // Sun 0, Sat 120

    const cycle = startCycle({
      id: "cycle-buf",
      type: "full",
      startDate,
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes,
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const withOverrides = setDayOverride(
      setDayOverride(cycle, { dayKey: holiday, kind: "holiday", minutes: 0, reason: "Holiday" }),
      { dayKey: extraDay, kind: "extra_time", minutes: 300, reason: "Weekend push" },
    );

    expect(getEffectiveDayCapacity(withOverrides, "2026-01-11")).toBe(0); // Sunday
    expect(getEffectiveDayCapacity(withOverrides, holiday)).toBe(0);
    expect(getEffectiveDayCapacity(withOverrides, extraDay)).toBe(300);

    const week = getWeeklyBufferSummary(withOverrides, "2026-01-05");
    // Mon 240 + Tue 0 (holiday) + Wed 240 + Thu 240 + Fri 240 + Sat 300 + Sun 0 = 1260
    expect(week.grossMinutes).toBe(1260);
    expect(week.bufferMinutes).toBe(126); // 10%
    expect(week.netSchedulableMinutes).toBe(1134);
  });

  it("shows fit and overflow before commitment when capacity is reduced", () => {
    const impact = previewPlanImpact({
      type: "full",
      startDate: "2026-01-05",
      cycleDays: 10,
      budget: { ...DEFAULT_CYCLE_BUDGET, dailyBudgetMinutes: 60, newSolvingMinutes: 40, reflectionMinutes: 20, revisionMinutes: 0 },
      weekdayMinutes: [60, 60, 60, 60, 60, 60, 60],
      dayOverrides: {},
      studyPath,
    });

    expect(impact.fitsInCycle).toBe(false);
    expect(impact.overflowMinutes).toBeGreaterThan(0);
    expect(impact.unscheduledCount).toBeGreaterThan(0);
  });

  it("supports move, bulk move, entire-day move, pinning distinct from originalDueDate, undo, and restore generated plan", () => {
    let cycle = startCycle({
      id: "cycle-moves",
      type: "full",
      startDate: "2026-01-05",
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const firstTask = cycle.tasks[0]!;
    const secondTask = cycle.tasks[1]!;
    const originalGenDate = firstTask.generatedDate;
    const targetDate = addStudyDays(originalGenDate, 3);

    // Give first task an originalDueDate to verify it stays distinct from pinnedDate
    cycle = {
      ...cycle,
      tasks: cycle.tasks.map((t) =>
        t.id === firstTask.id ? { ...t, originalDueDate: "2026-01-07" } : t,
      ),
    };

    const moved = moveTask(cycle, firstTask.id, targetDate, { pin: true });
    const updatedFirst = moved.tasks.find((t) => t.id === firstTask.id)!;
    expect(updatedFirst.scheduledDate).toBe(targetDate);
    expect(updatedFirst.pinned).toBe(true);
    expect(updatedFirst.pinnedDate).toBe(targetDate);
    expect(updatedFirst.originalDueDate).toBe("2026-01-07");

    const toggled = toggleTaskPin(moved, firstTask.id, false);
    expect(toggled.tasks.find((t) => t.id === firstTask.id)?.pinned).toBe(false);
    expect(toggled.tasks.find((t) => t.id === firstTask.id)?.originalDueDate).toBe("2026-01-07");

    const bulk = bulkMoveTasks(toggled, [firstTask.id, secondTask.id], addStudyDays(originalGenDate, 4));
    expect(bulk.tasks.find((t) => t.id === firstTask.id)?.scheduledDate).toBe(addStudyDays(originalGenDate, 4));
    expect(bulk.tasks.find((t) => t.id === secondTask.id)?.scheduledDate).toBe(addStudyDays(originalGenDate, 4));

    const movedDay = moveDayTasks(bulk, addStudyDays(originalGenDate, 4), addStudyDays(originalGenDate, 5));
    expect(movedDay.tasks.find((t) => t.id === firstTask.id)?.scheduledDate).toBe(addStudyDays(originalGenDate, 5));

    // Undo restores previous cycle snapshot
    let plannerState = createEmptyPlannerState("2026-01-05");
    plannerState = { ...plannerState, activeCycle: moved };
    plannerState = recordUndoSnapshot(plannerState, "Move day", "2026-01-05T09:00:00.000Z");
    plannerState = { ...plannerState, activeCycle: movedDay };
    const undone = undoLastPlannerAction(plannerState);
    expect(undone.activeCycle?.tasks.find((t) => t.id === firstTask.id)?.scheduledDate).toBe(targetDate);

    // Restore generated plan resets uncompleted tasks and clears pins
    const restored = restoreGeneratedPlan(movedDay);
    const restoredFirst = restored.tasks.find((t) => t.id === firstTask.id)!;
    expect(restoredFirst.scheduledDate).toBe(originalGenDate);
    expect(restoredFirst.pinned).toBe(false);
    expect(restoredFirst.pinnedDate).toBeNull();
  });

  it("carries unfinished work forward without accumulated time debt and flags overload", () => {
    const startDate = "2026-01-05";
    const cycle = startCycle({
      id: "cycle-carry",
      type: "full",
      startDate,
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const totalMinutesBefore = cycle.tasks.reduce((sum, t) => sum + t.estimateMinutes, 0);
    const forwardDay = addStudyDays(startDate, 2);
    const carried = moveUnfinishedWorkForward(cycle, forwardDay);

    // Total task estimates must NEVER grow (no accumulated time debt)
    const totalMinutesAfter = carried.tasks.reduce((sum, t) => sum + t.estimateMinutes, 0);
    expect(totalMinutesAfter).toBe(totalMinutesBefore);

    // No unpinned pending task remains before forwardDay
    const stale = carried.tasks.filter(
      (t) => t.status === "pending" && !t.pinned && diffStudyDays(t.scheduledDate, forwardDay) > 0,
    );
    expect(stale.length).toBe(0);
  });

  it("supports pausing and resuming with extend_deadline and keep_deadline policies", () => {
    const startDate = "2026-01-05";
    const base = startCycle({
      id: "cycle-pause",
      type: "full",
      startDate,
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const pausedExtend = pauseCycle(base, "2026-01-10", "extend_deadline", "Trip", "pause-1");
    expect(pausedExtend.status).toBe("paused");
    const resumedExtend = resumeCycle(pausedExtend, "2026-01-14"); // 4 days pause
    expect(resumedExtend.status).toBe("active");
    expect(diffStudyDays(base.targetEndDate, resumedExtend.targetEndDate)).toBe(4);

    const pausedKeep = pauseCycle(base, "2026-01-10", "keep_deadline", "Busy week", "pause-2");
    const resumedKeep = resumeCycle(pausedKeep, "2026-01-14");
    expect(resumedKeep.status).toBe("active");
    expect(resumedKeep.targetEndDate).toBe(base.targetEndDate);

    // Same-day pause + resume removes the zero-length pause so capacity is restored immediately
    const sameDayPaused = pauseCycle(base, "2026-01-10", "extend_deadline", "Quick break", "pause-3");
    expect(getEffectiveDayCapacity(sameDayPaused, "2026-01-10")).toBe(0);
    const sameDayResumed = resumeCycle(sameDayPaused, "2026-01-10");
    expect(sameDayResumed.status).toBe("active");
    expect(getEffectiveDayCapacity(sameDayResumed, "2026-01-10")).toBe(240);
  });

  it("computes day summary with completed session minutes and reflection counted once", () => {
    const startDate = "2026-01-05";
    const cycle = startCycle({
      id: "cycle-day",
      type: "full",
      startDate,
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const sessionStart = Date.parse("2026-01-05T05:00:00.000Z"); // 10:30 IST
    const sessionEnd = Date.parse("2026-01-05T06:00:00.000Z"); // 11:30 IST (60m)
    const summary = computeDaySummary({
      cycle,
      dayKey: startDate,
      sessions: [
        {
          id: "s1",
          started: sessionStart,
          ended: sessionEnd,
          intervals: [{ start: sessionStart, end: sessionEnd, kind: "solve" }],
        },
      ],
      nowMs: sessionEnd,
      studyDayConfig: { timezone: "Asia/Kolkata", boundaryHour: 4, boundaryMinute: 0 },
    });

    expect(summary.completedSessionMinutes).toBe(60);
    // scheduledTotalMinutes equals solve + revision + reflection (no double counting)
    expect(summary.scheduledTotalMinutes).toBe(
      summary.scheduledSolveMinutes + summary.scheduledRevisionMinutes + summary.scheduledReflectionMinutes,
    );
  });

  it("computes milestones for all 6 regions and 25 topics with separate mastery", () => {
    const cycle: PreparationCycle = startCycle({
      id: "cycle-ms",
      type: "full",
      startDate: "2026-01-05",
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const learningState = deriveLearningState(
      curriculum,
      [],
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse("2026-01-05T08:00:00.000Z"),
    );

    const milestones = computeMilestones(cycle, curriculum, learningState);
    expect(milestones.regions.length).toBe(6);
    expect(milestones.topics.length).toBe(25);
    expect(milestones.regions[0]?.masteredCount).toBe(0);
    expect(milestones.regions[0]?.coveredCount).toBe(0);
  });

  it("supports extension, another pass, and cycle completion preserving history", () => {
    const first = startCycle({
      id: "cycle-1",
      type: "full",
      startDate: "2026-01-05",
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    const extended = extendCycle(first, 14);
    expect(diffStudyDays(first.targetEndDate, extended.targetEndDate)).toBe(14);
    expect(extended.originalEndDate).toBe(first.originalEndDate);

    const completed = completeCycle(extended, "2026-04-20T08:00:00.000Z", "another_pass");
    expect(completed.status).toBe("completed");
    expect(completed.cycleEndChoice).toBe("another_pass");

    const secondPass = startAnotherPass({
      previousCycle: completed,
      id: "cycle-2",
      type: "second_pass",
      startDate: "2026-04-21",
      cycleDays: 90,
      nowIso: "2026-04-21T08:00:00.000Z",
      studyPath,
    });
    expect(secondPass.id).toBe("cycle-2");
    expect(secondPass.type).toBe("second_pass");
    expect(secondPass.status).toBe("active");
    expect(secondPass.tasks.length).toBe(curriculum.questionCount);
  });
});
