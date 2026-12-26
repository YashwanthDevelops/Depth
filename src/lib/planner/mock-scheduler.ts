import { addStudyDays, diffStudyDays } from "@/lib/learning/study-day";
import { getEffectiveDayCapacity, getPhaseForOffset } from "./day-capacity";
import {
  DEFAULT_MOCK_DURATION_MINUTES,
  MOCK_PHASE_DISTRIBUTION,
  TOTAL_SYNTHETIC_MOCK_PAIRS,
  clampMockDuration,
  type DayOverride,
  type MockSlot,
  type PauseRecord,
  type PhaseNumber,
  type PreparationCycle,
} from "./types";

export interface SyntheticMockPair {
  pairId: string;
  pairOrder: number;
  label: string;
  phase: 2 | 3;
  syntheticItems: readonly [{ id: string; label: string }, { id: string; label: string }];
}

export const SYNTHETIC_MOCK_CATALOG: readonly SyntheticMockPair[] = Array.from(
  { length: TOTAL_SYNTHETIC_MOCK_PAIRS },
  (_, index) => {
    const pairOrder = index + 1;
    const padded = String(pairOrder).padStart(2, "0");
    const phase: 2 | 3 = pairOrder <= MOCK_PHASE_DISTRIBUTION[2] ? 2 : 3;
    return {
      pairId: `mock-pair-${padded}`,
      pairOrder,
      label: `Mock ${padded}`,
      phase,
      syntheticItems: [
        { id: `mock-${padded}-a`, label: `Fictional Problem ${padded}-A` },
        { id: `mock-${padded}-b`, label: `Fictional Problem ${padded}-B` },
      ] as const,
    };
  },
);

export interface GenerateMockScheduleInput {
  cycleId: string;
  startDate: string;
  targetEndDate: string;
  durationMinutes?: number;
  weekdayMinutes: number[];
  dayOverrides: Record<string, DayOverride>;
  pauses: PauseRecord[];
  existingSlots?: readonly MockSlot[];
  fromDayKey?: string;
}

function getPhaseWindow(
  startDate: string,
  targetEndDate: string,
  phase: 2 | 3,
): { startOffset: number; endOffset: number } {
  const maxOffset = Math.max(0, diffStudyDays(startDate, targetEndDate));
  const rawStart = phase === 2 ? 30 : 60;
  const rawEnd = phase === 2 ? 59 : Math.max(89, maxOffset);
  if (phase === 2) {
    return { startOffset: Math.min(rawStart, maxOffset + 1), endOffset: Math.min(rawEnd, maxOffset) };
  }
  return { startOffset: Math.min(rawStart, maxOffset + 1), endOffset: Math.min(rawEnd, maxOffset) };
}

function pickEvenlySpacedDates(dates: readonly string[], count: number): string[] {
  if (count <= 0 || dates.length === 0) return [];
  if (count >= dates.length) return [...dates];

  const chosenIndices: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = Math.floor((i * (dates.length - 1)) / Math.max(1, count - 1));
    const prev = chosenIndices.length > 0 ? chosenIndices[chosenIndices.length - 1]! : -1;
    const minIdx = prev + 1;
    const maxIdx = dates.length - (count - i);
    const idx = Math.max(minIdx, Math.min(maxIdx, count === 1 ? Math.floor(dates.length / 2) : raw));
    chosenIndices.push(idx);
  }
  return chosenIndices.map((idx) => dates[idx]!);
}

export function generateMockSchedule(input: GenerateMockScheduleInput): MockSlot[] {
  const durationMinutes = clampMockDuration(input.durationMinutes, DEFAULT_MOCK_DURATION_MINUTES);
  const existingByOrder = new Map<number, MockSlot>();
  for (const slot of input.existingSlots ?? []) {
    if (!existingByOrder.has(slot.pairOrder)) {
      existingByOrder.set(slot.pairOrder, slot);
    }
  }

  const cycleStub = {
    weekdayMinutes: input.weekdayMinutes,
    dayOverrides: input.dayOverrides,
    pauses: input.pauses,
  };

  const occupiedDates = new Set<string>();
  const resultByOrder = new Map<number, MockSlot>();

  // 1. Preserve completed, skipped, and pinned slots first so their dates are reserved.
  for (const pair of SYNTHETIC_MOCK_CATALOG) {
    const existing = existingByOrder.get(pair.pairOrder);
    if (!existing) continue;
    if (existing.status === "completed") {
      resultByOrder.set(pair.pairOrder, { ...existing });
      if (existing.scheduledDate) occupiedDates.add(existing.scheduledDate);
    } else if (existing.status === "skipped") {
      resultByOrder.set(pair.pairOrder, { ...existing, durationMinutes });
    } else if (existing.pinned && existing.pinnedDate) {
      resultByOrder.set(pair.pairOrder, {
        ...existing,
        durationMinutes,
        scheduledDate: existing.pinnedDate,
        status: "scheduled",
      });
      occupiedDates.add(existing.pinnedDate);
    }
  }

  // 2. Spread remaining movable slots evenly across eligible dates in each phase window.
  for (const phase of [2, 3] as const) {
    const pairsInPhase = SYNTHETIC_MOCK_CATALOG.filter(
      (pair) => pair.phase === phase && !resultByOrder.has(pair.pairOrder),
    );
    if (pairsInPhase.length === 0) continue;

    const { startOffset, endOffset } = getPhaseWindow(input.startDate, input.targetEndDate, phase);
    const eligibleDates: string[] = [];

    for (let offset = startOffset; offset <= endOffset; offset += 1) {
      const dayKey = addStudyDays(input.startDate, offset);
      if (input.fromDayKey && diffStudyDays(input.fromDayKey, dayKey) < 0) continue;
      if (occupiedDates.has(dayKey)) continue;
      const capacity = getEffectiveDayCapacity(cycleStub, dayKey);
      if (capacity < durationMinutes) continue;
      eligibleDates.push(dayKey);
    }

    const chosenDates = pickEvenlySpacedDates(eligibleDates, pairsInPhase.length);

    pairsInPhase.forEach((pair, idx) => {
      const existing = existingByOrder.get(pair.pairOrder);
      const assignedDate = chosenDates[idx] ?? null;
      const slotId = `${input.cycleId}-mock-${String(pair.pairOrder).padStart(2, "0")}`;
      if (assignedDate) {
        occupiedDates.add(assignedDate);
      }
      resultByOrder.set(pair.pairOrder, {
        id: existing?.id ?? slotId,
        cycleId: input.cycleId,
        pairId: pair.pairId,
        pairOrder: pair.pairOrder,
        label: pair.label,
        phase: pair.phase,
        scheduledDate: assignedDate,
        generatedDate: assignedDate ?? existing?.generatedDate ?? null,
        originalDate: existing?.originalDate ?? assignedDate,
        durationMinutes,
        pinned: false,
        pinnedDate: null,
        status: assignedDate ? "scheduled" : "unscheduled",
      });
    });
  }

  return SYNTHETIC_MOCK_CATALOG.map((pair) => resultByOrder.get(pair.pairOrder)!);
}

export interface DayBudgetAllocation {
  dayKey: string;
  capacityMinutes: number;
  mockSlots: MockSlot[];
  reservedMockMinutes: number;
  effectiveReviewMinutes: number;
  effectiveNewSolvingMinutes: number;
  effectiveReflectionMinutes: number;
  availablePracticeMinutes: number;
  shortfallMinutes: number;
  overBudget: boolean;
}

export function getMockSlotsForDay(
  cycle: Pick<PreparationCycle, "mockSlots">,
  dayKey: string,
): MockSlot[] {
  return (cycle.mockSlots ?? [])
    .filter(
      (slot) =>
        slot.scheduledDate === dayKey &&
        slot.status !== "skipped" &&
        slot.status !== "unscheduled",
    )
    .sort((a, b) => a.pairOrder - b.pairOrder);
}

export function computeDayBudgetAllocation(
  cycle: Pick<PreparationCycle, "budget" | "weekdayMinutes" | "dayOverrides" | "pauses" | "mockSlots">,
  dayKey: string,
): DayBudgetAllocation {
  const capacityMinutes = getEffectiveDayCapacity(cycle, dayKey);
  const mockSlots = getMockSlotsForDay(cycle, dayKey);
  const reservedMockMinutes = mockSlots.reduce((sum, slot) => sum + slot.durationMinutes, 0);

  if (capacityMinutes <= 0) {
    return {
      dayKey,
      capacityMinutes: 0,
      mockSlots,
      reservedMockMinutes,
      effectiveReviewMinutes: 0,
      effectiveNewSolvingMinutes: 0,
      effectiveReflectionMinutes: 0,
      availablePracticeMinutes: 0,
      shortfallMinutes: reservedMockMinutes,
      overBudget: reservedMockMinutes > 0,
    };
  }

  const effectiveReviewMinutes = Math.min(cycle.budget.revisionMinutes, capacityMinutes);
  const effectiveReflectionMinutes = Math.min(
    cycle.budget.reflectionMinutes,
    Math.max(0, capacityMinutes - effectiveReviewMinutes),
  );
  // Deduct the mock reservation ONCE from new solving minutes.
  const effectiveNewSolvingMinutes = Math.max(0, cycle.budget.newSolvingMinutes - reservedMockMinutes);
  const availablePracticeMinutes = Math.max(0, capacityMinutes - reservedMockMinutes);
  const shortfallMinutes = Math.max(
    0,
    Math.max(
      reservedMockMinutes - cycle.budget.newSolvingMinutes,
      reservedMockMinutes - capacityMinutes,
    ),
  );

  return {
    dayKey,
    capacityMinutes,
    mockSlots,
    reservedMockMinutes,
    effectiveReviewMinutes,
    effectiveNewSolvingMinutes,
    effectiveReflectionMinutes,
    availablePracticeMinutes,
    shortfallMinutes,
    overBudget: reservedMockMinutes > capacityMinutes || reservedMockMinutes > cycle.budget.newSolvingMinutes,
  };
}

export interface MockScheduleIssue {
  slotId: string;
  pairOrder: number;
  label: string;
  phase: 2 | 3;
  minutes: number;
  reason: string;
}

export interface MockScheduleReport {
  totalPairs: number;
  scheduledCount: number;
  countsByPhase: Record<PhaseNumber, number>;
  targetCountsByPhase: Readonly<Record<PhaseNumber, number>>;
  unscheduledSlots: MockSlot[];
  unscheduledMinutes: number;
  missedSlots: MockSlot[];
  completedSlots: MockSlot[];
  overCapacitySlots: MockSlot[];
  hasOverflow: boolean;
  issues: MockScheduleIssue[];
}

export function getMockScheduleReport(
  cycle: Pick<PreparationCycle, "startDate" | "mockSlots" | "weekdayMinutes" | "dayOverrides" | "pauses">,
): MockScheduleReport {
  const slots = [...(cycle.mockSlots ?? [])].sort((a, b) => a.pairOrder - b.pairOrder);
  const countsByPhase: Record<PhaseNumber, number> = { 1: 0, 2: 0, 3: 0 };
  const unscheduledSlots: MockSlot[] = [];
  const missedSlots: MockSlot[] = [];
  const completedSlots: MockSlot[] = [];
  const overCapacitySlots: MockSlot[] = [];
  const issues: MockScheduleIssue[] = [];
  let scheduledCount = 0;

  for (const slot of slots) {
    if (slot.status === "skipped") continue;
    if (slot.status === "completed") {
      completedSlots.push(slot);
    } else if (slot.status === "missed") {
      missedSlots.push(slot);
    }

    if (!slot.scheduledDate || slot.status === "unscheduled") {
      unscheduledSlots.push(slot);
      issues.push({
        slotId: slot.id,
        pairOrder: slot.pairOrder,
        label: slot.label,
        phase: slot.phase,
        minutes: slot.durationMinutes,
        reason: `No available ${slot.durationMinutes}m day left in block ${slot.phase}`,
      });
      continue;
    }

    scheduledCount += 1;
    const offset = Math.max(0, diffStudyDays(cycle.startDate, slot.scheduledDate));
    const actualPhase = getPhaseForOffset(offset);
    countsByPhase[actualPhase] += 1;

    if (slot.status !== "completed") {
      const cap = getEffectiveDayCapacity(cycle, slot.scheduledDate);
      if (cap < slot.durationMinutes) {
        overCapacitySlots.push(slot);
        issues.push({
          slotId: slot.id,
          pairOrder: slot.pairOrder,
          label: slot.label,
          phase: slot.phase,
          minutes: slot.durationMinutes - cap,
          reason:
            cap === 0
              ? `${slot.scheduledDate} has no available study time`
              : `${slot.scheduledDate} has ${cap}m available for a ${slot.durationMinutes}m mock`,
        });
      }
    }
  }

  const unscheduledMinutes = unscheduledSlots.reduce((sum, s) => sum + s.durationMinutes, 0);

  return {
    totalPairs: TOTAL_SYNTHETIC_MOCK_PAIRS,
    scheduledCount,
    countsByPhase,
    targetCountsByPhase: MOCK_PHASE_DISTRIBUTION,
    unscheduledSlots,
    unscheduledMinutes,
    missedSlots,
    completedSlots,
    overCapacitySlots,
    hasOverflow: unscheduledSlots.length > 0 || overCapacitySlots.length > 0,
    issues,
  };
}

export function markMissedMockSlots(
  cycle: PreparationCycle,
  todayKey: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  let changed = false;
  const nextSlots = (cycle.mockSlots ?? []).map((slot) => {
    if (
      slot.status === "scheduled" &&
      slot.scheduledDate &&
      diffStudyDays(slot.scheduledDate, todayKey) > 0
    ) {
      changed = true;
      return { ...slot, status: "missed" as const };
    }
    return slot;
  });
  return changed ? { ...cycle, updatedAt: nowIso, mockSlots: nextSlots } : cycle;
}

export function moveMockSlot(
  cycle: PreparationCycle,
  slotId: string,
  targetDate: string,
  options?: { pin?: boolean },
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    updatedAt: nowIso,
    mockSlots: (cycle.mockSlots ?? []).map((slot) => {
      if (slot.id !== slotId || slot.status === "completed") return slot;
      const shouldPin = options?.pin ?? slot.pinned;
      return {
        ...slot,
        scheduledDate: targetDate,
        pinned: shouldPin,
        pinnedDate: shouldPin ? targetDate : slot.pinnedDate,
        status: "scheduled",
      };
    }),
  };
}

export function toggleMockSlotPin(
  cycle: PreparationCycle,
  slotId: string,
  pinned?: boolean,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    updatedAt: nowIso,
    mockSlots: (cycle.mockSlots ?? []).map((slot) => {
      if (slot.id !== slotId || slot.status === "completed") return slot;
      const nextPinned = pinned ?? !slot.pinned;
      return {
        ...slot,
        pinned: nextPinned,
        pinnedDate: nextPinned ? slot.scheduledDate : null,
      };
    }),
  };
}

export function toggleMockSlotComplete(
  cycle: PreparationCycle,
  slotId: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    updatedAt: nowIso,
    mockSlots: (cycle.mockSlots ?? []).map((slot) => {
      if (slot.id !== slotId) return slot;
      if (slot.status === "completed") {
        return {
          ...slot,
          status: slot.scheduledDate ? "scheduled" : "unscheduled",
          completedAt: undefined,
        };
      }
      if (!slot.scheduledDate) return slot;
      return {
        ...slot,
        status: "completed",
        completedAt: nowIso,
      };
    }),
  };
}

export function regenerateMockSchedule(
  cycle: PreparationCycle,
  nowIso = new Date().toISOString(),
  options?: { fromDayKey?: string },
): PreparationCycle {
  const nextSlots = generateMockSchedule({
    cycleId: cycle.id,
    startDate: cycle.startDate,
    targetEndDate: cycle.targetEndDate,
    durationMinutes: cycle.mockDurationMinutes,
    weekdayMinutes: cycle.weekdayMinutes,
    dayOverrides: cycle.dayOverrides,
    pauses: cycle.pauses,
    existingSlots: cycle.mockSlots,
    fromDayKey: options?.fromDayKey,
  });
  return {
    ...cycle,
    updatedAt: nowIso,
    mockSlots: nextSlots,
  };
}

export function reconcileMockSchedule(
  cycle: PreparationCycle,
  options: { todayKey: string; mockDurationMinutes?: number; nowIso?: string },
): PreparationCycle {
  const nextDuration = clampMockDuration(
    options.mockDurationMinutes ?? cycle.mockDurationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );
  const nowIso = options.nowIso ?? new Date().toISOString();

  // Preserve completed, pinned, and valid future/today scheduled slots; reschedule missed or invalid slots.
  const preserved: MockSlot[] = (cycle.mockSlots ?? []).map((slot) => {
    if (slot.status === "completed") return slot;
    if (slot.status === "skipped") return { ...slot, durationMinutes: nextDuration };
    if (slot.pinned && slot.pinnedDate) return { ...slot, durationMinutes: nextDuration };
    return slot;
  });

  const needsReassignment = new Set<number>();
  for (const slot of preserved) {
    if (slot.status === "completed" || slot.status === "skipped" || (slot.pinned && slot.pinnedDate)) {
      continue;
    }
    const isPast =
      slot.status === "missed" ||
      (slot.scheduledDate !== null && diffStudyDays(slot.scheduledDate, options.todayKey) > 0);
    const isUnscheduled = slot.scheduledDate === null || slot.status === "unscheduled";
    const cap = slot.scheduledDate ? getEffectiveDayCapacity(cycle, slot.scheduledDate) : 0;
    if (isPast || isUnscheduled || cap < nextDuration) {
      needsReassignment.add(slot.pairOrder);
    }
  }

  // Keep valid unpinned future slots pinned temporarily during this reconciliation pass so they aren't shuffled unnecessarily.
  const occupiedDates = new Set<string>();
  const finalByOrder = new Map<number, MockSlot>();
  for (const slot of preserved) {
    if (!needsReassignment.has(slot.pairOrder) && slot.scheduledDate) {
      finalByOrder.set(slot.pairOrder, { ...slot, durationMinutes: nextDuration, status: slot.status === "completed" ? "completed" : "scheduled" });
      occupiedDates.add(slot.scheduledDate);
    } else if (slot.status === "completed" || slot.status === "skipped" || (slot.pinned && slot.pinnedDate)) {
      finalByOrder.set(slot.pairOrder, slot);
      if (slot.scheduledDate) occupiedDates.add(slot.scheduledDate);
    }
  }

  for (const phase of [2, 3] as const) {
    const toPlace = SYNTHETIC_MOCK_CATALOG.filter(
      (pair) => pair.phase === phase && !finalByOrder.has(pair.pairOrder),
    );
    if (toPlace.length === 0) continue;

    const { startOffset, endOffset } = getPhaseWindow(cycle.startDate, cycle.targetEndDate, phase);
    const eligibleDates: string[] = [];
    for (let offset = startOffset; offset <= endOffset; offset += 1) {
      const dayKey = addStudyDays(cycle.startDate, offset);
      if (diffStudyDays(options.todayKey, dayKey) < 0) continue;
      if (occupiedDates.has(dayKey)) continue;
      if (getEffectiveDayCapacity(cycle, dayKey) < nextDuration) continue;
      eligibleDates.push(dayKey);
    }

    const chosenDates = pickEvenlySpacedDates(eligibleDates, toPlace.length);
    const existingByOrder = new Map((cycle.mockSlots ?? []).map((s) => [s.pairOrder, s]));

    toPlace.forEach((pair, idx) => {
      const existing = existingByOrder.get(pair.pairOrder);
      const assignedDate = chosenDates[idx] ?? null;
      if (assignedDate) occupiedDates.add(assignedDate);
      finalByOrder.set(pair.pairOrder, {
        id: existing?.id ?? `${cycle.id}-mock-${String(pair.pairOrder).padStart(2, "0")}`,
        cycleId: cycle.id,
        pairId: pair.pairId,
        pairOrder: pair.pairOrder,
        label: pair.label,
        phase: pair.phase,
        scheduledDate: assignedDate,
        generatedDate: existing?.generatedDate ?? assignedDate,
        originalDate: existing?.originalDate ?? assignedDate,
        durationMinutes: nextDuration,
        pinned: false,
        pinnedDate: null,
        status: assignedDate ? "scheduled" : "unscheduled",
      });
    });
  }

  return {
    ...cycle,
    updatedAt: nowIso,
    mockDurationMinutes: nextDuration,
    mockSlots: SYNTHETIC_MOCK_CATALOG.map((pair) => finalByOrder.get(pair.pairOrder)!),
  };
}

export function updateMockDuration(
  cycle: PreparationCycle,
  nextDurationMinutes: number,
  todayKey: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return reconcileMockSchedule(cycle, {
    todayKey,
    mockDurationMinutes: nextDurationMinutes,
    nowIso,
  });
}

export function restoreGeneratedMockSchedule(
  cycle: PreparationCycle,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const nextSlots = (cycle.mockSlots ?? []).map((slot) => {
    if (slot.status === "completed") return slot;
    return {
      ...slot,
      scheduledDate: slot.generatedDate,
      pinned: false,
      pinnedDate: null,
      status: slot.generatedDate ? ("scheduled" as const) : ("unscheduled" as const),
    };
  });
  return {
    ...cycle,
    updatedAt: nowIso,
    mockSlots: nextSlots,
  };
}
