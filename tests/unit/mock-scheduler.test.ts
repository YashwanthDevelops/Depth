import { describe, expect, it } from "vitest";
import { addStudyDays, diffStudyDays } from "@/lib/learning/study-day";
import {
  DEFAULT_CYCLE_BUDGET,
  DEFAULT_MOCK_DURATION_MINUTES,
  DEFAULT_WEEKDAY_MINUTES,
  TOTAL_SYNTHETIC_MOCK_PAIRS,
  sanitizePreparationCycle,
  type DayOverride,
  type MockSlot,
  type PreparationCycle,
} from "@/lib/planner/types";
import {
  SYNTHETIC_MOCK_CATALOG,
  computeDayBudgetAllocation,
  generateMockSchedule,
  getMockScheduleReport,
  markMissedMockSlots,
  moveMockSlot,
  reconcileMockSchedule,
  regenerateMockSchedule,
  toggleMockSlotPin,
  updateMockDuration,
} from "@/lib/planner/mock-scheduler";

function makeBaseCycle(overrides?: Partial<PreparationCycle>): PreparationCycle {
  const startDate = "2026-01-05";
  const endDate = addStudyDays(startDate, 89);
  return {
    id: "cycle-mock-1",
    type: "full",
    status: "active",
    startDate,
    targetEndDate: endDate,
    originalEndDate: endDate,
    legacyChoice: "archive_clean",
    createdAt: "2026-01-05T08:00:00.000Z",
    updatedAt: "2026-01-05T08:00:00.000Z",
    budget: { ...DEFAULT_CYCLE_BUDGET },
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

describe("mock scheduler", () => {
  it("exposes 27 fictional anonymous pairs with 0/10/17 target distribution", () => {
    expect(SYNTHETIC_MOCK_CATALOG).toHaveLength(TOTAL_SYNTHETIC_MOCK_PAIRS);
    const phase1 = SYNTHETIC_MOCK_CATALOG.filter((p) => (p.phase as number) === 1);
    const phase2 = SYNTHETIC_MOCK_CATALOG.filter((p) => p.phase === 2);
    const phase3 = SYNTHETIC_MOCK_CATALOG.filter((p) => p.phase === 3);
    expect(phase1).toHaveLength(0);
    expect(phase2).toHaveLength(10);
    expect(phase3).toHaveLength(17);

    // Order is strictly 1..27 and labels are anonymous synthetic identifiers
    SYNTHETIC_MOCK_CATALOG.forEach((pair, idx) => {
      expect(pair.pairOrder).toBe(idx + 1);
      expect(pair.label).toBe(`Mock ${String(idx + 1).padStart(2, "0")}`);
      expect(pair.pairId).toBe(`mock-pair-${String(idx + 1).padStart(2, "0")}`);
    });
  });

  it("places 0, 10 and 17 pairs across days 1-30, 31-60 and 61-90 in stable order", () => {
    const cycle = makeBaseCycle();
    const slots = generateMockSchedule({
      cycleId: cycle.id,
      startDate: cycle.startDate,
      targetEndDate: cycle.targetEndDate,
      durationMinutes: 60,
      weekdayMinutes: cycle.weekdayMinutes,
      dayOverrides: cycle.dayOverrides,
      pauses: cycle.pauses,
    });

    expect(slots).toHaveLength(27);
    const report = getMockScheduleReport({ ...cycle, mockSlots: slots });
    expect(report.countsByPhase).toEqual({ 1: 0, 2: 10, 3: 17 });
    expect(report.scheduledCount).toBe(27);
    expect(report.unscheduledSlots).toHaveLength(0);
    expect(report.unscheduledMinutes).toBe(0);
    expect(report.hasOverflow).toBe(false);

    // Every slot is on a unique date in strictly increasing chronological order
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i]!;
      expect(slot.durationMinutes).toBe(60);
      expect(slot.scheduledDate).not.toBeNull();
      const offset = diffStudyDays(cycle.startDate, slot.scheduledDate!);
      if (slot.phase === 2) {
        expect(offset).toBeGreaterThanOrEqual(30);
        expect(offset).toBeLessThanOrEqual(59);
      } else {
        expect(offset).toBeGreaterThanOrEqual(60);
        expect(offset).toBeLessThanOrEqual(89);
      }
      if (i > 0) {
        expect(diffStudyDays(slots[i - 1]!.scheduledDate!, slot.scheduledDate!)).toBeGreaterThan(0);
      }
    }
  });

  it("deducts a 60-minute mock once from new solving on a standard 240-minute day", () => {
    const cycle = makeBaseCycle();
    const slots = generateMockSchedule({
      cycleId: cycle.id,
      startDate: cycle.startDate,
      targetEndDate: cycle.targetEndDate,
      durationMinutes: 60,
      weekdayMinutes: cycle.weekdayMinutes,
      dayOverrides: {},
      pauses: [],
    });
    const withMocks = { ...cycle, mockSlots: slots };
    const mockDay = slots[0]!.scheduledDate!;

    const allocation = computeDayBudgetAllocation(withMocks, mockDay);
    expect(allocation.capacityMinutes).toBe(240);
    expect(allocation.reservedMockMinutes).toBe(60);
    expect(allocation.effectiveReviewMinutes).toBe(60);
    expect(allocation.effectiveNewSolvingMinutes).toBe(90);
    expect(allocation.effectiveReflectionMinutes).toBe(30);
    expect(
      allocation.effectiveReviewMinutes +
        allocation.reservedMockMinutes +
        allocation.effectiveNewSolvingMinutes +
        allocation.effectiveReflectionMinutes,
    ).toBe(240);
    expect(allocation.overBudget).toBe(false);

    // Non-mock day keeps full 150 new solving minutes
    const day1 = cycle.startDate;
    const plainAllocation = computeDayBudgetAllocation(withMocks, day1);
    expect(plainAllocation.reservedMockMinutes).toBe(0);
    expect(plainAllocation.effectiveReviewMinutes).toBe(60);
    expect(plainAllocation.effectiveNewSolvingMinutes).toBe(150);
    expect(plainAllocation.effectiveReflectionMinutes).toBe(30);
  });

  it("respects weekday availability, rest/holiday overrides and pauses", () => {
    const startDate = "2026-01-05"; // Monday
    const weekdayMinutes = [0, 240, 240, 240, 240, 240, 0]; // Weekends unavailable
    const restDay = addStudyDays(startDate, 35);
    const pauseStart = addStudyDays(startDate, 62);
    const pauseEnd = addStudyDays(startDate, 66);

    const dayOverrides: Record<string, DayOverride> = {
      [restDay]: { dayKey: restDay, kind: "rest", minutes: 0, reason: "Rest" },
    };
    const pauses = [{ id: "p1", startDate: pauseStart, endDate: pauseEnd, policy: "keep_deadline" as const }];

    const slots = generateMockSchedule({
      cycleId: "cycle-avail",
      startDate,
      targetEndDate: addStudyDays(startDate, 89),
      durationMinutes: 60,
      weekdayMinutes,
      dayOverrides,
      pauses,
    });

    const scheduled = slots.filter((s) => s.scheduledDate !== null);
    for (const slot of scheduled) {
      const date = slot.scheduledDate!;
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      expect(dow).not.toBe(0);
      expect(dow).not.toBe(6);
      expect(date).not.toBe(restDay);
      expect(diffStudyDays(pauseStart, date) < 0 || diffStudyDays(pauseEnd, date) > 0).toBe(true);
    }

    // With weekends off in days 61-90 (22 weekdays - 5 paused = ~17-18 weekdays), no duplicates
    expect(new Set(slots.map((s) => s.pairOrder)).size).toBe(27);
  });

  it("flags insufficient capacity with exact affected slots and minutes when last block is reduced", () => {
    const startDate = "2026-01-05";
    const dayOverrides: Record<string, DayOverride> = {};
    // Remove last 18 days of Phase 3 (offsets 72..89), leaving only 12 days (60..71) for 17 mocks
    for (let offset = 72; offset <= 89; offset += 1) {
      const key = addStudyDays(startDate, offset);
      dayOverrides[key] = { dayKey: key, kind: "rest", minutes: 0, reason: "Unavailable" };
    }

    const slots = generateMockSchedule({
      cycleId: "cycle-overflow",
      startDate,
      targetEndDate: addStudyDays(startDate, 89),
      durationMinutes: 60,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      dayOverrides,
      pauses: [],
    });

    const cycle = makeBaseCycle({ dayOverrides, mockSlots: slots });
    const report = getMockScheduleReport(cycle);

    expect(report.countsByPhase[1]).toBe(0);
    expect(report.countsByPhase[2]).toBe(10);
    expect(report.countsByPhase[3]).toBe(12);
    expect(report.unscheduledSlots).toHaveLength(5);
    expect(report.unscheduledMinutes).toBe(300);
    expect(report.hasOverflow).toBe(true);
    expect(report.issues).toHaveLength(5);
    expect(report.issues.map((i) => i.pairOrder)).toEqual([23, 24, 25, 26, 27]);
    expect(report.issues.every((i) => i.minutes === 60)).toBe(true);

    // Persisted round-trip keeps exact same reservations and overflow
    const restored = sanitizePreparationCycle(JSON.parse(JSON.stringify(cycle)));
    expect(restored).not.toBeNull();
    expect(restored!.mockSlots).toEqual(slots);
  });

  it("preserves completed and pinned slots when regenerating and honors manual moves", () => {
    const startDate = "2026-01-05";
    const initial = generateMockSchedule({
      cycleId: "cycle-regen",
      startDate,
      targetEndDate: addStudyDays(startDate, 89),
      durationMinutes: 60,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      dayOverrides: {},
      pauses: [],
    });
    let cycle = makeBaseCycle({ id: "cycle-regen", mockSlots: initial });

    const firstId = initial[0]!.id;
    const secondId = initial[1]!.id;
    const customDate = addStudyDays(startDate, 44);

    // Mark Mock 01 completed and manually move+pin Mock 02
    cycle = {
      ...cycle,
      mockSlots: cycle.mockSlots.map((slot) =>
        slot.id === firstId
          ? { ...slot, status: "completed", completedAt: "2026-02-05T10:00:00.000Z" }
          : slot,
      ),
    };
    const firstCompletedDate = cycle.mockSlots[0]!.scheduledDate;
    cycle = moveMockSlot(cycle, secondId, customDate, { pin: true }, "2026-02-05T10:05:00.000Z");

    // Block out days 40..43 (doesn't touch completed or pinned)
    const nextOverrides: Record<string, DayOverride> = {};
    for (let o = 40; o <= 43; o += 1) {
      const k = addStudyDays(startDate, o);
      nextOverrides[k] = { dayKey: k, kind: "holiday", minutes: 0 };
    }
    cycle = { ...cycle, dayOverrides: nextOverrides };

    const regenerated = regenerateMockSchedule(cycle, "2026-02-05T10:10:00.000Z");
    const regenFirst = regenerated.mockSlots.find((s) => s.id === firstId)!;
    const regenSecond = regenerated.mockSlots.find((s) => s.id === secondId)!;

    expect(regenFirst.status).toBe("completed");
    expect(regenFirst.scheduledDate).toBe(firstCompletedDate);
    expect(regenSecond.pinned).toBe(true);
    expect(regenSecond.scheduledDate).toBe(customDate);
    expect(regenerated.targetEndDate).toBe(cycle.targetEndDate);
    expect(regenerated.mockSlots).toHaveLength(27);
    expect(new Set(regenerated.mockSlots.map((s) => s.pairOrder)).size).toBe(27);

    // Unpinning returns control to scheduler on next regenerate
    const unpinned = toggleMockSlotPin(regenerated, secondId, false);
    expect(unpinned.mockSlots.find((s) => s.id === secondId)?.pinned).toBe(false);
  });

  it("reconciles missed slots and duration changes without duplicating pairs or changing the deadline", () => {
    const startDate = "2026-01-05";
    const endDate = addStudyDays(startDate, 89);
    const initial = generateMockSchedule({
      cycleId: "cycle-reconcile",
      startDate,
      targetEndDate: endDate,
      durationMinutes: 60,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      dayOverrides: {},
      pauses: [],
    });
    const cycle = makeBaseCycle({ id: "cycle-reconcile", mockSlots: initial });

    // Advance clock into day 42 (after first few phase-2 mocks)
    const todayKey = addStudyDays(startDate, 41);
    const withMissed = markMissedMockSlots(cycle, todayKey);
    const missedBefore = withMissed.mockSlots.filter((s) => s.status === "missed");
    expect(missedBefore.length).toBeGreaterThan(0);

    // Reconcile missed slots forward without changing targetEndDate
    const reconciled = reconcileMockSchedule(withMissed, {
      todayKey,
      nowIso: "2026-02-15T09:00:00.000Z",
    });
    expect(reconciled.targetEndDate).toBe(endDate);
    expect(reconciled.mockSlots).toHaveLength(27);
    expect(new Set(reconciled.mockSlots.map((s) => s.pairOrder)).size).toBe(27);

    // Every scheduled uncompleted slot is now on or after todayKey
    for (const slot of reconciled.mockSlots) {
      if (slot.scheduledDate !== null && slot.status !== "completed") {
        expect(diffStudyDays(todayKey, slot.scheduledDate)).toBeGreaterThanOrEqual(0);
      }
    }

    // Increase duration to 90m on a day capped at 240m -> budget deducts 90m from new solving (60 rev, 60 new, 90 mock, 30 refl)
    const resized = updateMockDuration(reconciled, 90, todayKey, "2026-02-15T09:05:00.000Z");
    expect(resized.mockDurationMinutes).toBe(90);
    expect(resized.targetEndDate).toBe(endDate);
    const firstScheduled = resized.mockSlots.find((s) => s.scheduledDate !== null)!;
    expect(firstScheduled.durationMinutes).toBe(90);
    const alloc = computeDayBudgetAllocation(resized, firstScheduled.scheduledDate!);
    expect(alloc.reservedMockMinutes).toBe(90);
    expect(alloc.effectiveNewSolvingMinutes).toBe(60);
    expect(alloc.effectiveReviewMinutes).toBe(60);
    expect(alloc.effectiveReflectionMinutes).toBe(30);
  });

  it("flags slots that exceed a day's capacity when duration is increased", () => {
    const startDate = "2026-01-05";
    const endDate = addStudyDays(startDate, 89);
    const weekdayMinutes = [0, 90, 90, 90, 90, 90, 90]; // 90m/day
    const initial = generateMockSchedule({
      cycleId: "cycle-cap",
      startDate,
      targetEndDate: endDate,
      durationMinutes: 60,
      weekdayMinutes,
      dayOverrides: {},
      pauses: [],
    });
    const cycle = makeBaseCycle({ id: "cycle-cap", weekdayMinutes, mockSlots: initial });
    const resized = updateMockDuration(cycle, 120, startDate);
    const report = getMockScheduleReport(resized);

    expect(report.hasOverflow).toBe(true);
    expect(report.unscheduledSlots).toHaveLength(27);
    expect(report.unscheduledMinutes).toBe(27 * 120);
  });
});
