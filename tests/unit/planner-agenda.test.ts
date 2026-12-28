import { describe, expect, it } from "vitest";
import {
  computeDayWorkloadBar,
  computeWeekScaleMinutes,
  formatExactDuration,
  groupDayTasks,
} from "@/lib/planner/agenda";
import type { DaySummary } from "@/lib/planner/plan-engine";
import type { PlannedTask } from "@/lib/planner/types";

function makeTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: overrides.id ?? "task-1",
    cycleId: "cycle-1",
    questionId: "q-1",
    topicId: "arrays",
    region: "Foundations",
    practiceNumber: 1,
    title: "Sample exercise",
    difficulty: "Medium",
    kind: "new",
    scheduledDate: "2026-12-21",
    generatedDate: "2026-12-21",
    originalDueDate: null,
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

function makeSummary(overrides: Partial<DaySummary> = {}): DaySummary {
  const tasks = overrides.tasks ?? [];
  const scheduledTaskMinutes = tasks.reduce(
    (sum, task) => sum + task.solveMinutes + task.reflectionMinutes, 0,
  );
  const scheduledMockMinutes = overrides.scheduledMockMinutes ?? 0;
  const scheduledTotalMinutes =
    overrides.scheduledTotalMinutes ?? scheduledTaskMinutes + scheduledMockMinutes;
  const capacityMinutes = overrides.capacityMinutes ?? 240;
  const overflowMinutes = Math.max(0, scheduledTotalMinutes - capacityMinutes);

  return {
    dayKey: overrides.dayKey ?? "2026-12-21",
    phase: overrides.phase ?? 1,
    isPaused: overrides.isPaused ?? false,
    override: overrides.override ?? null,
    capacityMinutes,
    scheduledSolveMinutes: 0,
    scheduledRevisionMinutes: 0,
    scheduledReflectionMinutes: 0,
    effectiveReviewMinutes: 0,
    effectiveReflectionMinutes: 0,
    remainingMinutes: scheduledTotalMinutes,
    isDayComplete: false,
    extraWorkOptedIn: false,
    scheduledMockMinutes,
    scheduledTotalMinutes,
    effectiveNewSolvingMinutes: 150,
    completedSessionMinutes: 0,
    overloaded: overrides.overloaded ?? overflowMinutes > 0,
    overflowMinutes: overrides.overflowMinutes ?? overflowMinutes,
    tasks,
    mockSlots: overrides.mockSlots ?? [],
  };
}

describe("planner agenda helpers", () => {
  it("formats exact durations without rounding away custom minutes", () => {
    expect(formatExactDuration(0)).toBe("0m");
    expect(formatExactDuration(15)).toBe("15m");
    expect(formatExactDuration(37)).toBe("37m");
    expect(formatExactDuration(60)).toBe("1h");
    expect(formatExactDuration(75)).toBe("1h 15m");
    expect(formatExactDuration(240)).toBe("4h");
    expect(formatExactDuration(275)).toBe("4h 35m");
  });

  it("splits standard tasks into review, practice, and reflection segments with exact totals", () => {
    const tasks = [
      makeTask({
        id: "rev-1",
        kind: "revision",
        estimateMinutes: 40,
        solveMinutes: 30,
        reflectionMinutes: 10,
      }),
      makeTask({
        id: "new-1",
        kind: "new",
        estimateMinutes: 60,
        solveMinutes: 45,
        reflectionMinutes: 15,
      }),
      makeTask({
        id: "ref-1",
        kind: "reflection",
        estimateMinutes: 20,
        solveMinutes: 0,
        reflectionMinutes: 20,
      }),
    ];
    const summary = makeSummary({ capacityMinutes: 240, tasks });
    const scale = computeWeekScaleMinutes([summary]);
    const bar = computeDayWorkloadBar(summary, scale);

    expect(bar.reviewMinutes).toBe(30);
    expect(bar.practiceMinutes).toBe(45);
    expect(bar.reflectionMinutes).toBe(45);
    expect(bar.totalMinutes).toBe(120);
    expect(bar.isRest).toBe(false);
    expect(bar.overloaded).toBe(false);
    expect(bar.budgetMarkerPercent).toBe(100);
    expect(bar.segments.map((s) => s.kind)).toEqual(["review", "practice", "reflection"]);
  });

  it("preserves custom estimates and places the budget marker inside overloaded bars", () => {
    const tasks = [
      makeTask({
        id: "custom-1",
        kind: "new",
        estimateMinutes: 135,
        solveMinutes: 30,
        reflectionMinutes: 10,
      }),
      makeTask({
        id: "custom-2",
        kind: "revision",
        estimateMinutes: 145,
        solveMinutes: 30,
        reflectionMinutes: 10,
      }),
    ];
    const summary = makeSummary({ capacityMinutes: 240, tasks });
    const scale = computeWeekScaleMinutes([summary]);
    const bar = computeDayWorkloadBar(summary, scale);

    expect(scale).toBe(280);
    expect(bar.totalMinutes).toBe(280);
    expect(bar.practiceMinutes).toBe(135);
    expect(bar.reviewMinutes).toBe(145);
    expect(bar.overloaded).toBe(true);
    expect(bar.overflowMinutes).toBe(40);
    expect(bar.budgetMarkerPercent).toBeCloseTo((240 / 280) * 100, 3);
  });

  it("identifies planned rest days cleanly", () => {
    const restSummary = makeSummary({
      capacityMinutes: 0,
      override: { dayKey: "2026-12-24", kind: "rest", minutes: 0 },
      tasks: [],
    });
    const bar = computeDayWorkloadBar(restSummary, 240);
    expect(bar.isRest).toBe(true);
    expect(bar.totalMinutes).toBe(0);
    expect(bar.segments).toEqual([]);
    expect(bar.budgetMarkerPercent).toBeNull();
  });

  it("groups selected-day tasks into Review, Practice, and Reflection with exact sums", () => {
    const tasks = [
      makeTask({ id: "p-1", kind: "new", estimateMinutes: 45 }),
      makeTask({ id: "r-1", kind: "revision", estimateMinutes: 25 }),
      makeTask({ id: "f-1", kind: "reflection", estimateMinutes: 15 }),
      makeTask({ id: "p-2", kind: "new", estimateMinutes: 35 }),
    ];
    const groups = groupDayTasks(tasks);
    expect(groups.map((g) => ({ kind: g.kind, count: g.tasks.length, minutes: g.totalMinutes }))).toEqual([
      { kind: "revision", count: 1, minutes: 25 },
      { kind: "new", count: 2, minutes: 80 },
      { kind: "reflection", count: 1, minutes: 15 },
    ]);
  });
});
