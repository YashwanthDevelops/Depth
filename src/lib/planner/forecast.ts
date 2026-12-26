import type { Difficulty, PracticeCurriculum } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState } from "@/lib/learning/spaced-repetition";
import { addStudyDays, diffStudyDays } from "@/lib/learning/study-day";
import { getEffectiveDayCapacity, getPhaseForOffset } from "./day-capacity";
import type { SessionDurationLike } from "./plan-engine";
import {
  DIFFICULTY_TASK_ESTIMATES,
  type PlannedTask,
  type PreparationCycle,
} from "./types";

export const MIN_PACE_SAMPLE_COUNT = 3;

const DIFFICULTIES: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
const SOLVE_INTERVAL_KINDS = new Set(["New work", "Revision"]);

export interface SessionIntervalLike {
  question?: string;
  start: number;
  end?: number;
  kind: string;
  credit?: number;
}

export interface ForecastSessionLike extends SessionDurationLike {
  intervals: readonly SessionIntervalLike[];
}

export interface DifficultyPaceEstimate {
  difficulty: Difficulty;
  baselineSolveMinutes: number;
  reflectionMinutes: number;
  sampleCount: number;
  minSampleCount: number;
  usedPersonalPace: boolean;
  source: "personal_median" | "baseline_fallback";
  estimatedSolveMinutes: number;
  estimatedTotalMinutes: number;
  explanation: string;
}

export interface PaceEstimateReport {
  byDifficulty: Record<Difficulty, DifficultyPaceEstimate>;
  estimatorName: "median";
  minSampleCount: number;
  excludedMissingDurationCount: number;
  excludedBreakIntervalsCount: number;
  hasAnyPersonalPace: boolean;
  summaryExplanation: string;
}

function computeMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export interface EstimateSolvingPaceInput {
  attempts: readonly AttemptRecord[];
  sessions: readonly ForecastSessionLike[];
  curriculum: PracticeCurriculum;
  minSampleCount?: number;
}

export function estimateSolvingPace(input: EstimateSolvingPaceInput): PaceEstimateReport {
  const minSampleCount = Math.max(1, Math.round(input.minSampleCount ?? MIN_PACE_SAMPLE_COUNT));
  const difficultyByQuestion = new Map<string, Difficulty>();
  for (const question of input.curriculum.orderedQuestions) {
    difficultyByQuestion.set(question.id, question.difficulty);
  }

  const sessionById = new Map<string, ForecastSessionLike>();
  for (const session of input.sessions) {
    sessionById.set(session.id, session);
  }

  const samplesByDifficulty: Record<Difficulty, number[]> = {
    Easy: [],
    Medium: [],
    Hard: [],
  };
  const seenAttemptIds = new Set<string>();
  let excludedMissingDurationCount = 0;
  let excludedBreakIntervalsCount = 0;

  for (const attempt of input.attempts) {
    if (attempt.deletedAt) continue;
    if (seenAttemptIds.has(attempt.id)) continue;
    seenAttemptIds.add(attempt.id);

    const difficulty = difficultyByQuestion.get(attempt.questionId);
    if (!difficulty) continue;

    let solveMs: number | null = null;
    if (attempt.sessionId) {
      const session = sessionById.get(attempt.sessionId);
      if (session) {
        let sessionSolveMs = 0;
        let sawSolveInterval = false;
        for (const interval of session.intervals) {
          if (interval.question !== undefined && interval.question !== attempt.questionId) {
            continue;
          }
          if (interval.kind === "break") {
            excludedBreakIntervalsCount += 1;
            continue;
          }
          if (!SOLVE_INTERVAL_KINDS.has(interval.kind)) {
            continue;
          }
          const duration =
            interval.credit !== undefined
              ? interval.credit
              : interval.end !== undefined
                ? interval.end - interval.start
                : 0;
          if (Number.isFinite(duration) && duration > 0) {
            sessionSolveMs += duration;
            sawSolveInterval = true;
          }
        }
        if (sawSolveInterval && sessionSolveMs > 0) {
          solveMs = sessionSolveMs;
        }
      }
    }

    if (solveMs === null) {
      if (
        typeof attempt.durationMs === "number" &&
        Number.isFinite(attempt.durationMs) &&
        attempt.durationMs > 0
      ) {
        solveMs = attempt.durationMs;
      } else {
        excludedMissingDurationCount += 1;
        continue;
      }
    }

    samplesByDifficulty[difficulty].push(solveMs / 60_000);
  }

  const byDifficulty = {} as Record<Difficulty, DifficultyPaceEstimate>;
  let hasAnyPersonalPace = false;

  for (const difficulty of DIFFICULTIES) {
    const baseline = DIFFICULTY_TASK_ESTIMATES[difficulty];
    const samples = samplesByDifficulty[difficulty];
    const usedPersonalPace = samples.length >= minSampleCount;
    if (usedPersonalPace) {
      hasAnyPersonalPace = true;
    }
    const estimatedSolveMinutes = usedPersonalPace
      ? Math.max(1, Math.round(computeMedian(samples)))
      : baseline.solveMinutes;
    const estimatedTotalMinutes = estimatedSolveMinutes + baseline.reflectionMinutes;
    const explanation = usedPersonalPace
      ? `Personal median of ${samples.length} valid solves (${estimatedSolveMinutes}m solve + ${baseline.reflectionMinutes}m reflection counted once).`
      : `Baseline fallback (${samples.length}/${minSampleCount} valid solves recorded). Uses ${baseline.solveMinutes}m solve + ${baseline.reflectionMinutes}m reflection counted once.`;

    byDifficulty[difficulty] = {
      difficulty,
      baselineSolveMinutes: baseline.solveMinutes,
      reflectionMinutes: baseline.reflectionMinutes,
      sampleCount: samples.length,
      minSampleCount,
      usedPersonalPace,
      source: usedPersonalPace ? "personal_median" : "baseline_fallback",
      estimatedSolveMinutes,
      estimatedTotalMinutes,
      explanation,
    };
  }

  const summaryExplanation = hasAnyPersonalPace
    ? `Uses personal median solve time for difficulties with at least ${minSampleCount} valid solves (excluding breaks and missing durations); falls back to 15/30/45m baseline plus 5/10/15m reflection counted once.`
    : `Uses 15/30/45m baseline solve times plus 5/10/15m reflection counted once until each difficulty has at least ${minSampleCount} valid solves (breaks and missing durations excluded).`;

  return {
    byDifficulty,
    estimatorName: "median",
    minSampleCount,
    excludedMissingDurationCount,
    excludedBreakIntervalsCount,
    hasAnyPersonalPace,
    summaryExplanation,
  };
}

export const DEFAULT_FORECAST_HORIZON_DAYS = 365;

export type ForecastStatus = "on_track" | "late" | "infeasible" | "complete";

export interface ForecastPlacement {
  taskId: string;
  projectedDate: string;
  estimatedMinutes: number;
  solveMinutes: number;
  reflectionMinutes: number;
  pinned: boolean;
  originalDueDate: string | null;
  kind: PlannedTask["kind"];
}

export interface ForecastReport {
  status: ForecastStatus;
  feasible: boolean;
  todayKey: string;
  targetEndDate: string;
  originalEndDate: string;
  projectedFinishDate: string | null;
  targetGapDays: number | null;
  overflowTaskCount: number;
  overflowMinutes: number;
  missedTaskCount: number;
  missedDaysCount: number;
  remainingTaskCount: number;
  remainingTotalMinutes: number;
  dueReviewCount: number;
  totalFutureCapacityToTarget: number;
  infeasibilityReason: string | null;
  placements: ForecastPlacement[];
  pace: PaceEstimateReport;
}

export interface ComputeForecastInput {
  cycle: PreparationCycle;
  todayKey: string;
  pace: PaceEstimateReport;
  learningState?: DerivedLearningState;
  maxHorizonDays?: number;
  extraDailyMinutesOverride?: number;
  targetEndDateOverride?: string;
}

function getReviewPriorityScore(
  task: PlannedTask,
  learningState?: DerivedLearningState,
): number {
  if (task.kind !== "revision") return 10;
  const qState = learningState?.byQuestion.get(task.questionId);
  if (!qState) return 3;
  // Prioritize failed, assisted and oldest due reviews first
  if (qState.lastResultTier === "failure" || qState.lastResultTier === "full_solution") {
    return 0;
  }
  if (
    qState.lastResultTier === "approach" ||
    qState.lastResultTier === "revealed_help" ||
    qState.lastResultTier === "small_hint"
  ) {
    return 1;
  }
  return qState.isOverdue ? 2 : 3;
}

function getMockMinutesByDay(cycle: PreparationCycle): Map<string, number> {
  const map = new Map<string, number>();
  for (const slot of cycle.mockSlots ?? []) {
    if (
      slot.status === "skipped" ||
      slot.status === "unscheduled" ||
      slot.status === "completed" ||
      !slot.scheduledDate
    ) {
      continue;
    }
    map.set(slot.scheduledDate, (map.get(slot.scheduledDate) ?? 0) + slot.durationMinutes);
  }
  return map;
}

function getDayForecastCapacity(
  cycle: PreparationCycle,
  dayKey: string,
  mockMinutesByDay: ReadonlyMap<string, number>,
  extraDailyMinutesOverride: number,
): number {
  const baseEffective = getEffectiveDayCapacity(cycle, dayKey);
  if (baseEffective <= 0) return 0;
  const effective = baseEffective + Math.max(0, Math.round(extraDailyMinutesOverride));
  const mockReserved = mockMinutesByDay.get(dayKey) ?? 0;
  const availableAfterMock = Math.max(0, effective - mockReserved);
  if (availableAfterMock <= 0) return 0;
  const bufferPercent = Math.max(0, Math.min(50, cycle.budget.weeklyBufferPercent));
  const buffered = Math.floor(availableAfterMock * (1 - bufferPercent / 100));
  if (
    mockReserved === 0 &&
    effective >= cycle.budget.protectedNewSolvingMinutes &&
    buffered < cycle.budget.protectedNewSolvingMinutes
  ) {
    return cycle.budget.protectedNewSolvingMinutes;
  }
  return Math.max(0, buffered);
}

export function computeForecast(input: ComputeForecastInput): ForecastReport {
  const {
    cycle,
    todayKey,
    pace,
    learningState,
    maxHorizonDays = DEFAULT_FORECAST_HORIZON_DAYS,
    extraDailyMinutesOverride = 0,
    targetEndDateOverride,
  } = input;

  const targetEndDate = targetEndDateOverride ?? cycle.targetEndDate;
  const pendingTasks = cycle.tasks.filter((t) => t.status === "pending");

  const missedDates = new Set<string>();
  let missedTaskCount = 0;
  let remainingTotalMinutes = 0;
  let dueReviewCount = 0;

  for (const task of pendingTasks) {
    const est = pace.byDifficulty[task.difficulty];
    remainingTotalMinutes += est.estimatedTotalMinutes;
    if (diffStudyDays(task.scheduledDate, todayKey) > 0) {
      missedTaskCount += 1;
      missedDates.add(task.scheduledDate);
    }
    if (task.kind === "revision") {
      dueReviewCount += 1;
    }
  }

  if (pendingTasks.length === 0) {
    return {
      status: "complete",
      feasible: true,
      todayKey,
      targetEndDate,
      originalEndDate: cycle.originalEndDate,
      projectedFinishDate: todayKey,
      targetGapDays: 0,
      overflowTaskCount: 0,
      overflowMinutes: 0,
      missedTaskCount: 0,
      missedDaysCount: 0,
      remainingTaskCount: 0,
      remainingTotalMinutes: 0,
      dueReviewCount: 0,
      totalFutureCapacityToTarget: 0,
      infeasibilityReason: null,
      placements: [],
      pace,
    };
  }

  const mockMinutesByDay = getMockMinutesByDay(cycle);

  // Reserve future capacity through targetEndDate for reporting
  let totalFutureCapacityToTarget = 0;
  const daysToTarget = diffStudyDays(todayKey, targetEndDate);
  if (daysToTarget >= 0) {
    const capped = Math.min(daysToTarget, maxHorizonDays);
    for (let i = 0; i <= capped; i += 1) {
      const dayKey = addStudyDays(todayKey, i);
      totalFutureCapacityToTarget += getDayForecastCapacity(
        cycle,
        dayKey,
        mockMinutesByDay,
        extraDailyMinutesOverride,
      );
    }
  }

  const usedByDay = new Map<string, number>();
  const placements: ForecastPlacement[] = [];
  const pinnedTasks: PlannedTask[] = [];
  const freeTasks: PlannedTask[] = [];

  for (const task of pendingTasks) {
    if (task.pinned) {
      pinnedTasks.push(task);
    } else {
      freeTasks.push(task);
    }
  }

  // Reserve pinned tasks first (anchored on pinnedDate ?? scheduledDate)
  for (const task of pinnedTasks) {
    const est = pace.byDifficulty[task.difficulty];
    const anchorDate = task.pinnedDate ?? task.scheduledDate;
    usedByDay.set(anchorDate, (usedByDay.get(anchorDate) ?? 0) + est.estimatedTotalMinutes);
    placements.push({
      taskId: task.id,
      projectedDate: anchorDate,
      estimatedMinutes: est.estimatedTotalMinutes,
      solveMinutes: est.estimatedSolveMinutes,
      reflectionMinutes: est.reflectionMinutes,
      pinned: true,
      originalDueDate: task.originalDueDate,
      kind: task.kind,
    });
  }

  // Sort free tasks: prioritized reviews first (failed/assisted/oldest due), then practice order
  freeTasks.sort((a, b) => {
    const pa = getReviewPriorityScore(a, learningState);
    const pb = getReviewPriorityScore(b, learningState);
    if (pa !== pb) return pa - pb;
    if (a.kind === "revision" && b.kind === "revision") {
      const dueA = a.originalDueDate ?? a.scheduledDate;
      const dueB = b.originalDueDate ?? b.scheduledDate;
      const cmp = diffStudyDays(dueB, dueA); // older due date first
      if (cmp !== 0) return cmp;
    }
    return a.practiceNumber - b.practiceNumber;
  });

  // Check if any capacity exists across the horizon
  let totalHorizonCapacity = 0;
  for (let i = 0; i < maxHorizonDays; i += 1) {
    const key = addStudyDays(todayKey, i);
    totalHorizonCapacity += getDayForecastCapacity(
      cycle,
      key,
      mockMinutesByDay,
      extraDailyMinutesOverride,
    );
  }

  if (freeTasks.length > 0 && totalHorizonCapacity <= 0) {
    return {
      status: "infeasible",
      feasible: false,
      todayKey,
      targetEndDate,
      originalEndDate: cycle.originalEndDate,
      projectedFinishDate: null,
      targetGapDays: null,
      overflowTaskCount: freeTasks.length,
      overflowMinutes: freeTasks.reduce(
        (sum, t) => sum + pace.byDifficulty[t.difficulty].estimatedTotalMinutes,
        0,
      ),
      missedTaskCount,
      missedDaysCount: missedDates.size,
      remainingTaskCount: pendingTasks.length,
      remainingTotalMinutes,
      dueReviewCount,
      totalFutureCapacityToTarget,
      infeasibilityReason:
        "No available study capacity remains in the forecast window. Add weekday availability, remove rest/holiday blocks, or resume a paused cycle.",
      placements,
      pace,
    };
  }

  let cursorOffset = 0;
  let unplacedCount = 0;
  let unplacedMinutes = 0;

  for (const task of freeTasks) {
    const est = pace.byDifficulty[task.difficulty];
    let placed = false;

    while (cursorOffset < maxHorizonDays) {
      const candidateKey = addStudyDays(todayKey, cursorOffset);
      const cap = getDayForecastCapacity(
        cycle,
        candidateKey,
        mockMinutesByDay,
        extraDailyMinutesOverride,
      );
      const used = usedByDay.get(candidateKey) ?? 0;
      const available = cap - used;

      if (cap > 0 && (available >= est.estimatedTotalMinutes || used === 0)) {
        usedByDay.set(candidateKey, used + est.estimatedTotalMinutes);
        placements.push({
          taskId: task.id,
          projectedDate: candidateKey,
          estimatedMinutes: est.estimatedTotalMinutes,
          solveMinutes: est.estimatedSolveMinutes,
          reflectionMinutes: est.reflectionMinutes,
          pinned: false,
          originalDueDate: task.originalDueDate,
          kind: task.kind,
        });
        placed = true;
        break;
      }
      cursorOffset += 1;
    }

    if (!placed) {
      unplacedCount += 1;
      unplacedMinutes += est.estimatedTotalMinutes;
    }
  }

  if (unplacedCount > 0) {
    return {
      status: "infeasible",
      feasible: false,
      todayKey,
      targetEndDate,
      originalEndDate: cycle.originalEndDate,
      projectedFinishDate: null,
      targetGapDays: null,
      overflowTaskCount: unplacedCount,
      overflowMinutes: unplacedMinutes,
      missedTaskCount,
      missedDaysCount: missedDates.size,
      remainingTaskCount: pendingTasks.length,
      remainingTotalMinutes,
      dueReviewCount,
      totalFutureCapacityToTarget,
      infeasibilityReason: `Remaining work exceeds available capacity across the next ${maxHorizonDays} days (${unplacedCount} tasks / ${unplacedMinutes}m could not be placed). Increase daily time or clear rest overrides.`,
      placements,
      pace,
    };
  }

  let projectedFinishDate = todayKey;
  let overflowTaskCount = 0;
  let overflowMinutes = 0;

  for (const placement of placements) {
    if (diffStudyDays(projectedFinishDate, placement.projectedDate) > 0) {
      projectedFinishDate = placement.projectedDate;
    }
    if (diffStudyDays(targetEndDate, placement.projectedDate) > 0) {
      overflowTaskCount += 1;
      overflowMinutes += placement.estimatedMinutes;
    }
  }

  const targetGapDays = diffStudyDays(targetEndDate, projectedFinishDate);
  const status: ForecastStatus = targetGapDays > 0 ? "late" : "on_track";

  return {
    status,
    feasible: true,
    todayKey,
    targetEndDate,
    originalEndDate: cycle.originalEndDate,
    projectedFinishDate,
    targetGapDays,
    overflowTaskCount,
    overflowMinutes,
    missedTaskCount,
    missedDaysCount: missedDates.size,
    remainingTaskCount: pendingTasks.length,
    remainingTotalMinutes,
    dueReviewCount,
    totalFutureCapacityToTarget,
    infeasibilityReason: null,
    placements,
    pace,
  };
}

export type RecoveryOptionId = "rebalance" | "extra_time" | "extend_deadline";

export interface RecoveryOptionPreview {
  id: RecoveryOptionId;
  label: string;
  description: string;
  available: boolean;
  unavailableReason?: string;
  projectedFinishDate: string | null;
  targetEndDate: string;
  targetGapDays: number | null;
  overflowMinutes: number;
  extraMinutesPerDay: number;
  extensionDays: number;
  movedTaskCount: number;
  impactSummary: string;
  forecast: ForecastReport;
}

const MAX_EXTRA_MINUTES_PER_DAY = 180;
const EXTRA_MINUTES_STEP = 15;

function countMovedTasks(cycle: PreparationCycle, forecast: ForecastReport): number {
  const byId = new Map(cycle.tasks.map((t) => [t.id, t]));
  let moved = 0;
  for (const placement of forecast.placements) {
    const task = byId.get(placement.taskId);
    if (!task || task.pinned) continue;
    if (task.scheduledDate !== placement.projectedDate) {
      moved += 1;
    }
  }
  return moved;
}

export function computeRecoveryOptions(input: {
  cycle: PreparationCycle;
  todayKey: string;
  pace: PaceEstimateReport;
  learningState?: DerivedLearningState;
  maxHorizonDays?: number;
}): RecoveryOptionPreview[] {
  const { cycle, todayKey, pace, learningState, maxHorizonDays } = input;
  const baseline = computeForecast({ cycle, todayKey, pace, learningState, maxHorizonDays });

  // Option 1: Rebalance into existing future capacity
  const rebalanceMoved = countMovedTasks(cycle, baseline);
  const rebalanceOption: RecoveryOptionPreview = {
    id: "rebalance",
    label: "Rebalance schedule",
    description:
      "Reflow unpinned remaining work into existing future capacity while preserving pins, original due dates, and review priorities.",
    available: baseline.feasible && baseline.remainingTaskCount > 0,
    ...(!baseline.feasible
      ? { unavailableReason: baseline.infeasibilityReason ?? "No feasible schedule with current availability." }
      : baseline.remainingTaskCount === 0
        ? { unavailableReason: "No remaining tasks to rebalance." }
        : {}),
    projectedFinishDate: baseline.projectedFinishDate,
    targetEndDate: cycle.targetEndDate,
    targetGapDays: baseline.targetGapDays,
    overflowMinutes: baseline.overflowMinutes,
    extraMinutesPerDay: 0,
    extensionDays: 0,
    movedTaskCount: rebalanceMoved,
    impactSummary: baseline.feasible
      ? baseline.targetGapDays !== null && baseline.targetGapDays > 0
        ? `Moves ${rebalanceMoved} tasks. Projects finish ${baseline.projectedFinishDate} (${baseline.targetGapDays}d late).`
        : `Moves ${rebalanceMoved} tasks. Projects finish ${baseline.projectedFinishDate} (on track).`
      : "Cannot produce a feasible finish without adding capacity.",
    forecast: baseline,
  };

  // Option 2: Add extra daily time (minimum 15m step up to +180m/day) to meet targetEndDate
  let extraOption: RecoveryOptionPreview;
  if (!baseline.feasible) {
    extraOption = {
      id: "extra_time",
      label: "Add daily study time",
      description: "Increase daily study capacity on available weekdays to recover the target finish date.",
      available: false,
      unavailableReason: "Add weekday availability first — zero-capacity days cannot be scaled.",
      projectedFinishDate: null,
      targetEndDate: cycle.targetEndDate,
      targetGapDays: null,
      overflowMinutes: baseline.overflowMinutes,
      extraMinutesPerDay: 0,
      extensionDays: 0,
      movedTaskCount: 0,
      impactSummary: "Unavailable while all future days have zero capacity.",
      forecast: baseline,
    };
  } else if (baseline.targetGapDays !== null && baseline.targetGapDays <= 0) {
    extraOption = {
      id: "extra_time",
      label: "Add daily study time",
      description: "Increase daily study capacity on available weekdays to recover the target finish date.",
      available: false,
      unavailableReason: "Already projected to finish on or before the target date.",
      projectedFinishDate: baseline.projectedFinishDate,
      targetEndDate: cycle.targetEndDate,
      targetGapDays: baseline.targetGapDays,
      overflowMinutes: 0,
      extraMinutesPerDay: 0,
      extensionDays: 0,
      movedTaskCount: 0,
      impactSummary: "No extra time needed.",
      forecast: baseline,
    };
  } else {
    let bestExtra = MAX_EXTRA_MINUTES_PER_DAY;
    let bestForecast = computeForecast({
      cycle,
      todayKey,
      pace,
      learningState,
      maxHorizonDays,
      extraDailyMinutesOverride: MAX_EXTRA_MINUTES_PER_DAY,
    });
    let foundOnTime = false;

    for (let extra = EXTRA_MINUTES_STEP; extra <= MAX_EXTRA_MINUTES_PER_DAY; extra += EXTRA_MINUTES_STEP) {
      const candidate = computeForecast({
        cycle,
        todayKey,
        pace,
        learningState,
        maxHorizonDays,
        extraDailyMinutesOverride: extra,
      });
      if (candidate.feasible && candidate.targetGapDays !== null && candidate.targetGapDays <= 0) {
        bestExtra = extra;
        bestForecast = candidate;
        foundOnTime = true;
        break;
      }
    }

    const moved = countMovedTasks(cycle, bestForecast);
    extraOption = {
      id: "extra_time",
      label: `Add +${bestExtra}m / study day`,
      description: foundOnTime
        ? `Increases available weekdays by ${bestExtra}m/day so remaining work finishes by ${cycle.targetEndDate}.`
        : `Increases available weekdays by ${bestExtra}m/day (maximum preview increment). Still ${bestForecast.targetGapDays ?? "?"}d past target.`,
      available: true,
      projectedFinishDate: bestForecast.projectedFinishDate,
      targetEndDate: cycle.targetEndDate,
      targetGapDays: bestForecast.targetGapDays,
      overflowMinutes: bestForecast.overflowMinutes,
      extraMinutesPerDay: bestExtra,
      extensionDays: 0,
      movedTaskCount: moved,
      impactSummary: foundOnTime
        ? `+${bestExtra}m/day finishes on ${bestForecast.projectedFinishDate} (0d late, moves ${moved} tasks).`
        : `+${bestExtra}m/day pulls finish to ${bestForecast.projectedFinishDate} (${bestForecast.targetGapDays}d late, moves ${moved} tasks).`,
      forecast: bestForecast,
    };
  }

  // Option 3: Extend target end date to projectedFinishDate
  const extensionDays =
    baseline.feasible && baseline.targetGapDays !== null && baseline.targetGapDays > 0
      ? baseline.targetGapDays
      : 0;
  const extendedTargetDate =
    extensionDays > 0 ? addStudyDays(cycle.targetEndDate, extensionDays) : cycle.targetEndDate;
  const extendedForecast =
    extensionDays > 0
      ? computeForecast({
          cycle,
          todayKey,
          pace,
          learningState,
          maxHorizonDays,
          targetEndDateOverride: extendedTargetDate,
        })
      : baseline;
  const extendedMoved = countMovedTasks(cycle, extendedForecast);

  const extendOption: RecoveryOptionPreview = {
    id: "extend_deadline",
    label: extensionDays > 0 ? `Extend target by ${extensionDays}d` : "Extend target date",
    description:
      extensionDays > 0
        ? `Moves target end date to ${extendedTargetDate} (keeping original end ${cycle.originalEndDate} visible) with current daily hours unchanged.`
        : "Keep daily hours unchanged and push the target date out only when projected late.",
    available: baseline.feasible && extensionDays > 0,
    ...(!baseline.feasible
      ? { unavailableReason: "No feasible finish date to extend to with current capacity." }
      : extensionDays === 0
        ? { unavailableReason: "Already on track for the current target date." }
        : {}),
    projectedFinishDate: extendedForecast.projectedFinishDate,
    targetEndDate: extendedTargetDate,
    targetGapDays: extendedForecast.targetGapDays,
    overflowMinutes: extendedForecast.overflowMinutes,
    extraMinutesPerDay: 0,
    extensionDays,
    movedTaskCount: extendedMoved,
    impactSummary:
      extensionDays > 0
        ? `Target becomes ${extendedTargetDate} (+${extensionDays}d). Daily budget unchanged, moves ${extendedMoved} tasks.`
        : "No extension needed.",
    forecast: extendedForecast,
  };

  return [rebalanceOption, extraOption, extendOption];
}

export function applyRecoveryOption(
  cycle: PreparationCycle,
  option: RecoveryOptionPreview,
  nowIso = new Date().toISOString(),
): PreparationCycle {
  if (!option.available) return cycle;

  const placementByTaskId = new Map<string, ForecastPlacement>();
  for (const placement of option.forecast.placements) {
    placementByTaskId.set(placement.taskId, placement);
  }

  const nextTasks = cycle.tasks.map((task) => {
    if (task.status !== "pending" || task.pinned) return task;
    const placement = placementByTaskId.get(task.id);
    if (!placement) return task;
    return {
      ...task,
      scheduledDate: placement.projectedDate,
      phase: getPhaseForOffset(Math.max(0, diffStudyDays(cycle.startDate, placement.projectedDate))),
    };
  });

  if (option.id === "extra_time" && option.extraMinutesPerDay > 0) {
    const extra = option.extraMinutesPerDay;
    const nextWeekdayMinutes = cycle.weekdayMinutes.map((mins) => (mins > 0 ? mins + extra : mins));
    return {
      ...cycle,
      updatedAt: nowIso,
      weekdayMinutes: nextWeekdayMinutes,
      budget: {
        ...cycle.budget,
        dailyBudgetMinutes: cycle.budget.dailyBudgetMinutes + extra,
        newSolvingMinutes: cycle.budget.newSolvingMinutes + extra,
      },
      tasks: nextTasks,
    };
  }

  if (option.id === "extend_deadline" && option.extensionDays > 0) {
    return {
      ...cycle,
      updatedAt: nowIso,
      targetEndDate: option.targetEndDate,
      cycleEndChoice: "extension",
      tasks: nextTasks,
    };
  }

  // Rebalance
  return {
    ...cycle,
    updatedAt: nowIso,
    tasks: nextTasks,
  };
}
