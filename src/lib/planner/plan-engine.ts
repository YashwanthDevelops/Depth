import type { StudyPath } from "@/lib/curriculum/study-path";
import type { Difficulty, PracticeCurriculum, RegionName } from "@/lib/curriculum/types";
import type { DerivedLearningState } from "@/lib/learning/spaced-repetition";
import {
  activeDurationOnStudyDay,
  addStudyDays,
  diffStudyDays,
  type StudyDayConfig,
} from "@/lib/learning/study-day";
import {
  DEFAULT_MOCK_DURATION_MINUTES,
  DELAYED_RETURN_PRACTICE_NUMBER,
  DIFFICULTY_TASK_ESTIMATES,
  MAX_UNDO_ENTRIES,
  clampMockDuration,
  type CycleBudgetConfig,
  type CycleType,
  type DayOverride,
  type DeadlinePolicy,
  type LegacyHistoryChoice,
  type MockSlot,
  type PhaseNumber,
  type PlannedTask,
  type PlannerState,
  type PreparationCycle,
  type TaskDurationBreakdown,
} from "./types";
import {
  getDayOfWeek,
  getEffectiveDayCapacity,
  getPhaseForOffset,
  isDayPaused,
} from "./day-capacity";
import {
  computeDayBudgetAllocation,
  generateMockSchedule,
  getMockSlotsForDay,
  reconcileMockSchedule,
  restoreGeneratedMockSchedule,
} from "./mock-scheduler";

export { getDayOfWeek, getEffectiveDayCapacity, getPhaseForOffset, isDayPaused };

export function estimateTaskMinutes(difficulty: Difficulty): TaskDurationBreakdown {
  return { ...DIFFICULTY_TASK_ESTIMATES[difficulty] };
}

export interface WeeklyBufferSummary {
  weekStartKey: string;
  weekEndKey: string;
  grossMinutes: number;
  bufferMinutes: number;
  bufferPercent: number;
  netSchedulableMinutes: number;
  scheduledMinutes: number;
  scheduledMockMinutes: number;
  remainingBufferMinutes: number;
  overloaded: boolean;
}

export function getWeekStartKey(dayKey: string): string {
  const dow = getDayOfWeek(dayKey);
  // Monday-anchored week (Mon=0 ... Sun=6)
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  return addStudyDays(dayKey, mondayOffset);
}

export function getWeeklyBufferSummary(
  cycle: Pick<PreparationCycle, "weekdayMinutes" | "dayOverrides" | "pauses" | "budget" | "tasks"> & {
    mockSlots?: readonly MockSlot[];
  },
  anyDayInWeek: string,
): WeeklyBufferSummary {
  const weekStartKey = getWeekStartKey(anyDayInWeek);
  const weekEndKey = addStudyDays(weekStartKey, 6);
  let grossMinutes = 0;
  let scheduledMinutes = 0;
  let scheduledMockMinutes = 0;

  for (let i = 0; i < 7; i += 1) {
    const key = addStudyDays(weekStartKey, i);
    grossMinutes += getEffectiveDayCapacity(cycle, key);
  }

  for (const task of cycle.tasks) {
    if (task.status === "skipped") continue;
    if (
      diffStudyDays(weekStartKey, task.scheduledDate) >= 0 &&
      diffStudyDays(task.scheduledDate, weekEndKey) >= 0
    ) {
      scheduledMinutes += task.estimateMinutes;
    }
  }

  for (const slot of cycle.mockSlots ?? []) {
    if (slot.status === "skipped" || slot.status === "unscheduled" || !slot.scheduledDate) continue;
    if (
      diffStudyDays(weekStartKey, slot.scheduledDate) >= 0 &&
      diffStudyDays(slot.scheduledDate, weekEndKey) >= 0
    ) {
      scheduledMockMinutes += slot.durationMinutes;
      scheduledMinutes += slot.durationMinutes;
    }
  }

  const bufferPercent = Math.max(0, Math.min(50, cycle.budget.weeklyBufferPercent));
  const bufferMinutes = Math.round((grossMinutes * bufferPercent) / 100);
  const netSchedulableMinutes = Math.max(0, grossMinutes - bufferMinutes);
  const remainingBufferMinutes = grossMinutes - scheduledMinutes;

  return {
    weekStartKey,
    weekEndKey,
    grossMinutes,
    bufferMinutes,
    bufferPercent,
    netSchedulableMinutes,
    scheduledMinutes,
    scheduledMockMinutes,
    remainingBufferMinutes,
    overloaded: scheduledMinutes > netSchedulableMinutes,
  };
}

export interface GeneratePlanInput {
  cycleId: string;
  type: CycleType;
  startDate: string;
  cycleDays: number;
  budget: CycleBudgetConfig;
  weekdayMinutes: number[];
  dayOverrides: Record<string, DayOverride>;
  studyPath: StudyPath;
  mockDurationMinutes?: number;
  mockSlots?: readonly MockSlot[];
}

export interface PlanGenerationResult {
  tasks: PlannedTask[];
  mockSlots: MockSlot[];
  fitsInCycle: boolean;
  overflowMinutes: number;
  unscheduledCount: number;
  daysNeeded: number;
  totalTaskMinutes: number;
  availableCycleMinutes: number;
  projectedEndDate: string;
}

export function generate90DayPlan(input: GeneratePlanInput): PlanGenerationResult {
  const safeDays = Math.max(1, Math.min(365, Math.round(input.cycleDays)));
  const bufferFactor = 1 - Math.max(0, Math.min(50, input.budget.weeklyBufferPercent)) / 100;
  const endDate = addStudyDays(input.startDate, safeDays - 1);
  const mockDurationMinutes = clampMockDuration(
    input.mockDurationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );
  const mockSlots =
    input.mockSlots !== undefined
      ? [...input.mockSlots]
      : generateMockSchedule({
          cycleId: input.cycleId,
          startDate: input.startDate,
          targetEndDate: endDate,
          durationMinutes: mockDurationMinutes,
          weekdayMinutes: input.weekdayMinutes,
          dayOverrides: input.dayOverrides,
          pauses: [],
        });

  const mockMinutesByDay = new Map<string, number>();
  for (const slot of mockSlots) {
    if (slot.status === "skipped" || slot.status === "unscheduled" || !slot.scheduledDate) continue;
    mockMinutesByDay.set(
      slot.scheduledDate,
      (mockMinutesByDay.get(slot.scheduledDate) ?? 0) + slot.durationMinutes,
    );
  }

  // Ordered practice questions directly from studyPath steps (includes delayed return 101)
  const ordered = input.studyPath.steps.flatMap((step) => step.questions);

  const cycleStub = {
    weekdayMinutes: input.weekdayMinutes,
    dayOverrides: input.dayOverrides,
    pauses: [],
  };

  // Compute daily solving+reflection capacity cap respecting budget, mocks, and weekday/override availability
  const getDayNewCap = (dayKey: string): number => {
    const effective = getEffectiveDayCapacity(cycleStub, dayKey);
    if (effective <= 0) return 0;
    const mockReserved = mockMinutesByDay.get(dayKey) ?? 0;
    const availableAfterMock = Math.max(0, effective - mockReserved);
    if (availableAfterMock <= 0) return 0;
    const buffered = Math.floor(availableAfterMock * bufferFactor);
    const newAfterMock = Math.max(0, input.budget.newSolvingMinutes - mockReserved);
    const budgetCap = Math.min(buffered, newAfterMock + input.budget.reflectionMinutes);
    // Ensure at least protectedNewSolvingMinutes when the day has enough effective time after mock reservation
    if (
      mockReserved === 0 &&
      effective >= input.budget.protectedNewSolvingMinutes &&
      budgetCap < input.budget.protectedNewSolvingMinutes
    ) {
      return Math.min(buffered, input.budget.protectedNewSolvingMinutes);
    }
    return Math.max(0, budgetCap);
  };

  // Total available capacity inside the configured cycleDays
  let availableCycleMinutes = 0;
  for (let d = 0; d < safeDays; d += 1) {
    availableCycleMinutes += getDayNewCap(addStudyDays(input.startDate, d));
  }

  const tasks: PlannedTask[] = [];
  let cursorOffset = 0;
  let usedOnDay = 0;
  let overflowMinutes = 0;
  let unscheduledCount = 0;
  let totalTaskMinutes = 0;
  const maxHorizon = Math.max(safeDays, 180);

  for (const question of ordered) {
    const breakdown = estimateTaskMinutes(question.difficulty);
    totalTaskMinutes += breakdown.totalMinutes;

    // Advance cursor to a day that can hold this task (or is empty with positive capacity)
    while (cursorOffset < maxHorizon) {
      const candidateKey = addStudyDays(input.startDate, cursorOffset);
      const cap = getDayNewCap(candidateKey);
      if (cap <= 0) {
        cursorOffset += 1;
        usedOnDay = 0;
        continue;
      }
      if (usedOnDay > 0 && usedOnDay + breakdown.totalMinutes > cap) {
        cursorOffset += 1;
        usedOnDay = 0;
        continue;
      }
      break;
    }

    const scheduledOffset = Math.min(cursorOffset, safeDays - 1);
    const scheduledDate = addStudyDays(input.startDate, scheduledOffset);
    const phase = getPhaseForOffset(scheduledOffset);

    if (cursorOffset >= safeDays) {
      unscheduledCount += 1;
      overflowMinutes += breakdown.totalMinutes;
    }

    const isDelayedReturn = question.practiceNumber === DELAYED_RETURN_PRACTICE_NUMBER;

    tasks.push({
      id: `${input.cycleId}-q-${question.practiceNumber}-${question.id}`,
      cycleId: input.cycleId,
      questionId: question.id,
      topicId: question.topicId,
      region:
        input.studyPath.steps.find((s) => s.topicId === question.topicId)?.topic.region ??
        "Foundations",
      practiceNumber: question.practiceNumber,
      title: question.title,
      difficulty: question.difficulty,
      kind: input.type === "revision_only" ? "revision" : "new",
      scheduledDate,
      generatedDate: scheduledDate,
      originalDueDate: scheduledDate,
      pinned: false,
      pinnedDate: null,
      estimateMinutes: breakdown.totalMinutes,
      solveMinutes: breakdown.solveMinutes,
      reflectionMinutes: breakdown.reflectionMinutes,
      status: "pending",
      phase,
      isDelayedReturn,
    });

    usedOnDay += breakdown.totalMinutes;
  }

  const daysNeeded = cursorOffset + 1;
  const projectedEndDate = addStudyDays(input.startDate, Math.max(safeDays - 1, cursorOffset));

  return {
    tasks,
    mockSlots,
    fitsInCycle: unscheduledCount === 0,
    overflowMinutes,
    unscheduledCount,
    daysNeeded,
    totalTaskMinutes,
    availableCycleMinutes,
    projectedEndDate,
  };
}

export function previewPlanImpact(input: Omit<GeneratePlanInput, "cycleId">): PlanGenerationResult {
  return generate90DayPlan({ ...input, cycleId: "preview" });
}

export interface StartCycleInput {
  id: string;
  type: CycleType;
  startDate: string;
  cycleDays: number;
  budget: CycleBudgetConfig;
  weekdayMinutes: number[];
  dayOverrides?: Record<string, DayOverride>;
  mockDurationMinutes?: number;
  legacyChoice: LegacyHistoryChoice;
  nowIso: string;
  studyPath: StudyPath;
}

export function startCycle(input: StartCycleInput): PreparationCycle {
  const safeDays = Math.max(1, Math.min(365, Math.round(input.cycleDays)));
  const dayOverrides = input.dayOverrides ? structuredClone(input.dayOverrides) : {};
  const mockDurationMinutes = clampMockDuration(
    input.mockDurationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );
  const plan = generate90DayPlan({
    cycleId: input.id,
    type: input.type,
    startDate: input.startDate,
    cycleDays: safeDays,
    budget: input.budget,
    weekdayMinutes: input.weekdayMinutes,
    dayOverrides,
    mockDurationMinutes,
    studyPath: input.studyPath,
  });
  const endDate = addStudyDays(input.startDate, safeDays - 1);

  return {
    id: input.id,
    type: input.type,
    status: "active",
    startDate: input.startDate,
    targetEndDate: endDate,
    originalEndDate: endDate,
    legacyChoice: input.legacyChoice,
    ...(input.legacyChoice === "archive_clean" ? { archivedBeforeIso: input.nowIso } : {}),
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
    budget: { ...input.budget },
    weekdayMinutes: [...input.weekdayMinutes],
    dayOverrides,
    pauses: [],
    tasks: plan.tasks,
    mockDurationMinutes,
    mockSlots: plan.mockSlots,
    customMilestones: [],
    extraWorkOptInDays: [],
  };
}

export function setDayOverride(
  cycle: PreparationCycle,
  override: DayOverride,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    updatedAt: nowIso,
    dayOverrides: {
      ...cycle.dayOverrides,
      [override.dayKey]: { ...override },
    },
  };
}

export function clearDayOverride(
  cycle: PreparationCycle,
  dayKey: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const next = { ...cycle.dayOverrides };
  delete next[dayKey];
  return { ...cycle, updatedAt: nowIso, dayOverrides: next };
}

export function moveTask(
  cycle: PreparationCycle,
  taskId: string,
  targetDate: string,
  options?: { pin?: boolean },
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return bulkMoveTasks(cycle, [taskId], targetDate, options, nowIso);
}

export function bulkMoveTasks(
  cycle: PreparationCycle,
  taskIds: readonly string[],
  targetDate: string,
  options?: { pin?: boolean },
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const idSet = new Set(taskIds);
  if (idSet.size === 0) return cycle;
  return {
    ...cycle,
    updatedAt: nowIso,
    tasks: cycle.tasks.map((task) => {
      if (!idSet.has(task.id)) return task;
      const shouldPin = options?.pin ?? task.pinned;
      return {
        ...task,
        scheduledDate: targetDate,
        pinned: shouldPin,
        pinnedDate: shouldPin ? targetDate : task.pinnedDate,
        originalDueDate: task.originalDueDate,
        phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, targetDate))),
      };
    }),
  };
}

export function moveDayTasks(
  cycle: PreparationCycle,
  fromDate: string,
  toDate: string,
  options?: { pin?: boolean; includeCompleted?: boolean },
  nowIso = new Date().toISOString(),
): PreparationCycle {
  if (fromDate === toDate) return cycle;
  const ids = cycle.tasks
    .filter(
      (t) =>
        t.scheduledDate === fromDate &&
        (options?.includeCompleted ? true : t.status === "pending"),
    )
    .map((t) => t.id);
  return bulkMoveTasks(cycle, ids, toDate, options, nowIso);
}

export function toggleTaskPin(
  cycle: PreparationCycle,
  taskId: string,
  pinned?: boolean,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    updatedAt: nowIso,
    tasks: cycle.tasks.map((task) => {
      if (task.id !== taskId) return task;
      const nextPinned = pinned ?? !task.pinned;
      return {
        ...task,
        pinned: nextPinned,
        pinnedDate: nextPinned ? task.scheduledDate : null,
        originalDueDate: task.originalDueDate,
      };
    }),
  };
}

export function moveUnfinishedWorkForward(
  cycle: PreparationCycle,
  fromDayKey: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  // Carry unpinned pending tasks from before fromDayKey forward without multiplying/stacking estimates
  const stale = cycle.tasks
    .filter(
      (t) =>
        t.status === "pending" &&
        !t.pinned &&
        diffStudyDays(t.scheduledDate, fromDayKey) > 0,
    )
    .sort((a, b) => a.practiceNumber - b.practiceNumber);

  if (stale.length === 0) return cycle;

  const capFor = (dayKey: string) => getEffectiveDayCapacity(cycle, dayKey);
  const usedByDay = new Map<string, number>();

  for (const task of cycle.tasks) {
    if (task.status !== "pending") continue;
    if (!task.pinned && diffStudyDays(task.scheduledDate, fromDayKey) > 0) continue;
    usedByDay.set(
      task.scheduledDate,
      (usedByDay.get(task.scheduledDate) ?? 0) + task.estimateMinutes,
    );
  }

  const reassign = new Map<string, string>();
  let cursor = fromDayKey;

  for (const task of stale) {
    let guard = 0;
    while (guard < 365) {
      guard += 1;
      const cap = capFor(cursor);
      const used = usedByDay.get(cursor) ?? 0;
      if (cap > 0 && (used === 0 || used + task.estimateMinutes <= cap)) {
        break;
      }
      cursor = addStudyDays(cursor, 1);
    }
    reassign.set(task.id, cursor);
    usedByDay.set(cursor, (usedByDay.get(cursor) ?? 0) + task.estimateMinutes);
  }

  return {
    ...cycle,
    updatedAt: nowIso,
    tasks: cycle.tasks.map((task) => {
      const target = reassign.get(task.id);
      if (!target) return task;
      return {
        ...task,
        scheduledDate: target,
        phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, target))),
      };
    }),
  };
}

export function restoreGeneratedPlan(
  cycle: PreparationCycle,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const restoredMocks = restoreGeneratedMockSchedule(cycle, nowIso);
  return {
    ...cycle,
    updatedAt: nowIso,
    tasks: cycle.tasks.map((task) => {
      if (task.status === "completed") return task;
      return {
        ...task,
        scheduledDate: task.generatedDate,
        pinned: false,
        pinnedDate: null,
        phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, task.generatedDate))),
      };
    }),
    mockSlots: restoredMocks.mockSlots,
  };
}

export function pauseCycle(
  cycle: PreparationCycle,
  startDate: string,
  policy: DeadlinePolicy,
  reason?: string,
  id = `pause-${Date.now()}`,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  return {
    ...cycle,
    status: "paused",
    updatedAt: nowIso,
    pauses: [
      ...cycle.pauses,
      {
        id,
        startDate,
        policy,
        ...(reason ? { reason } : {}),
      },
    ],
  };
}

export function resumeCycle(
  cycle: PreparationCycle,
  resumeDate: string,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const openIdx = [...cycle.pauses].reverse().findIndex((p) => !p.endDate);
  if (openIdx === -1) {
    return { ...cycle, status: "active", updatedAt: nowIso };
  }
  const actualIdx = cycle.pauses.length - 1 - openIdx;
  const openPause = cycle.pauses[actualIdx]!;
  const pauseDays = Math.max(0, diffStudyDays(openPause.startDate, resumeDate));
  if (pauseDays === 0) {
    return {
      ...cycle,
      status: "active",
      updatedAt: nowIso,
      pauses: cycle.pauses.filter((_, i) => i !== actualIdx),
    };
  }
  const endDate = addStudyDays(openPause.startDate, pauseDays - 1);

  const updatedPauses = cycle.pauses.map((p, i) =>
    i === actualIdx ? { ...p, endDate } : p,
  );

  if (openPause.policy === "extend_deadline" && pauseDays > 0) {
    const nextEndDate = addStudyDays(cycle.targetEndDate, pauseDays);
    const nextTasks = cycle.tasks.map((task) => {
      if (task.status !== "pending" || task.pinned) return task;
      if (diffStudyDays(openPause.startDate, task.scheduledDate) >= 0) {
        const shifted = addStudyDays(task.scheduledDate, pauseDays);
        return {
          ...task,
          scheduledDate: shifted,
          phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, shifted))),
        };
      }
      return task;
    });
    const nextMockSlots = (cycle.mockSlots ?? []).map((slot) => {
      if (slot.status === "completed" || slot.status === "skipped" || slot.pinned || !slot.scheduledDate) {
        return slot;
      }
      if (diffStudyDays(openPause.startDate, slot.scheduledDate) >= 0) {
        return {
          ...slot,
          scheduledDate: addStudyDays(slot.scheduledDate, pauseDays),
        };
      }
      return slot;
    });
    return {
      ...cycle,
      status: "active",
      targetEndDate: nextEndDate,
      updatedAt: nowIso,
      pauses: updatedPauses,
      tasks: nextTasks,
      mockSlots: nextMockSlots,
    };
  }

  return reconcileMockSchedule(
    {
      ...cycle,
      status: "active",
      updatedAt: nowIso,
      pauses: updatedPauses,
    },
    { todayKey: resumeDate, nowIso },
  );
}

export function extendCycle(
  cycle: PreparationCycle,
  extraDays: number,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  const delta = Math.max(1, Math.round(extraDays));
  return {
    ...cycle,
    status: cycle.status === "completed" ? "active" : cycle.status,
    targetEndDate: addStudyDays(cycle.targetEndDate, delta),
    cycleEndChoice: "extension",
    updatedAt: nowIso,
  };
}

export function completeCycle(
  cycle: PreparationCycle,
  nowIso: string,
  choice?: "extension" | "another_pass" | "maintenance",
): PreparationCycle {
  return {
    ...cycle,
    status: "completed",
    completedAt: nowIso,
    updatedAt: nowIso,
    ...(choice ? { cycleEndChoice: choice } : {}),
  };
}

export function startAnotherPass(input: {
  previousCycle: PreparationCycle;
  id: string;
  type: CycleType;
  startDate: string;
  cycleDays: number;
  nowIso: string;
  studyPath: StudyPath;
}): PreparationCycle {
  return startCycle({
    id: input.id,
    type: input.type,
    startDate: input.startDate,
    cycleDays: input.cycleDays,
    budget: input.previousCycle.budget,
    weekdayMinutes: input.previousCycle.weekdayMinutes,
    legacyChoice: "archive_clean",
    nowIso: input.nowIso,
    studyPath: input.studyPath,
  });
}

export function enterMaintenanceMode(
  cycle: PreparationCycle,
  nowIso = new Date().toISOString(),
  durationDays = 30,
): PreparationCycle {
  return {
    ...cycle,
    type: "revision_only",
    status: "active",
    targetEndDate: addStudyDays(cycle.targetEndDate, Math.max(1, Math.round(durationDays))),
    cycleEndChoice: "maintenance",
    updatedAt: nowIso,
  };
}

export function recordUndoSnapshot(
  state: PlannerState,
  label: string,
  nowIso = new Date().toISOString(),
): PlannerState {
  if (!state.activeCycle) return state;
  const entry = {
    id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    at: nowIso,
    cycle: structuredClone(state.activeCycle),
  };
  return {
    ...state,
    undoStack: [...state.undoStack, entry].slice(-MAX_UNDO_ENTRIES),
  };
}

export function undoLastPlannerAction(state: PlannerState): PlannerState {
  if (state.undoStack.length === 0) return state;
  const last = state.undoStack[state.undoStack.length - 1]!;
  return {
    ...state,
    revision: state.revision + 1,
    activeCycle: structuredClone(last.cycle),
    undoStack: state.undoStack.slice(0, -1),
  };
}

export interface SessionDurationLike {
  id: string;
  started: number;
  ended?: number;
  intervals: readonly { start: number; end?: number; kind: string; credit?: number }[];
}

export interface DaySummary {
  dayKey: string;
  phase: PhaseNumber;
  capacityMinutes: number;
  isPaused: boolean;
  override: DayOverride | null;
  tasks: PlannedTask[];
  mockSlots: MockSlot[];
  scheduledSolveMinutes: number;
  scheduledRevisionMinutes: number;
  scheduledReflectionMinutes: number;
  scheduledMockMinutes: number;
  effectiveNewSolvingMinutes: number;
  effectiveReviewMinutes: number;
  effectiveReflectionMinutes: number;
  scheduledTotalMinutes: number;
  completedSessionMinutes: number;
  remainingMinutes: number;
  overloaded: boolean;
  overflowMinutes: number;
  isDayComplete: boolean;
  extraWorkOptedIn: boolean;
}

export function computeDaySummary(input: {
  cycle: PreparationCycle;
  dayKey: string;
  sessions: readonly SessionDurationLike[];
  nowMs: number;
  studyDayConfig: Partial<StudyDayConfig>;
}): DaySummary {
  const { cycle, dayKey, sessions, nowMs, studyDayConfig } = input;
  const capacityMinutes = getEffectiveDayCapacity(cycle, dayKey);
  const paused = isDayPaused(cycle, dayKey);
  const override = cycle.dayOverrides[dayKey] ?? null;
  const tasks = cycle.tasks
    .filter((t) => t.scheduledDate === dayKey && t.status !== "skipped")
    .sort((a, b) => a.practiceNumber - b.practiceNumber);
  const mockSlots = getMockSlotsForDay(cycle, dayKey);
  const allocation = computeDayBudgetAllocation(cycle, dayKey);

  let scheduledSolveMinutes = 0;
  let scheduledRevisionMinutes = 0;
  let scheduledReflectionMinutes = 0;
  for (const task of tasks) {
    if (task.kind === "revision") {
      scheduledRevisionMinutes += task.solveMinutes;
    } else {
      scheduledSolveMinutes += task.solveMinutes;
    }
    scheduledReflectionMinutes += task.reflectionMinutes;
  }
  const scheduledMockMinutes = allocation.reservedMockMinutes;
  const scheduledTotalMinutes =
    scheduledSolveMinutes + scheduledRevisionMinutes + scheduledReflectionMinutes + scheduledMockMinutes;

  let completedMs = 0;
  for (const session of sessions) {
    completedMs += activeDurationOnStudyDay(session.intervals, dayKey, nowMs, studyDayConfig);
  }
  const completedSessionMinutes = Math.round(completedMs / 60_000);
  const remainingMinutes = Math.max(0, scheduledTotalMinutes - completedSessionMinutes);
  const overloaded = scheduledTotalMinutes > capacityMinutes && (capacityMinutes > 0 || scheduledTotalMinutes > 0);
  const overflowMinutes = Math.max(0, scheduledTotalMinutes - capacityMinutes);
  const pendingCount = tasks.filter((t) => t.status === "pending").length;
  const isDayComplete =
    (tasks.length > 0 && pendingCount === 0) ||
    (scheduledTotalMinutes > 0 && completedSessionMinutes >= scheduledTotalMinutes);

  return {
    dayKey,
    phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, dayKey))),
    capacityMinutes,
    isPaused: paused,
    override,
    tasks,
    mockSlots,
    scheduledSolveMinutes,
    scheduledRevisionMinutes,
    scheduledReflectionMinutes,
    scheduledMockMinutes,
    effectiveNewSolvingMinutes: allocation.effectiveNewSolvingMinutes,
    effectiveReviewMinutes: allocation.effectiveReviewMinutes,
    effectiveReflectionMinutes: allocation.effectiveReflectionMinutes,
    scheduledTotalMinutes,
    completedSessionMinutes,
    remainingMinutes,
    overloaded,
    overflowMinutes,
    isDayComplete,
    extraWorkOptedIn: cycle.extraWorkOptInDays.includes(dayKey),
  };
}

export interface MilestoneRow {
  id: string;
  label: string;
  kind: "region" | "topic";
  totalCount: number;
  coveredCount: number;
  masteredCount: number;
  targetDate: string | null;
}

export function computeMilestones(
  cycle: PreparationCycle,
  curriculum: PracticeCurriculum,
  learningState: DerivedLearningState,
): { regions: MilestoneRow[]; topics: MilestoneRow[] } {
  const customByRef = new Map<string, string>();
  for (const ms of cycle.customMilestones) {
    if (ms.refId) customByRef.set(`${ms.kind}:${ms.refId}`, ms.targetDate);
  }

  const regionGroups = new Map<RegionName, { total: number; covered: number; mastered: number }>();
  const topics: MilestoneRow[] = [];

  for (const topic of curriculum.topics) {
    const summary = learningState.byTopic.get(topic.id);
    const total = summary?.totalCount ?? topic.questionCount;
    const mastered = summary?.masteredCount ?? 0;
    const covered = summary ? total - summary.unseenCount : 0;

    topics.push({
      id: topic.id,
      label: topic.title,
      kind: "topic",
      totalCount: total,
      coveredCount: covered,
      masteredCount: mastered,
      targetDate: customByRef.get(`topic:${topic.id}`) ?? null,
    });

    const existing = regionGroups.get(topic.region) ?? { total: 0, covered: 0, mastered: 0 };
    existing.total += total;
    existing.covered += covered;
    existing.mastered += mastered;
    regionGroups.set(topic.region, existing);
  }

  const regions: MilestoneRow[] = Array.from(regionGroups.entries()).map(([region, counts]) => ({
    id: region,
    label: region,
    kind: "region",
    totalCount: counts.total,
    coveredCount: counts.covered,
    masteredCount: counts.mastered,
    targetDate: customByRef.get(`region:${region}`) ?? null,
  }));

  return { regions, topics };
}
