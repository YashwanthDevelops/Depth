import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";

export type AttemptOutcome =
  | "could_not_solve"
  | "solved_with_help"
  | "independent_with_difficulty"
  | "confident_and_optimal";

export interface AttemptOutcomeMeta {
  id: AttemptOutcome;
  label: string;
  shortLabel: string;
  independent: boolean;
}

export const ATTEMPT_OUTCOMES: readonly AttemptOutcomeMeta[] = [
  {
    id: "could_not_solve",
    label: "Could not solve",
    shortLabel: "Could not solve",
    independent: false,
  },
  {
    id: "solved_with_help",
    label: "Solved with help",
    shortLabel: "Solved with help",
    independent: false,
  },
  {
    id: "independent_with_difficulty",
    label: "Independent with difficulty",
    shortLabel: "Independent (difficulty)",
    independent: true,
  },
  {
    id: "confident_and_optimal",
    label: "Confident and optimal",
    shortLabel: "Confident & optimal",
    independent: true,
  },
] as const;

const OUTCOME_BY_ID: ReadonlyMap<AttemptOutcome, AttemptOutcomeMeta> = new Map(
  ATTEMPT_OUTCOMES.map((meta) => [meta.id, meta]),
);

const VALID_OUTCOMES: ReadonlySet<string> = new Set<AttemptOutcome>(
  ATTEMPT_OUTCOMES.map((meta) => meta.id),
);

export type RevisionMode =
  | "full_solve"
  | "recall"
  | "dry_run"
  | "reconstruction"
  | "notes_review";

export const REVISION_MODES: readonly {
  id: RevisionMode;
  label: string;
  earnsMastery: boolean;
}[] = [
  { id: "full_solve", label: "Full solve", earnsMastery: true },
  { id: "recall", label: "Recall", earnsMastery: false },
  { id: "dry_run", label: "Dry run", earnsMastery: false },
  { id: "reconstruction", label: "Reconstruction", earnsMastery: false },
  { id: "notes_review", label: "Notes review", earnsMastery: false },
] as const;

const VALID_REVISION_MODES: ReadonlySet<string> = new Set<RevisionMode>(
  REVISION_MODES.map((m) => m.id),
);

export function isRevisionMode(value: unknown): value is RevisionMode {
  return typeof value === "string" && VALID_REVISION_MODES.has(value);
}

export interface AttemptDetails {
  assistance?: number;
  tags?: string[];
  note?: string;
  reflection?: string;
  gaveUp?: boolean;
  mode?: RevisionMode;
  earlyReassessment?: boolean;
  blindMode?: boolean;
  revealedCues?: string[];
}

export interface AttemptRecord extends AttemptDetails {
  sessionId?: string;
  durationMs?: number;
  editedAt?: string;
  deletedAt?: string;
  id: string;
  questionId: string;
  leetcodeId: number;
  outcome: AttemptOutcome;
  recordedAt: string;
}

export interface QuestionProgress {
  attemptCount: number;
  covered: boolean;
  independent: boolean;
  latestAttempt: AttemptRecord | null;
}

export interface ProgressCounts {
  totalCount: number;
  coveredCount: number;
  independentCount: number;
  priorReviewCount: number;
}

export interface CurriculumProgress {
  overall: ProgressCounts;
  byTopic: ReadonlyMap<string, ProgressCounts>;
  bySubtopic: ReadonlyMap<string, ProgressCounts>;
  byQuestion: ReadonlyMap<string, QuestionProgress>;
}

export const EMPTY_QUESTION_PROGRESS: QuestionProgress = {
  attemptCount: 0,
  covered: false,
  independent: false,
  latestAttempt: null,
};

export function createEmptyProgressCounts(
  totalCount: number,
  priorReviewCount: number,
): ProgressCounts {
  return {
    totalCount,
    coveredCount: 0,
    independentCount: 0,
    priorReviewCount,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isAttemptOutcome(value: unknown): value is AttemptOutcome {
  return typeof value === "string" && VALID_OUTCOMES.has(value);
}

export function isIndependentOutcome(outcome: AttemptOutcome): boolean {
  return getAttemptOutcomeMeta(outcome).independent;
}

export function getAttemptOutcomeMeta(outcome: AttemptOutcome): AttemptOutcomeMeta {
  return OUTCOME_BY_ID.get(outcome) ?? ATTEMPT_OUTCOMES[0];
}

export function createAttemptRecord(
  question: Pick<PracticeQuestion, "id" | "leetcodeId">,
  outcome: AttemptOutcome,
  recordedAt: string,
  id: string,
): AttemptRecord {
  return {
    id,
    questionId: question.id,
    leetcodeId: question.leetcodeId,
    outcome,
    recordedAt,
  };
}

export function sanitizeAttemptRecord(value: unknown): AttemptRecord | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, questionId, leetcodeId, outcome, recordedAt } = value;
  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    typeof leetcodeId !== "number" ||
    !Number.isInteger(leetcodeId) ||
    leetcodeId <= 0 ||
    questionId !== `lc-${leetcodeId}` ||
    !isAttemptOutcome(outcome) ||
    typeof recordedAt !== "string" ||
    recordedAt.trim().length === 0 ||
    Number.isNaN(Date.parse(recordedAt))
  ) {
    return null;
  }

  const details = sanitizeDetails(value);
  const hasSession =
    typeof value.sessionId === "string" &&
    value.sessionId.length > 0 &&
    typeof value.durationMs === "number" &&
    Number.isFinite(value.durationMs) &&
    value.durationMs >= 0;
  const hasStandaloneDuration =
    !hasSession &&
    typeof value.durationMs === "number" &&
    Number.isFinite(value.durationMs) &&
    value.durationMs >= 0;
  const editedAt =
    typeof value.editedAt === "string" && !Number.isNaN(Date.parse(value.editedAt))
      ? value.editedAt
      : undefined;
  const deletedAt =
    typeof value.deletedAt === "string" && !Number.isNaN(Date.parse(value.deletedAt))
      ? value.deletedAt
      : undefined;

  return {
    ...(hasSession
      ? { sessionId: value.sessionId as string, durationMs: value.durationMs as number }
      : hasStandaloneDuration
        ? { durationMs: value.durationMs as number }
        : {}),
    ...details,
    ...(editedAt ? { editedAt } : {}),
    ...(deletedAt ? { deletedAt } : {}),
    id,
    questionId,
    leetcodeId,
    outcome,
    recordedAt,
  };
}

function sanitizeDetails(value: Record<string, unknown>): AttemptDetails {
  const details: AttemptDetails = {};
  if (typeof value.assistance === "number" && Number.isInteger(value.assistance) && value.assistance >= 0 && value.assistance <= 4) {
    details.assistance = value.assistance;
  }
  if (Array.isArray(value.tags)) details.tags = value.tags.filter((tag): tag is string => typeof tag === "string");
  if (typeof value.note === "string") details.note = value.note;
  if (typeof value.reflection === "string") details.reflection = value.reflection;
  if (typeof value.gaveUp === "boolean") details.gaveUp = value.gaveUp;
  if (isRevisionMode(value.mode)) details.mode = value.mode;
  if (typeof value.earlyReassessment === "boolean") details.earlyReassessment = value.earlyReassessment;
  if (typeof value.blindMode === "boolean") details.blindMode = value.blindMode;
  if (Array.isArray(value.revealedCues)) {
    details.revealedCues = value.revealedCues.filter((c): c is string => typeof c === "string");
  }
  return details;
}

function compareAttemptsChronologically(a: AttemptRecord, b: AttemptRecord): number {
  const timeDiff = Date.parse(a.recordedAt) - Date.parse(b.recordedAt);
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export function sanitizeAttemptRecords(rawRecords: readonly unknown[]): AttemptRecord[] {
  const deduped = new Map<string, AttemptRecord>();
  for (const raw of rawRecords) {
    const sanitized = sanitizeAttemptRecord(raw);
    if (sanitized) {
      deduped.set(sanitized.id, sanitized);
    }
  }
  return Array.from(deduped.values()).sort(compareAttemptsChronologically);
}

/**
 * Merges canonical stored attempts with session snapshots so edits and
 * soft-deletes in the attempts store override original session snapshots.
 */
export function mergeCanonicalAttempts(
  storedAttempts: readonly AttemptRecord[],
  sessionAttempts: readonly AttemptRecord[],
): AttemptRecord[] {
  const byId = new Map<string, AttemptRecord>();
  for (const raw of sessionAttempts) {
    const clean = sanitizeAttemptRecord(raw);
    if (clean) byId.set(clean.id, clean);
  }
  for (const raw of storedAttempts) {
    const clean = sanitizeAttemptRecord(raw);
    if (clean) byId.set(clean.id, clean);
  }
  return Array.from(byId.values()).sort(compareAttemptsChronologically);
}

export function deriveCurriculumProgress(
  curriculum: PracticeCurriculum,
  attempts: readonly AttemptRecord[],
): CurriculumProgress & { byDifficulty: Record<Difficulty, ProgressCounts> } {
  const orderedAttempts = sanitizeAttemptRecords(attempts).filter((a) => !a.deletedAt);
  const attemptsByQuestion = new Map<string, AttemptRecord[]>();

  for (const attempt of orderedAttempts) {
    const list = attemptsByQuestion.get(attempt.questionId);
    if (list) {
      list.push(attempt);
    } else {
      attemptsByQuestion.set(attempt.questionId, [attempt]);
    }
  }

  const byQuestion = new Map<string, QuestionProgress>();
  const bySubtopic = new Map<string, ProgressCounts>();
  const byTopic = new Map<string, ProgressCounts>();

  const byDifficulty = {
    Easy: createEmptyProgressCounts(0, 0),
    Medium: createEmptyProgressCounts(0, 0),
    Hard: createEmptyProgressCounts(0, 0),
  };
  let overallCovered = 0;
  let overallIndependent = 0;

  for (const topic of curriculum.topics) {
    let topicCovered = 0;
    let topicIndependent = 0;

    for (const subtopic of topic.subtopics) {
      let subtopicCovered = 0;
      let subtopicIndependent = 0;
      let subtopicPrior = 0;

      for (const question of subtopic.questions) {
        const difficulty = byDifficulty[question.difficulty];
        difficulty.totalCount += 1;
        if (question.priorReview) {
          difficulty.priorReviewCount += 1;
          subtopicPrior += 1;
        }

        const questionAttempts = attemptsByQuestion.get(question.id);
        if (!questionAttempts || questionAttempts.length === 0) {
          byQuestion.set(question.id, EMPTY_QUESTION_PROGRESS);
          continue;
        }

        const covered = true;
        const independent = questionAttempts.some(
          (record) =>
            (!record.mode || record.mode === "full_solve") &&
            isIndependentOutcome(record.outcome) &&
            (record.assistance === undefined || record.assistance === 0) &&
            !record.gaveUp,
        );
        const latestAttempt = questionAttempts[questionAttempts.length - 1] ?? null;

        byQuestion.set(question.id, {
          attemptCount: questionAttempts.length,
          covered,
          independent,
          latestAttempt,
        });

        difficulty.coveredCount += 1;
        subtopicCovered += 1;
        if (independent) {
          difficulty.independentCount += 1;
          subtopicIndependent += 1;
        }
      }

      bySubtopic.set(subtopic.id, {
        totalCount: subtopic.questions.length,
        coveredCount: subtopicCovered,
        independentCount: subtopicIndependent,
        priorReviewCount: subtopicPrior,
      });

      topicCovered += subtopicCovered;
      topicIndependent += subtopicIndependent;
    }

    byTopic.set(topic.id, {
      totalCount: topic.questionCount,
      coveredCount: topicCovered,
      independentCount: topicIndependent,
      priorReviewCount: topic.priorReviewCount,
    });

    overallCovered += topicCovered;
    overallIndependent += topicIndependent;
  }

  return {
    overall: {
      totalCount: curriculum.questionCount,
      coveredCount: overallCovered,
      independentCount: overallIndependent,
      priorReviewCount: curriculum.priorReviewCount,
    },
    byDifficulty,
    byTopic,
    bySubtopic,
    byQuestion,
  };
}
