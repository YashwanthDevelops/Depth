import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import {
  isIndependentOutcome,
  isRevisionMode,
  sanitizeAttemptRecords,
  type AttemptRecord,
  type RevisionMode,
} from "./attempts";
import {
  DEFAULT_STUDY_DAY_CONFIG,
  addStudyDays,
  diffStudyDays,
  isStudyDayKey,
  normalizeStudyDayConfig,
  studyDayKey,
  type StudyDayConfig,
} from "./study-day";

export type MasteryState = "unseen" | "learning" | "practicing" | "mastered" | "weakened";

export const MASTERY_STATES: readonly MasteryState[] = [
  "unseen",
  "learning",
  "practicing",
  "mastered",
  "weakened",
] as const;

export const MASTERY_LABELS: Record<MasteryState, string> = {
  unseen: "Unseen",
  learning: "Learning",
  practicing: "Practicing",
  mastered: "Mastered",
  weakened: "Weakened",
};

export interface ResetIntervalConfig {
  failureOrFullSolution: number;
  approachOrPseudocode: number;
  revealedPatternOrHelp: number;
  smallHint: number;
  independentWithDifficulty: number;
  confidentAndOptimal: number;
}

export interface LearningSettings {
  studyDay: Required<StudyDayConfig>;
  resetIntervals: ResetIntervalConfig;
  progressionIntervals: readonly number[];
  targets: Record<Difficulty, number>;
  reviewOrder: "reviews_first" | "new_first";
  defaultBlindMode: boolean;
  defaultRevisionMode: RevisionMode;
  agingDaysPerTier: number;
  weakPatternMinQuestions: number;
  weakPatternMinWeakEvents: number;
}

export const DEFAULT_LEARNING_SETTINGS: LearningSettings = {
  studyDay: { ...DEFAULT_STUDY_DAY_CONFIG },
  resetIntervals: {
    failureOrFullSolution: 1,
    approachOrPseudocode: 2,
    revealedPatternOrHelp: 3,
    smallHint: 4,
    independentWithDifficulty: 7,
    confidentAndOptimal: 14,
  },
  progressionIntervals: [7, 14, 30, 60, 90],
  targets: { Easy: 15, Medium: 30, Hard: 45 },
  reviewOrder: "reviews_first",
  defaultBlindMode: true,
  defaultRevisionMode: "full_solve",
  agingDaysPerTier: 7,
  weakPatternMinQuestions: 2,
  weakPatternMinWeakEvents: 2,
};

export interface QuestionOverride {
  questionId: string;
  manualDueDate?: string;
  manualDueReason?: string;
  manualMastery?: MasteryState;
  manualMasteryReason?: string;
  updatedAt: string;
}

export type ResultSeverityTier =
  | "failure"
  | "full_solution"
  | "approach"
  | "revealed_help"
  | "small_hint"
  | "independent_difficulty"
  | "confident";

export interface QuestionLearningState {
  questionId: string;
  masteryState: MasteryState;
  computedMasteryState: MasteryState;
  everMastered: boolean;
  hasBaseline: boolean;
  independentReviewStreak: number;
  recoveryStreak: number;
  intervalDays: number | null;
  dueDate: string | null;
  originalDueDate: string | null;
  overdueDays: number;
  isDue: boolean;
  isOverdue: boolean;
  heldForDuration: boolean;
  lastQualifyingDay: string | null;
  lastResultTier: ResultSeverityTier | null;
  effectiveAttemptCount: number;
  qualifyingAttemptCount: number;
  weakEventCount: number;
  latestAttempt: AttemptRecord | null;
  manualDueOverride: { date: string; reason?: string } | null;
  manualMasteryOverride: { state: MasteryState; reason?: string } | null;
  explanation: string;
}

export interface MasterySummaryCounts {
  totalCount: number;
  unseenCount: number;
  learningCount: number;
  practicingCount: number;
  masteredCount: number;
  weakenedCount: number;
  dueCount: number;
  overdueCount: number;
}

export interface DerivedLearningState {
  todayKey: string;
  byQuestion: ReadonlyMap<string, QuestionLearningState>;
  byTopic: ReadonlyMap<string, MasterySummaryCounts>;
  bySubtopic: ReadonlyMap<string, MasterySummaryCounts>;
  overall: MasterySummaryCounts;
}

const SEVERITY_RANK: Record<ResultSeverityTier, number> = {
  failure: 0,
  full_solution: 1,
  approach: 2,
  revealed_help: 3,
  small_hint: 4,
  independent_difficulty: 5,
  confident: 6,
};

const MINUTE_MS = 60_000;

export function sanitizeLearningSettings(raw: unknown): LearningSettings {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_LEARNING_SETTINGS);
  }
  const obj = raw as Record<string, unknown>;
  const studyDay = normalizeStudyDayConfig(
    (obj.studyDay as Partial<StudyDayConfig> | undefined) ?? undefined,
  );
  const rawReset = (obj.resetIntervals as Record<string, unknown> | undefined) ?? {};
  const positiveInt = (val: unknown, fallback: number) =>
    typeof val === "number" && Number.isInteger(val) && val >= 1 && val <= 365 ? val : fallback;

  const resetIntervals: ResetIntervalConfig = {
    failureOrFullSolution: positiveInt(
      rawReset.failureOrFullSolution,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.failureOrFullSolution,
    ),
    approachOrPseudocode: positiveInt(
      rawReset.approachOrPseudocode,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.approachOrPseudocode,
    ),
    revealedPatternOrHelp: positiveInt(
      rawReset.revealedPatternOrHelp,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.revealedPatternOrHelp,
    ),
    smallHint: positiveInt(
      rawReset.smallHint,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.smallHint,
    ),
    independentWithDifficulty: positiveInt(
      rawReset.independentWithDifficulty,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.independentWithDifficulty,
    ),
    confidentAndOptimal: positiveInt(
      rawReset.confidentAndOptimal,
      DEFAULT_LEARNING_SETTINGS.resetIntervals.confidentAndOptimal,
    ),
  };

  const rawTargets = (obj.targets as Record<string, unknown> | undefined) ?? {};
  const targets: Record<Difficulty, number> = {
    Easy: positiveInt(rawTargets.Easy, DEFAULT_LEARNING_SETTINGS.targets.Easy),
    Medium: positiveInt(rawTargets.Medium, DEFAULT_LEARNING_SETTINGS.targets.Medium),
    Hard: positiveInt(rawTargets.Hard, DEFAULT_LEARNING_SETTINGS.targets.Hard),
  };

  const reviewOrder =
    obj.reviewOrder === "new_first" || obj.reviewOrder === "reviews_first"
      ? obj.reviewOrder
      : DEFAULT_LEARNING_SETTINGS.reviewOrder;
  const defaultBlindMode =
    typeof obj.defaultBlindMode === "boolean"
      ? obj.defaultBlindMode
      : DEFAULT_LEARNING_SETTINGS.defaultBlindMode;
  const defaultRevisionMode = isRevisionMode(obj.defaultRevisionMode)
    ? obj.defaultRevisionMode
    : DEFAULT_LEARNING_SETTINGS.defaultRevisionMode;

  return {
    studyDay,
    resetIntervals,
    progressionIntervals: DEFAULT_LEARNING_SETTINGS.progressionIntervals,
    targets,
    reviewOrder,
    defaultBlindMode,
    defaultRevisionMode,
    agingDaysPerTier: positiveInt(obj.agingDaysPerTier, DEFAULT_LEARNING_SETTINGS.agingDaysPerTier),
    weakPatternMinQuestions: positiveInt(
      obj.weakPatternMinQuestions,
      DEFAULT_LEARNING_SETTINGS.weakPatternMinQuestions,
    ),
    weakPatternMinWeakEvents: positiveInt(
      obj.weakPatternMinWeakEvents,
      DEFAULT_LEARNING_SETTINGS.weakPatternMinWeakEvents,
    ),
  };
}

export function sanitizeQuestionOverride(raw: unknown): QuestionOverride | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.questionId !== "string" || !/^lc-\d+$/.test(obj.questionId)) return null;
  const manualDueDate = isStudyDayKey(obj.manualDueDate) ? obj.manualDueDate : undefined;
  const manualDueReason =
    typeof obj.manualDueReason === "string" && obj.manualDueReason.trim()
      ? obj.manualDueReason.trim()
      : undefined;
  const manualMastery = MASTERY_STATES.includes(obj.manualMastery as MasteryState)
    ? (obj.manualMastery as MasteryState)
    : undefined;
  const manualMasteryReason =
    typeof obj.manualMasteryReason === "string" && obj.manualMasteryReason.trim()
      ? obj.manualMasteryReason.trim()
      : undefined;
  if (!manualDueDate && !manualMastery) return null;
  const updatedAt =
    typeof obj.updatedAt === "string" && !Number.isNaN(Date.parse(obj.updatedAt))
      ? obj.updatedAt
      : new Date(0).toISOString();
  return {
    questionId: obj.questionId,
    ...(manualDueDate ? { manualDueDate } : {}),
    ...(manualDueReason ? { manualDueReason } : {}),
    ...(manualMastery ? { manualMastery } : {}),
    ...(manualMasteryReason ? { manualMasteryReason } : {}),
    updatedAt,
  };
}

export function classifyAttemptSeverity(attempt: AttemptRecord): ResultSeverityTier {
  if (attempt.outcome === "could_not_solve" || attempt.gaveUp) {
    return "failure";
  }
  if (attempt.assistance === 4) {
    return "full_solution";
  }
  if (attempt.assistance === 3) {
    return "approach";
  }
  if (attempt.assistance === 2) {
    return "revealed_help";
  }
  if (attempt.assistance === 1) {
    return "small_hint";
  }
  if (attempt.outcome === "solved_with_help") {
    return "revealed_help";
  }
  if (attempt.outcome === "independent_with_difficulty") {
    return "independent_difficulty";
  }
  return "confident";
}

function isIndependentTier(tier: ResultSeverityTier): boolean {
  return tier === "independent_difficulty" || tier === "confident";
}

export function resetIntervalForTier(
  tier: ResultSeverityTier,
  config: ResetIntervalConfig,
): number {
  switch (tier) {
    case "failure":
    case "full_solution":
      return config.failureOrFullSolution;
    case "approach":
      return config.approachOrPseudocode;
    case "revealed_help":
      return config.revealedPatternOrHelp;
    case "small_hint":
      return config.smallHint;
    case "independent_difficulty":
      return config.independentWithDifficulty;
    case "confident":
      return config.confidentAndOptimal;
  }
}

function nextProgressionInterval(
  currentInterval: number,
  progression: readonly number[],
): number {
  for (const step of progression) {
    if (step > currentInterval) {
      return step;
    }
  }
  return progression[progression.length - 1] ?? 90;
}

function isQualifyingFullSolve(attempt: AttemptRecord): boolean {
  return !attempt.mode || attempt.mode === "full_solve";
}

export function deriveQuestionLearningState(
  question: Pick<PracticeQuestion, "id" | "difficulty">,
  attempts: readonly AttemptRecord[],
  override: QuestionOverride | undefined,
  settings: LearningSettings,
  todayKey: string,
): QuestionLearningState {
  const effectiveAttempts = sanitizeAttemptRecords(attempts).filter(
    (a) => a.questionId === question.id && !a.deletedAt,
  );
  const qualifyingAttempts = effectiveAttempts.filter(isQualifyingFullSolve);
  const latestAttempt = effectiveAttempts[effectiveAttempts.length - 1] ?? null;

  // Group qualifying attempts by study day
  const byDay = new Map<string, AttemptRecord[]>();
  for (const attempt of qualifyingAttempts) {
    const key = studyDayKey(Date.parse(attempt.recordedAt), settings.studyDay);
    const list = byDay.get(key);
    if (list) list.push(attempt);
    else byDay.set(key, [attempt]);
  }

  const orderedDays = Array.from(byDay.keys()).sort();
  const targetMs = (settings.targets[question.difficulty] ?? 30) * MINUTE_MS;

  let masteryState: MasteryState = "unseen";
  let everMastered = false;
  let hasBaseline = false;
  let independentReviewStreak = 0;
  let recoveryStreak = 0;
  let intervalDays: number | null = null;
  let dueDate: string | null = null;
  let originalDueDate: string | null = null;
  let heldForDuration = false;
  let lastQualifyingDay: string | null = null;
  let lastResultTier: ResultSeverityTier | null = null;
  let lastWasIndependent = false;
  let weakEventCount = 0;
  let explanation = "Not yet attempted.";

  for (const dayKey of orderedDays) {
    const dayAttempts = byDay.get(dayKey)!;
    // Weakest qualifying result per study day governs.
    let weakestAttempt = dayAttempts[0];
    let weakestTier = classifyAttemptSeverity(weakestAttempt);
    let hasEarlyReassessment = Boolean(weakestAttempt.earlyReassessment);

    for (let i = 1; i < dayAttempts.length; i++) {
      const candidate = dayAttempts[i];
      const tier = classifyAttemptSeverity(candidate);
      if (candidate.earlyReassessment) hasEarlyReassessment = true;
      if (SEVERITY_RANK[tier] < SEVERITY_RANK[weakestTier]) {
        weakestAttempt = candidate;
        weakestTier = tier;
      }
    }

    const independent = isIndependentTier(weakestTier);
    const maxIndependentDuration = dayAttempts
      .filter((a) => isIndependentOutcome(a.outcome) && (a.assistance === undefined || a.assistance === 0))
      .reduce<number | undefined>((max, a) => {
        if (typeof a.durationMs !== "number") return max;
        return max === undefined ? a.durationMs : Math.max(max, a.durationMs);
      }, undefined);
    const effectiveDuration = independent ? maxIndependentDuration : weakestAttempt.durationMs;
    const overDoubleTarget =
      typeof effectiveDuration === "number" && effectiveDuration > 2 * targetMs;

    if (!independent) {
      weakEventCount += 1;
    }

    const isEarly = dueDate !== null && dayKey < dueDate;

    if (isEarly && !hasEarlyReassessment) {
      // Extra practice before due date leaves schedule intact by default.
      explanation = `Extra practice on ${dayKey} left the ${dueDate} due date intact.`;
      continue;
    }

    lastQualifyingDay = dayKey;
    lastResultTier = weakestTier;
    heldForDuration = false;

    if (!independent) {
      lastWasIndependent = false;
      intervalDays = resetIntervalForTier(weakestTier, settings.resetIntervals);
      dueDate = addStudyDays(dayKey, intervalDays);
      originalDueDate = dueDate;
      independentReviewStreak = 0;
      recoveryStreak = 0;
      if (everMastered) {
        masteryState = "weakened";
        explanation = `Weakened on ${dayKey} (${weakestTier.replace("_", " ")}). Reset to ${intervalDays}d; 2 independent reviews needed to recover mastery.`;
      } else {
        masteryState = "learning";
        explanation = `Reset to ${intervalDays}d after ${weakestTier.replace("_", " ")} on ${dayKey}.`;
      }
      continue;
    }

    // Independent result
    if (isEarly && hasEarlyReassessment) {
      // Explicit early reassessment reschedules without advancing mastery.
      const tierDays = resetIntervalForTier(weakestTier, settings.resetIntervals);
      const nextDays: number = overDoubleTarget
        ? (intervalDays ?? resetIntervalForTier("independent_difficulty", settings.resetIntervals))
        : Math.max(intervalDays ?? 0, tierDays);
      intervalDays = nextDays;
      dueDate = addStudyDays(dayKey, nextDays);
      originalDueDate = dueDate;
      heldForDuration = overDoubleTarget;
      lastWasIndependent = true;
      explanation = `Early reassessment on ${dayKey} rescheduled to ${dueDate} (${nextDays}d) without advancing mastery.`;
      continue;
    }

    if (!hasBaseline) {
      hasBaseline = true;
      lastWasIndependent = true;
      intervalDays = overDoubleTarget
        ? settings.resetIntervals.independentWithDifficulty
        : resetIntervalForTier(weakestTier, settings.resetIntervals);
      heldForDuration = overDoubleTarget;
      dueDate = addStudyDays(dayKey, intervalDays);
      originalDueDate = dueDate;
      independentReviewStreak = 0;
      masteryState = "practicing";
      explanation = overDoubleTarget
        ? `Baseline independent solve on ${dayKey} exceeded 2x target; held at ${intervalDays}d.`
        : `Baseline independent solve on ${dayKey}; first scheduled review in ${intervalDays}d.`;
      continue;
    }

    // Scheduled review on or after due date
    if (lastWasIndependent && intervalDays !== null) {
      if (overDoubleTarget) {
        heldForDuration = true;
      } else {
        intervalDays = nextProgressionInterval(intervalDays, settings.progressionIntervals);
      }
    } else {
      intervalDays = overDoubleTarget
        ? settings.resetIntervals.independentWithDifficulty
        : resetIntervalForTier(weakestTier, settings.resetIntervals);
      heldForDuration = overDoubleTarget;
    }

    lastWasIndependent = true;
    dueDate = addStudyDays(dayKey, intervalDays);
    originalDueDate = dueDate;

    if (masteryState === "weakened") {
      recoveryStreak += 1;
      if (recoveryStreak >= 2) {
        masteryState = "mastered";
        everMastered = true;
        explanation = `Recovered mastery on ${dayKey} after 2 independent reviews; next review in ${intervalDays}d.`;
      } else {
        explanation = `Recovery review ${recoveryStreak}/2 on ${dayKey}; next review in ${intervalDays}d.`;
      }
    } else if (masteryState === "mastered") {
      explanation = heldForDuration
        ? `Mastered review on ${dayKey} exceeded 2x target; held at ${intervalDays}d.`
        : `Mastered review on ${dayKey}; continued review in ${intervalDays}d.`;
    } else {
      independentReviewStreak += 1;
      if (independentReviewStreak >= 3) {
        masteryState = "mastered";
        everMastered = true;
        explanation = `Earned mastery on ${dayKey} after 3 scheduled independent reviews; next review in ${intervalDays}d.`;
      } else {
        masteryState = "practicing";
        explanation = heldForDuration
          ? `Independent review ${independentReviewStreak}/3 on ${dayKey} exceeded 2x target; held at ${intervalDays}d.`
          : `Independent review ${independentReviewStreak}/3 on ${dayKey}; advanced to ${intervalDays}d.`;
      }
    }
  }

  const computedMasteryState = masteryState;
  let manualDueOverride: { date: string; reason?: string } | null = null;
  let manualMasteryOverride: { state: MasteryState; reason?: string } | null = null;

  const overrideUpdatedAtMs = override ? Date.parse(override.updatedAt) : Number.NaN;
  const latestQualifyingAtMs = qualifyingAttempts.reduce<number>(
    (max, a) => Math.max(max, Date.parse(a.recordedAt)),
    Number.NEGATIVE_INFINITY,
  );
  const overrideStillActive =
    Boolean(override) &&
    (Number.isNaN(overrideUpdatedAtMs) || latestQualifyingAtMs <= overrideUpdatedAtMs);

  if (overrideStillActive && override?.manualDueDate) {
    dueDate = override.manualDueDate;
    manualDueOverride = {
      date: override.manualDueDate,
      reason: override.manualDueReason,
    };
    explanation += ` Manual due override: ${override.manualDueDate}${
      override.manualDueReason ? ` (${override.manualDueReason})` : ""
    }.`;
  }

  if (overrideStillActive && override?.manualMastery) {
    masteryState = override.manualMastery;
    if (override.manualMastery === "mastered") {
      everMastered = true;
    }
    manualMasteryOverride = {
      state: override.manualMastery,
      reason: override.manualMasteryReason,
    };
    explanation += ` Manual mastery override: ${MASTERY_LABELS[override.manualMastery]}${
      override.manualMasteryReason ? ` (${override.manualMasteryReason})` : ""
    }.`;
  }

  const overdueDays =
    dueDate !== null ? Math.max(0, diffStudyDays(dueDate, todayKey)) : 0;
  const isDue = dueDate !== null && dueDate <= todayKey;
  const isOverdue = overdueDays > 0;

  return {
    questionId: question.id,
    masteryState,
    computedMasteryState,
    everMastered,
    hasBaseline,
    independentReviewStreak,
    recoveryStreak,
    intervalDays,
    dueDate,
    originalDueDate,
    overdueDays,
    isDue,
    isOverdue,
    heldForDuration,
    lastQualifyingDay,
    lastResultTier,
    effectiveAttemptCount: effectiveAttempts.length,
    qualifyingAttemptCount: qualifyingAttempts.length,
    weakEventCount,
    latestAttempt,
    manualDueOverride,
    manualMasteryOverride,
    explanation,
  };
}

function emptyMasteryCounts(totalCount = 0): MasterySummaryCounts {
  return {
    totalCount,
    unseenCount: 0,
    learningCount: 0,
    practicingCount: 0,
    masteredCount: 0,
    weakenedCount: 0,
    dueCount: 0,
    overdueCount: 0,
  };
}

function addQuestionToSummary(summary: MasterySummaryCounts, state: QuestionLearningState) {
  summary.totalCount += 1;
  switch (state.masteryState) {
    case "unseen":
      summary.unseenCount += 1;
      break;
    case "learning":
      summary.learningCount += 1;
      break;
    case "practicing":
      summary.practicingCount += 1;
      break;
    case "mastered":
      summary.masteredCount += 1;
      break;
    case "weakened":
      summary.weakenedCount += 1;
      break;
  }
  if (state.isDue) summary.dueCount += 1;
  if (state.isOverdue) summary.overdueCount += 1;
}

export function deriveLearningState(
  curriculum: PracticeCurriculum,
  attempts: readonly AttemptRecord[],
  overrides: readonly QuestionOverride[],
  settings: LearningSettings,
  nowMs: number,
): DerivedLearningState {
  return deriveLearningStateForDay(
    curriculum, attempts, overrides, settings, studyDayKey(nowMs, settings.studyDay),
  );
}

export function deriveLearningStateForDay(
  curriculum: PracticeCurriculum,
  attempts: readonly AttemptRecord[],
  overrides: readonly QuestionOverride[],
  settings: LearningSettings,
  todayKey: string,
): DerivedLearningState {
  const effectiveAttempts = sanitizeAttemptRecords(attempts).filter((a) => !a.deletedAt);

  const attemptsByQuestion = new Map<string, AttemptRecord[]>();
  for (const attempt of effectiveAttempts) {
    const list = attemptsByQuestion.get(attempt.questionId);
    if (list) list.push(attempt);
    else attemptsByQuestion.set(attempt.questionId, [attempt]);
  }

  const overrideByQuestion = new Map<string, QuestionOverride>();
  for (const raw of overrides) {
    const clean = sanitizeQuestionOverride(raw);
    if (clean) overrideByQuestion.set(clean.questionId, clean);
  }

  const byQuestion = new Map<string, QuestionLearningState>();
  const byTopic = new Map<string, MasterySummaryCounts>();
  const bySubtopic = new Map<string, MasterySummaryCounts>();
  const overall = emptyMasteryCounts(0);

  for (const topic of curriculum.topics) {
    const topicCounts = emptyMasteryCounts(0);
    for (const subtopic of topic.subtopics) {
      const subtopicCounts = emptyMasteryCounts(0);
      for (const question of subtopic.questions) {
        const qState = deriveQuestionLearningState(
          question,
          attemptsByQuestion.get(question.id) ?? [],
          overrideByQuestion.get(question.id),
          settings,
          todayKey,
        );
        byQuestion.set(question.id, qState);
        addQuestionToSummary(subtopicCounts, qState);
        addQuestionToSummary(topicCounts, qState);
        addQuestionToSummary(overall, qState);
      }
      bySubtopic.set(subtopic.id, subtopicCounts);
    }
    byTopic.set(topic.id, topicCounts);
  }

  return {
    todayKey,
    byQuestion,
    byTopic,
    bySubtopic,
    overall,
  };
}
