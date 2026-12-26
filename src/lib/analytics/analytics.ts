import type { SolveSession } from "@/lib/learning/solve-session";
import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type { QuestionMetadata } from "@/lib/curriculum/overlay-types";
import {
  isIndependentOutcome,
  sanitizeAttemptRecords,
  type AttemptRecord,
  type RevisionMode,
} from "@/lib/learning/attempts";
import {
  DEFAULT_LEARNING_SETTINGS,
  classifyAttemptSeverity,
  deriveLearningState,
  resetIntervalForTier,
  type LearningSettings,
  type QuestionLearningState,
  type QuestionOverride,
  type ResultSeverityTier,
} from "@/lib/learning/spaced-repetition";
import { addStudyDays, studyDayKey, type StudyDayConfig } from "@/lib/learning/study-day";
import type { PlannerState, PreparationCycle } from "@/lib/planner/types";

export interface AnalyticsCycleOption {
  id: string;
  label: string;
  kind: "active" | "archived" | "all_history";
  startDate: string | null;
  endDate: string | null;
  archivedBeforeIso: string | null;
  includeLegacy: boolean;
}

export interface AnalyticsProgressSummary {
  activeCount: number;
  archivedCount: number;
  coveredCount: number;
  everIndependentCount: number;
  masteredCount: number;
  weakenedCount: number;
  dueCount: number;
  coveragePct: number | null;
  independentPct: number | null;
  masteryPct: number | null;
  effectiveAttemptCount: number;
  deletedAttemptCount: number;
}

export interface TopicAnalyticsRow extends AnalyticsProgressSummary {
  topicId: string;
  topicNumber: number;
  title: string;
  region: string;
  secondaryTaggedCount: number;
  weakEventCount: number;
}

export interface DifficultySolveTimeStats {
  difficulty: Difficulty;
  targetMinutes: number;
  sampleSize: number;
  missingTimingCount: number;
  zeroTimingCount: number;
  nonFullSolveExcludedCount: number;
  meanMinutes: number | null;
  medianMinutes: number | null;
  minMinutes: number | null;
  maxMinutes: number | null;
}

export interface HelpUsageBucket {
  id:
    | "independent"
    | "small_hint"
    | "revealed_help"
    | "approach"
    | "full_solution"
    | "failed_or_gave_up";
  label: string;
  count: number;
  pct: number | null;
}

export interface HelpUsageSummary {
  totalAttempts: number;
  buckets: HelpUsageBucket[];
}

export interface MistakeTagStat {
  tag: string;
  attemptCount: number;
  questionCount: number;
}

export interface MistakeTagsSummary {
  totalAttemptCount: number;
  taggedAttemptCount: number;
  items: MistakeTagStat[];
}

export interface RetentionSummary {
  eligibleReviews: number;
  retainedCount: number;
  lapsedCount: number;
  retentionPct: number | null;
  earlyPracticeCount: number;
  nonFullSolveCount: number;
  byMode: Record<RevisionMode, number>;
}

export interface MockAnalyticsSummary {
  savedMockCount: number;
  attemptedQuestions: number;
  untouchedQuestions: number;
  independentCount: number;
  assistedOrFailedCount: number;
  totalActiveMinutes: number;
  reviewItemsCount: number;
}

export interface AnalyticsQuestionDrillRow {
  question: PracticeQuestion;
  membership: "primary" | "secondary";
  covered: boolean;
  everIndependent: boolean;
  learningState: QuestionLearningState;
  effectiveAttempts: AttemptRecord[];
  deletedAttempts: AttemptRecord[];
}

export interface AnalyticsDrillDown {
  topicId: string | null;
  topicTitle: string;
  questions: AnalyticsQuestionDrillRow[];
  archivedInScope: PracticeQuestion[];
}

export interface AnalyticsSnapshot {
  todayKey: string;
  cycleOptions: AnalyticsCycleOption[];
  selectedCycle: AnalyticsCycleOption;
  topicScopeId: string;
  readiness: ReturnType<typeof computeReadiness>;
  overall: AnalyticsProgressSummary;
  byTopic: TopicAnalyticsRow[];
  solveTimesByDifficulty: Record<Difficulty, DifficultySolveTimeStats>;
  helpUsage: HelpUsageSummary;
  mistakeTags: MistakeTagsSummary;
  retention: RetentionSummary;
  mockSummary: MockAnalyticsSummary;
  drillDown: AnalyticsDrillDown;
}

export interface DeriveAnalyticsInput {
  sessions?: readonly SolveSession[];
  curriculum: PracticeCurriculum;
  archivedQuestions: readonly PracticeQuestion[];
  questionMetadataById: ReadonlyMap<string, QuestionMetadata>;
  attempts: readonly AttemptRecord[];
  overrides: readonly QuestionOverride[];
  settings: LearningSettings;
  plannerState: PlannerState;
  cycleScopeId: string;
  topicScopeId: string;
  nowMs: number;
}

const MINUTE_MS = 60_000;
const SEVERITY_RANK: Record<ResultSeverityTier, number> = {
  failure: 0,
  full_solution: 1,
  approach: 2,
  revealed_help: 3,
  small_hint: 4,
  independent_difficulty: 5,
  confident: 6,
};

function pct(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isQualifyingFullSolve(attempt: AttemptRecord): boolean {
  return !attempt.mode || attempt.mode === "full_solve";
}

function isIndependentAttempt(attempt: AttemptRecord): boolean {
  return (
    isQualifyingFullSolve(attempt) &&
    isIndependentOutcome(attempt.outcome) &&
    (attempt.assistance === undefined || attempt.assistance === 0) &&
    !attempt.gaveUp
  );
}

function isIndependentTier(tier: ResultSeverityTier): boolean {
  return tier === "independent_difficulty" || tier === "confident";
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

function cycleLabel(cycle: PreparationCycle, prefix: string): string {
  const typeLabel =
    cycle.type === "second_pass"
      ? "Second pass"
      : cycle.type === "revision_only"
        ? "Revision only"
        : "Full cycle";
  return `${prefix}: ${typeLabel} (${cycle.startDate} – ${cycle.targetEndDate})`;
}

export function resolveAnalyticsCycles(
  plannerState: PlannerState,
  studyDayConfig?: StudyDayConfig,
): AnalyticsCycleOption[] {
  const options: AnalyticsCycleOption[] = [];

  if (plannerState.activeCycle) {
    const c = plannerState.activeCycle;
    options.push({
      id: "active",
      label: cycleLabel(c, "Active cycle"),
      kind: "active",
      startDate: c.startDate,
      endDate: c.targetEndDate,
      archivedBeforeIso: c.archivedBeforeIso ?? null,
      includeLegacy: c.legacyChoice === "include_history",
    });
  }

  for (const archived of plannerState.archivedCycles) {
    const completedMs = archived.completedAt ? Date.parse(archived.completedAt) : Number.NaN;
    const endDate =
      !Number.isNaN(completedMs) && studyDayConfig
        ? studyDayKey(completedMs, studyDayConfig)
        : archived.completedAt
          ? archived.completedAt.slice(0, 10)
          : archived.targetEndDate;
    options.push({
      id: `archived:${archived.id}`,
      label: cycleLabel(archived, "Archived"),
      kind: "archived",
      startDate: archived.startDate,
      endDate,
      archivedBeforeIso: archived.archivedBeforeIso ?? null,
      includeLegacy: archived.legacyChoice === "include_history",
    });
  }

  options.push({
    id: "all_history",
    label: plannerState.activeCycle
      ? "All history (all cycles)"
      : "All history (no active cycle)",
    kind: "all_history",
    startDate: null,
    endDate: null,
    archivedBeforeIso: null,
    includeLegacy: true,
  });

  return options;
}

function inCycle(cycle: AnalyticsCycleOption, day: string, timestamp: number) {
  if (!cycle.includeLegacy) {
    if (cycle.archivedBeforeIso && timestamp < Date.parse(cycle.archivedBeforeIso)) return false;
    if (cycle.startDate && day < cycle.startDate) return false;
  }
  return cycle.kind !== "archived" || !cycle.endDate || day <= cycle.endDate;
}

export function filterAttemptsForCycle(
  attempts: readonly AttemptRecord[],
  cycle: AnalyticsCycleOption,
  studyDayConfig: StudyDayConfig,
): { effective: AttemptRecord[]; deleted: AttemptRecord[] } {
  const sanitized = sanitizeAttemptRecords(attempts);
  const inWindow = sanitized.filter((attempt) => {
    if (cycle.kind === "all_history") return true;

    const recordedMs = Date.parse(attempt.recordedAt);
    if (Number.isNaN(recordedMs)) return false;

    return inCycle(cycle, studyDayKey(recordedMs, studyDayConfig), recordedMs);
  });

  const effective: AttemptRecord[] = [];
  const deleted: AttemptRecord[] = [];
  for (const attempt of inWindow) {
    if (attempt.deletedAt) deleted.push(attempt);
    else effective.push(attempt);
  }
  return { effective, deleted };
}

function computeDifficultyStats(
  difficulty: Difficulty,
  questions: readonly PracticeQuestion[],
  attemptsByQuestion: ReadonlyMap<string, AttemptRecord[]>,
  settings: LearningSettings,
): DifficultySolveTimeStats {
  const durationsMin: number[] = [];
  let missingTimingCount = 0;
  let zeroTimingCount = 0;
  let nonFullSolveExcludedCount = 0;

  for (const question of questions) {
    if (question.difficulty !== difficulty) continue;
    const qAttempts = attemptsByQuestion.get(question.id) ?? [];
    for (const attempt of qAttempts) {
      if (!isQualifyingFullSolve(attempt)) {
        nonFullSolveExcludedCount += 1;
        continue;
      }
      if (typeof attempt.durationMs !== "number" || !Number.isFinite(attempt.durationMs)) {
        missingTimingCount += 1;
        continue;
      }
      if (attempt.durationMs === 0) {
        zeroTimingCount += 1;
      }
      durationsMin.push(attempt.durationMs / MINUTE_MS);
    }
  }

  durationsMin.sort((a, b) => a - b);
  const sampleSize = durationsMin.length;
  if (sampleSize === 0) {
    return {
      difficulty,
      targetMinutes: settings.targets[difficulty],
      sampleSize: 0,
      missingTimingCount,
      zeroTimingCount,
      nonFullSolveExcludedCount,
      meanMinutes: null,
      medianMinutes: null,
      minMinutes: null,
      maxMinutes: null,
    };
  }

  const sum = durationsMin.reduce((acc, v) => acc + v, 0);
  const mid = Math.floor(sampleSize / 2);
  const median =
    sampleSize % 2 === 1
      ? durationsMin[mid]!
      : (durationsMin[mid - 1]! + durationsMin[mid]!) / 2;

  return {
    difficulty,
    targetMinutes: settings.targets[difficulty],
    sampleSize,
    missingTimingCount,
    zeroTimingCount,
    nonFullSolveExcludedCount,
    meanMinutes: round1(sum / sampleSize),
    medianMinutes: round1(median),
    minMinutes: round1(durationsMin[0]!),
    maxMinutes: round1(durationsMin[sampleSize - 1]!),
  };
}

function classifyHelpBucket(attempt: AttemptRecord): HelpUsageBucket["id"] {
  if (attempt.outcome === "could_not_solve" || attempt.gaveUp) {
    return "failed_or_gave_up";
  }
  if (attempt.assistance === 4) return "full_solution";
  if (attempt.assistance === 3) return "approach";
  if (attempt.assistance === 2) return "revealed_help";
  if (attempt.assistance === 1) return "small_hint";
  if (attempt.outcome === "solved_with_help") return "revealed_help";
  return "independent";
}

function computeHelpUsage(attempts: readonly AttemptRecord[]): HelpUsageSummary {
  const counts: Record<HelpUsageBucket["id"], number> = {
    independent: 0,
    small_hint: 0,
    revealed_help: 0,
    approach: 0,
    full_solution: 0,
    failed_or_gave_up: 0,
  };
  for (const attempt of attempts) {
    counts[classifyHelpBucket(attempt)] += 1;
  }
  const totalAttempts = attempts.length;
  const defs: Array<{ id: HelpUsageBucket["id"]; label: string }> = [
    { id: "independent", label: "Independent (no help)" },
    { id: "small_hint", label: "Small hint (L1)" },
    { id: "revealed_help", label: "Revealed pattern / help (L2)" },
    { id: "approach", label: "Approach / pseudocode (L3)" },
    { id: "full_solution", label: "Full solution (L4)" },
    { id: "failed_or_gave_up", label: "Could not solve / gave up" },
  ];
  return {
    totalAttempts,
    buckets: defs.map((def) => ({
      id: def.id,
      label: def.label,
      count: counts[def.id],
      pct: pct(counts[def.id], totalAttempts),
    })),
  };
}

function computeMistakeTags(attempts: readonly AttemptRecord[]): MistakeTagsSummary {
  const attemptCounts = new Map<string, number>();
  const questionSets = new Map<string, Set<string>>();
  let taggedAttemptCount = 0;

  for (const attempt of attempts) {
    const rawTags = attempt.tags ?? [];
    const uniqueNormalized = new Set<string>();
    for (const raw of rawTags) {
      const normalized = raw.trim().toLowerCase();
      if (normalized) uniqueNormalized.add(normalized);
    }
    if (uniqueNormalized.size > 0) taggedAttemptCount += 1;
    for (const tag of uniqueNormalized) {
      attemptCounts.set(tag, (attemptCounts.get(tag) ?? 0) + 1);
      let qSet = questionSets.get(tag);
      if (!qSet) {
        qSet = new Set<string>();
        questionSets.set(tag, qSet);
      }
      qSet.add(attempt.questionId);
    }
  }

  const items: MistakeTagStat[] = Array.from(attemptCounts.entries())
    .map(([tag, attemptCount]) => ({
      tag,
      attemptCount,
      questionCount: questionSets.get(tag)?.size ?? 0,
    }))
    .sort((a, b) => b.attemptCount - a.attemptCount || a.tag.localeCompare(b.tag));

  return {
    totalAttemptCount: attempts.length,
    taggedAttemptCount,
    items,
  };
}

function computeRetentionSummary(
  questions: readonly PracticeQuestion[],
  attemptsByQuestion: ReadonlyMap<string, AttemptRecord[]>,
  settings: LearningSettings,
  overrides: readonly QuestionOverride[],
): RetentionSummary {
  const byId = new Map(overrides.map(o => [o.questionId, o]));
  let eligibleReviews = 0;
  let retainedCount = 0;
  let lapsedCount = 0;
  let earlyPracticeCount = 0;
  let nonFullSolveCount = 0;
  const byMode: Record<RevisionMode, number> = {
    full_solve: 0,
    recall: 0,
    dry_run: 0,
    reconstruction: 0,
    notes_review: 0,
  };

  for (const question of questions) {
    const qAttempts = attemptsByQuestion.get(question.id) ?? [];
    const byDay = new Map<string, AttemptRecord[]>();

    for (const attempt of qAttempts) {
      const mode: RevisionMode = attempt.mode ?? "full_solve";
      byMode[mode] += 1;
      if (!isQualifyingFullSolve(attempt)) {
        nonFullSolveCount += 1;
        continue;
      }
      const key = studyDayKey(Date.parse(attempt.recordedAt), settings.studyDay);
      const list = byDay.get(key);
      if (list) list.push(attempt);
      else byDay.set(key, [attempt]);
    }

    const orderedDays = Array.from(byDay.keys()).sort();
    const targetMs = (settings.targets[question.difficulty] ?? 30) * MINUTE_MS;

    let override = byId.get(question.id);
    let hasBaseline = false;
    let lastWasIndependent = false;
    let intervalDays: number | null = null;
    let dueDate: string | null = null;

    for (const dayKey of orderedDays) {
      const dayAttempts = byDay.get(dayKey)!;
      let weakestAttempt = dayAttempts[0]!;
      let weakestTier = classifyAttemptSeverity(weakestAttempt);
      let hasEarlyReassessment = Boolean(weakestAttempt.earlyReassessment);

      for (let i = 1; i < dayAttempts.length; i++) {
        const candidate = dayAttempts[i]!;
        const tier = classifyAttemptSeverity(candidate);
        if (candidate.earlyReassessment) hasEarlyReassessment = true;
        if (SEVERITY_RANK[tier] < SEVERITY_RANK[weakestTier]) {
          weakestAttempt = candidate;
          weakestTier = tier;
        }
      }

      const independent = isIndependentTier(weakestTier);
      const maxIndependentDuration = dayAttempts
        .filter((a) => isIndependentAttempt(a))
        .reduce<number | undefined>((max, a) => {
          if (typeof a.durationMs !== "number") return max;
          return max === undefined ? a.durationMs : Math.max(max, a.durationMs);
        }, undefined);
      const effectiveDuration = independent ? maxIndependentDuration : weakestAttempt.durationMs;
      const overDoubleTarget =
        typeof effectiveDuration === "number" && effectiveDuration > 2 * targetMs;

      if (override?.manualDueDate && Date.parse(dayAttempts[0].recordedAt) > Date.parse(override.updatedAt)) {
        dueDate = override.manualDueDate;
        override = undefined;
      }
      const isEarly = dueDate !== null && dayKey < dueDate;
      if (isEarly && !hasEarlyReassessment) {
        earlyPracticeCount += 1;
        continue;
      }

      if (!independent) {
        if (dueDate !== null && dayKey >= dueDate) {
          eligibleReviews += 1;
          lapsedCount += 1;
        }
        lastWasIndependent = false;
        intervalDays = resetIntervalForTier(weakestTier, settings.resetIntervals);
        dueDate = addStudyDays(dayKey, intervalDays);
        continue;
      }

      if (isEarly && hasEarlyReassessment) {
        const tierDays = resetIntervalForTier(weakestTier, settings.resetIntervals);
        const nextDays: number = overDoubleTarget
          ? (intervalDays ?? resetIntervalForTier("independent_difficulty", settings.resetIntervals))
          : Math.max(intervalDays ?? 0, tierDays);
        intervalDays = nextDays;
        dueDate = addStudyDays(dayKey, nextDays);
        lastWasIndependent = true;
        continue;
      }

      if (dueDate !== null) {
        eligibleReviews += 1;
        retainedCount += 1;
      }
      if (!hasBaseline) {
        hasBaseline = true;
        lastWasIndependent = true;
        intervalDays = overDoubleTarget
          ? settings.resetIntervals.independentWithDifficulty
          : resetIntervalForTier(weakestTier, settings.resetIntervals);
        dueDate = addStudyDays(dayKey, intervalDays);
        continue;
      }


      if (lastWasIndependent && intervalDays !== null) {
        if (!overDoubleTarget) {
          intervalDays = nextProgressionInterval(intervalDays, settings.progressionIntervals);
        }
      } else {
        intervalDays = overDoubleTarget
          ? settings.resetIntervals.independentWithDifficulty
          : resetIntervalForTier(weakestTier, settings.resetIntervals);
      }
      lastWasIndependent = true;
      dueDate = addStudyDays(dayKey, intervalDays);
    }
  }

  return {
    eligibleReviews,
    retainedCount,
    lapsedCount,
    retentionPct: pct(retainedCount, eligibleReviews),
    earlyPracticeCount,
    nonFullSolveCount,
    byMode,
  };
}

function rate(numerator: number, denominator: number) {
  return { numerator, denominator, percent: denominator ? 100 * numerator / denominator : null };
}

function computeReadiness(
  overall: AnalyticsProgressSummary,
  retention: RetentionSummary,
  questions: readonly PracticeQuestion[],
  byQuestion: ReadonlyMap<string, AttemptRecord[]>,
  input: DeriveAnalyticsInput,
  cycle: AnalyticsCycleOption,
) {
  const targets = new Map(input.sessions?.map(s => [s.id, s.settings.targets]));
  let fallbackTargets = 0;
  let firstCount = 0;
  let firstSuccess = 0;
  let timedCount = 0;
  let onTime = 0;
  let missingTime = 0;
  for (const question of questions) {
    const solves = (byQuestion.get(question.id) ?? []).filter(isQualifyingFullSolve);
    if (!solves.length) continue;
    firstCount++;
    if (isIndependentAttempt(solves[0])) firstSuccess++;
    for (const attempt of solves) {
      if (attempt.durationMs === undefined) {
        missingTime++;
        continue;
      }
      timedCount++;
      const saved = attempt.sessionId ? targets.get(attempt.sessionId) : undefined;
      if (!saved) fallbackTargets++;
      const target = (saved ?? DEFAULT_LEARNING_SETTINGS.targets)[question.difficulty];
      if (isIndependentAttempt(attempt) && attempt.durationMs <= target * MINUTE_MS) onTime++;
    }
  }

  let attempted = 0;
  let withinDeadline = 0;
  let untouched = 0;
  for (const mock of input.plannerState.mockHistory ?? []) {
    if (!inCycle(cycle, mock.timingStudyDay, mock.startedAtMs)) continue;
    for (const question of mock.questions) {
      if (!question.attempted) {
        untouched++;
        continue;
      }
      attempted++;
      if (mock.endedAtMs <= mock.deadlineAtMs && question.outcome && isIndependentOutcome(question.outcome)) {
        withinDeadline++;
      }
    }
  }

  const rates = {
    coverage: rate(overall.coveredCount, overall.activeCount),
    first: rate(firstSuccess, firstCount),
    reviews: rate(retention.retainedCount, retention.eligibleReviews),
    timed: rate(onTime, timedCount),
    mocks: rate(withinDeadline, attempted),
  };
  const components = Object.values(rates);
  const score = components.every(r => r.percent !== null)
    ? components.reduce((sum, r) => sum + r.percent!, 0) / components.length
    : null;
  return { ...rates, score, missingTime, fallbackTargets, untouched };
}

function computeMockSummary(plannerState: PlannerState): MockAnalyticsSummary {
  const history = plannerState.mockHistory ?? [];
  let attemptedQuestions = 0;
  let untouchedQuestions = 0;
  let independentCount = 0;
  let assistedOrFailedCount = 0;
  let totalActiveMs = 0;

  for (const entry of history) {
    attemptedQuestions += entry.summary.attemptedCount;
    untouchedQuestions += entry.summary.untouchedCount;
    independentCount += entry.summary.independentCount;
    assistedOrFailedCount += entry.summary.assistedOrFailedCount;
    totalActiveMs += entry.elapsedActiveMs;
  }

  return {
    savedMockCount: history.length,
    attemptedQuestions,
    untouchedQuestions,
    independentCount,
    assistedOrFailedCount,
    totalActiveMinutes: round1(totalActiveMs / MINUTE_MS),
    reviewItemsCount: plannerState.mockReviewItems?.length ?? 0,
  };
}

export function deriveAnalyticsSnapshot(input: DeriveAnalyticsInput): AnalyticsSnapshot {
  const {
    curriculum,
    archivedQuestions,
    questionMetadataById,
    attempts,
    overrides,
    settings,
    plannerState,
    cycleScopeId,
    topicScopeId,
    nowMs,
  } = input;

  const todayKey = studyDayKey(nowMs, settings.studyDay);
  const cycleOptions = resolveAnalyticsCycles(plannerState, settings.studyDay);
  const selectedCycle =
    cycleOptions.find((c) => c.id === cycleScopeId) ?? cycleOptions[0]!;

  const { effective, deleted } = filterAttemptsForCycle(
    attempts,
    selectedCycle,
    settings.studyDay,
  );

  // Derive learning state on the cycle-scoped effective attempts so mastery matches scope.
  const learning = deriveLearningState(curriculum, effective, overrides, settings, nowMs);

  const effectiveByQuestion = new Map<string, AttemptRecord[]>();
  for (const a of effective) {
    const list = effectiveByQuestion.get(a.questionId);
    if (list) list.push(a);
    else effectiveByQuestion.set(a.questionId, [a]);
  }
  const deletedByQuestion = new Map<string, AttemptRecord[]>();
  for (const a of deleted) {
    const list = deletedByQuestion.get(a.questionId);
    if (list) list.push(a);
    else deletedByQuestion.set(a.questionId, [a]);
  }

  // Secondary tags map: topicId -> active questions referencing it as secondary topic
  const secondaryByTopic = new Map<string, PracticeQuestion[]>();
  const activeQuestions: PracticeQuestion[] = [];
  for (const topic of curriculum.topics) {
    for (const subtopic of topic.subtopics) {
      for (const question of subtopic.questions) {
        activeQuestions.push(question);
        const meta = questionMetadataById.get(question.id);
        if (meta?.secondaryTopicIds) {
          for (const secTopicId of meta.secondaryTopicIds) {
            if (secTopicId === question.topicId) continue;
            const list = secondaryByTopic.get(secTopicId);
            if (list) list.push(question);
            else secondaryByTopic.set(secTopicId, [question]);
          }
        }
      }
    }
  }

  const archivedByTopic = new Map<string, PracticeQuestion[]>();
  for (const q of archivedQuestions) {
    const list = archivedByTopic.get(q.topicId);
    if (list) list.push(q);
    else archivedByTopic.set(q.topicId, [q]);
  }

  const byTopic: TopicAnalyticsRow[] = curriculum.topics.map((topic) => {
    const topicQuestions: PracticeQuestion[] = [];
    for (const subtopic of topic.subtopics) {
      topicQuestions.push(...subtopic.questions);
    }
    let coveredCount = 0;
    let everIndependentCount = 0;
    let masteredCount = 0;
    let weakenedCount = 0;
    let dueCount = 0;
    let weakEventCount = 0;
    let effectiveAttemptCount = 0;
    let deletedAttemptCount = 0;

    for (const q of topicQuestions) {
      const qAttempts = effectiveByQuestion.get(q.id) ?? [];
      const qDeleted = deletedByQuestion.get(q.id) ?? [];
      effectiveAttemptCount += qAttempts.length;
      deletedAttemptCount += qDeleted.length;
      if (qAttempts.length > 0) coveredCount += 1;
      if (qAttempts.some(isIndependentAttempt)) everIndependentCount += 1;

      const lState = learning.byQuestion.get(q.id);
      if (lState) {
        if (lState.masteryState === "mastered") masteredCount += 1;
        if (lState.masteryState === "weakened") weakenedCount += 1;
        if (lState.isDue) dueCount += 1;
        weakEventCount += lState.weakEventCount;
      }
    }

    const activeCount = topicQuestions.length;
    const archivedCount = archivedByTopic.get(topic.id)?.length ?? 0;

    return {
      topicId: topic.id,
      topicNumber: topic.number,
      title: topic.title,
      region: topic.region,
      activeCount,
      archivedCount,
      coveredCount,
      everIndependentCount,
      masteredCount,
      weakenedCount,
      dueCount,
      coveragePct: pct(coveredCount, activeCount),
      independentPct: pct(everIndependentCount, activeCount),
      masteryPct: pct(masteredCount, activeCount),
      effectiveAttemptCount,
      deletedAttemptCount,
      secondaryTaggedCount: secondaryByTopic.get(topic.id)?.length ?? 0,
      weakEventCount,
    };
  });

  const validTopic =
    topicScopeId !== "all"
      ? (curriculum.topics.find((t) => t.id === topicScopeId) ?? null)
      : null;
  const resolvedTopicScopeId = validTopic ? validTopic.id : "all";

  const scopedQuestions = validTopic
    ? validTopic.subtopics.flatMap((s) => s.questions)
    : activeQuestions;
  const scopedQuestionIds = new Set(scopedQuestions.map((q) => q.id));

  const scopedEffectiveAttempts = effective.filter((a) => scopedQuestionIds.has(a.questionId));
  const scopedDeletedAttempts = deleted.filter((a) => scopedQuestionIds.has(a.questionId));
  const scopedArchived = validTopic ? (archivedByTopic.get(validTopic.id) ?? []) : [...archivedQuestions];

  let overallCovered = 0;
  let overallIndependent = 0;
  let overallMastered = 0;
  let overallWeakened = 0;
  let overallDue = 0;
  for (const q of scopedQuestions) {
    const qAttempts = effectiveByQuestion.get(q.id) ?? [];
    if (qAttempts.length > 0) overallCovered += 1;
    if (qAttempts.some(isIndependentAttempt)) overallIndependent += 1;
    const lState = learning.byQuestion.get(q.id);
    if (lState) {
      if (lState.masteryState === "mastered") overallMastered += 1;
      if (lState.masteryState === "weakened") overallWeakened += 1;
      if (lState.isDue) overallDue += 1;
    }
  }

  const overall: AnalyticsProgressSummary = {
    activeCount: scopedQuestions.length,
    archivedCount: scopedArchived.length,
    coveredCount: overallCovered,
    everIndependentCount: overallIndependent,
    masteredCount: overallMastered,
    weakenedCount: overallWeakened,
    dueCount: overallDue,
    coveragePct: pct(overallCovered, scopedQuestions.length),
    independentPct: pct(overallIndependent, scopedQuestions.length),
    masteryPct: pct(overallMastered, scopedQuestions.length),
    effectiveAttemptCount: scopedEffectiveAttempts.length,
    deletedAttemptCount: scopedDeletedAttempts.length,
  };

  const drillQuestions: AnalyticsQuestionDrillRow[] = scopedQuestions.map((question) => {
    const qEff = effectiveByQuestion.get(question.id) ?? [];
    const qDel = deletedByQuestion.get(question.id) ?? [];
    return {
      question,
      membership: "primary",
      covered: qEff.length > 0,
      everIndependent: qEff.some(isIndependentAttempt),
      learningState: learning.byQuestion.get(question.id)!,
      effectiveAttempts: [...qEff].reverse(),
      deletedAttempts: [...qDel].reverse(),
    };
  });

  if (validTopic) {
    const secondary = secondaryByTopic.get(validTopic.id) ?? [];
    for (const question of secondary) {
      const qEff = effectiveByQuestion.get(question.id) ?? [];
      const qDel = deletedByQuestion.get(question.id) ?? [];
      drillQuestions.push({
        question,
        membership: "secondary",
        covered: qEff.length > 0,
        everIndependent: qEff.some(isIndependentAttempt),
        learningState: learning.byQuestion.get(question.id)!,
        effectiveAttempts: [...qEff].reverse(),
        deletedAttempts: [...qDel].reverse(),
      });
    }
  }

  const retention = computeRetentionSummary(scopedQuestions, effectiveByQuestion, settings, overrides);
  return {
    todayKey,
    cycleOptions,
    selectedCycle,
    topicScopeId: resolvedTopicScopeId,
    overall,
    byTopic,
    solveTimesByDifficulty: {
      Easy: computeDifficultyStats("Easy", scopedQuestions, effectiveByQuestion, settings),
      Medium: computeDifficultyStats("Medium", scopedQuestions, effectiveByQuestion, settings),
      Hard: computeDifficultyStats("Hard", scopedQuestions, effectiveByQuestion, settings),
    },
    helpUsage: computeHelpUsage(scopedEffectiveAttempts),
    mistakeTags: computeMistakeTags(scopedEffectiveAttempts),
    retention,
    readiness: computeReadiness(overall, retention, scopedQuestions, effectiveByQuestion, input, selectedCycle),
    mockSummary: computeMockSummary(plannerState),
    drillDown: {
      topicId: validTopic ? validTopic.id : null,
      topicTitle: validTopic ? validTopic.title : "All topics",
      questions: drillQuestions,
      archivedInScope: scopedArchived,
    },
  };
}
