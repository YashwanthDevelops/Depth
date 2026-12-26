import {
  isAttemptOutcome,
  isIndependentOutcome,
  type AttemptOutcome,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  deriveQuestionLearningState,
  type LearningSettings,
  type QuestionLearningState,
} from "@/lib/learning/spaced-repetition";
import { studyDayKey } from "@/lib/learning/study-day";
import type { MockSession, MockSubmissionOutcome } from "./mock-session";

export interface MockAssessmentQuestionDraft {
  itemId: string;
  attempted: boolean;
  outcome: AttemptOutcome | null;
  note: string;
}

export interface MockAssessmentDraft {
  submissionId: string;
  sessionId: string;
  slotId: string;
  pairId: string;
  pairOrder: number;
  label: string;
  startedAtMs: number;
  updatedAtMs: number;
  pairNote: string;
  questions: Record<string, MockAssessmentQuestionDraft>;
}

export interface MockAssessmentQuestionResult {
  itemId: string;
  label: string;
  attempted: boolean;
  markedDone: boolean;
  activeMs: number;
  firstWorkedAtMs: number | null;
  lastWorkedAtMs: number | null;
  outcome: AttemptOutcome | null;
  note: string;
  releasedToRevision: boolean;
}

export type MockPairOutcome = "completed" | "partial" | "untouched";

export interface MockAssessmentSummary {
  attemptedCount: number;
  untouchedCount: number;
  independentCount: number;
  assistedOrFailedCount: number;
  pairOutcome: MockPairOutcome;
}

export interface MockHistoryEntry {
  id: string;
  submissionId: string;
  sessionId: string;
  slotId: string;
  pairId: string;
  pairOrder: number;
  label: string;
  deadlineOutcome: MockSubmissionOutcome;
  startedAtMs: number;
  deadlineAtMs: number;
  endedAtMs: number;
  durationMinutes: number;
  elapsedActiveMs: number;
  totalQuestionActiveMs: number;
  totalPausedMs: number;
  timingStudyDay: string;
  savedAtMs: number;
  pairNote: string;
  questions: [MockAssessmentQuestionResult, MockAssessmentQuestionResult];
  summary: MockAssessmentSummary;
}

export interface MockFollowUpReview {
  id: string;
  source: "ordinary_review";
  outcome: AttemptOutcome;
  recordedAtMs: number;
  note: string;
}

export interface MockReviewItem {
  id: string;
  historyId: string;
  submissionId: string;
  sessionId: string;
  slotId: string;
  pairId: string;
  pairOrder: number;
  mockLabel: string;
  itemId: string;
  label: string;
  prompt: string;
  releasedAtMs: number;
  initialDeadlineOutcome: MockSubmissionOutcome;
  initialActiveMs: number;
  initialOutcome: AttemptOutcome;
  initialNote: string;
  reviews: MockFollowUpReview[];
}

export interface DerivedMockReviewState {
  dueDate: string | null;
  intervalDays: number | null;
  overdueDays: number;
  isDue: boolean;
  isOverdue: boolean;
  lastOutcome: AttemptOutcome;
  followUpCount: number;
  explanation: string;
  learningState: QuestionLearningState;
}

export type SaveMockAssessmentResult =
  | {
      ok: true;
      alreadySaved: boolean;
      entry: MockHistoryEntry;
      history: MockHistoryEntry[];
      reviewItems: MockReviewItem[];
      releasedItemIds: string[];
    }
  | {
      ok: false;
      reason: "not-assessable" | "missing-outcomes";
      message: string;
    };

export function canAssessMockSession(session: MockSession): boolean {
  return (
    (session.status === "submitted" || session.status === "expired") &&
    session.submission !== null
  );
}

export function createOrResumeAssessmentDraft(
  session: MockSession,
  existingDraft: MockAssessmentDraft | undefined,
  nowMs: number,
): MockAssessmentDraft {
  const submission = session.submission;
  const submissionId = submission?.submissionId ?? `sub-${session.id}`;
  if (existingDraft && existingDraft.submissionId === submissionId) {
    return existingDraft;
  }
  const questions: Record<string, MockAssessmentQuestionDraft> = {};
  const evidence = submission?.questions ?? session.questions;
  for (const q of evidence) {
    questions[q.itemId] = {
      itemId: q.itemId,
      attempted: q.attempted,
      outcome: null,
      note: "",
    };
  }
  return {
    submissionId,
    sessionId: session.id,
    slotId: session.slotId,
    pairId: session.pairId,
    pairOrder: session.pairOrder,
    label: session.label,
    startedAtMs: nowMs,
    updatedAtMs: nowMs,
    pairNote: "",
    questions,
  };
}

export function updateAssessmentDraftQuestion(
  draft: MockAssessmentDraft,
  session: MockSession,
  itemId: string,
  patch: { outcome?: AttemptOutcome | null; note?: string },
  nowMs: number,
): MockAssessmentDraft {
  const evidence = (session.submission?.questions ?? session.questions).find(
    (q) => q.itemId === itemId,
  );
  // Untouched questions must remain untouched; never record outcomes or notes on them.
  if (!evidence || !evidence.attempted) {
    return draft;
  }
  const current = draft.questions[itemId] ?? {
    itemId,
    attempted: true,
    outcome: null,
    note: "",
  };
  return {
    ...draft,
    updatedAtMs: nowMs,
    questions: {
      ...draft.questions,
      [itemId]: {
        ...current,
        attempted: true,
        outcome: patch.outcome !== undefined ? patch.outcome : current.outcome,
        note: patch.note !== undefined ? patch.note.slice(0, 4000) : current.note,
      },
    },
  };
}

export function updateAssessmentDraftPairNote(
  draft: MockAssessmentDraft,
  pairNote: string,
  nowMs: number,
): MockAssessmentDraft {
  return {
    ...draft,
    updatedAtMs: nowMs,
    pairNote: pairNote.slice(0, 4000),
  };
}

export function canSaveAssessmentDraft(
  session: MockSession,
  draft: MockAssessmentDraft | undefined,
): boolean {
  if (!canAssessMockSession(session) || !draft) return false;
  if (draft.submissionId !== session.submission!.submissionId) return false;
  for (const q of session.submission!.questions) {
    if (!q.attempted) continue;
    const qDraft = draft.questions[q.itemId];
    if (!qDraft || !qDraft.outcome) return false;
  }
  return true;
}

export function saveMockAssessment(input: {
  session: MockSession;
  draft: MockAssessmentDraft | undefined;
  existingHistory: readonly MockHistoryEntry[];
  existingReviewItems: readonly MockReviewItem[];
  settings: LearningSettings;
  nowMs: number;
}): SaveMockAssessmentResult {
  const { session, draft, existingHistory, existingReviewItems, settings, nowMs } = input;
  if (!canAssessMockSession(session)) {
    return {
      ok: false,
      reason: "not-assessable",
      message: "Self-assessment is only available after submission or deadline expiry.",
    };
  }
  const submission = session.submission!;

  // Idempotent: reopening or retrying save returns the existing entry without duplicating.
  const existingEntry = existingHistory.find(
    (entry) => entry.submissionId === submission.submissionId,
  );
  if (existingEntry) {
    return {
      ok: true,
      alreadySaved: true,
      entry: existingEntry,
      history: [...existingHistory],
      reviewItems: [...existingReviewItems],
      releasedItemIds: existingEntry.questions
        .filter((q) => q.releasedToRevision)
        .map((q) => q.itemId),
    };
  }

  if (!draft || !canSaveAssessmentDraft(session, draft)) {
    return {
      ok: false,
      reason: "missing-outcomes",
      message: "Record an outcome for every attempted question before saving.",
    };
  }

  const historyId = `history-${submission.submissionId}`;
  const timingStudyDay = studyDayKey(submission.endedAtMs, settings.studyDay);

  let attemptedCount = 0;
  let untouchedCount = 0;
  let independentCount = 0;
  let assistedOrFailedCount = 0;

  const newReviewItems: MockReviewItem[] = [];
  const existingReviewIds = new Set(existingReviewItems.map((item) => item.id));
  const releasedItemIds: string[] = [];

  const results = submission.questions.map((evidence): MockAssessmentQuestionResult => {
    if (!evidence.attempted) {
      untouchedCount += 1;
      return {
        itemId: evidence.itemId,
        label: evidence.label,
        attempted: false,
        markedDone: evidence.markedDone,
        activeMs: evidence.activeMs,
        firstWorkedAtMs: evidence.firstWorkedAtMs,
        lastWorkedAtMs: evidence.lastWorkedAtMs,
        outcome: null,
        note: "",
        releasedToRevision: false,
      };
    }

    attemptedCount += 1;
    const qDraft = draft.questions[evidence.itemId]!;
    const outcome = qDraft.outcome!;
    const note = qDraft.note.trim();

    if (isIndependentOutcome(outcome)) {
      independentCount += 1;
    } else {
      assistedOrFailedCount += 1;
    }

    const reviewId = `mock-review-${submission.submissionId}-${evidence.itemId}`;
    releasedItemIds.push(evidence.itemId);

    if (!existingReviewIds.has(reviewId)) {
      const fullQuestion = session.questions.find((q) => q.itemId === evidence.itemId);
      newReviewItems.push({
        id: reviewId,
        historyId,
        submissionId: submission.submissionId,
        sessionId: session.id,
        slotId: session.slotId,
        pairId: session.pairId,
        pairOrder: session.pairOrder,
        mockLabel: session.label,
        itemId: evidence.itemId,
        label: evidence.label,
        // Only copy the prompt for attempted questions; untouched prompts remain concealed.
        prompt: fullQuestion?.prompt ?? "",
        releasedAtMs: submission.endedAtMs,
        initialDeadlineOutcome: submission.outcome,
        initialActiveMs: evidence.activeMs,
        initialOutcome: outcome,
        initialNote: note,
        reviews: [],
      });
    }

    return {
      itemId: evidence.itemId,
      label: evidence.label,
      attempted: true,
      markedDone: evidence.markedDone,
      activeMs: evidence.activeMs,
      firstWorkedAtMs: evidence.firstWorkedAtMs,
      lastWorkedAtMs: evidence.lastWorkedAtMs,
      outcome,
      note,
      releasedToRevision: true,
    };
  }) as [MockAssessmentQuestionResult, MockAssessmentQuestionResult];

  const pairOutcome: MockPairOutcome =
    attemptedCount === 0
      ? "untouched"
      : untouchedCount === 0
        ? "completed"
        : "partial";

  const entry: MockHistoryEntry = {
    id: historyId,
    submissionId: submission.submissionId,
    sessionId: session.id,
    slotId: session.slotId,
    pairId: session.pairId,
    pairOrder: session.pairOrder,
    label: session.label,
    deadlineOutcome: submission.outcome,
    startedAtMs: submission.startedAtMs,
    deadlineAtMs: submission.deadlineAtMs,
    endedAtMs: submission.endedAtMs,
    durationMinutes: submission.durationMinutes,
    elapsedActiveMs: submission.elapsedActiveMs,
    totalQuestionActiveMs: submission.totalQuestionActiveMs,
    totalPausedMs: submission.totalPausedMs,
    timingStudyDay,
    savedAtMs: nowMs,
    pairNote: draft.pairNote.trim(),
    questions: results,
    summary: {
      attemptedCount,
      untouchedCount,
      independentCount,
      assistedOrFailedCount,
      pairOutcome,
    },
  };

  return {
    ok: true,
    alreadySaved: false,
    entry,
    history: [...existingHistory, entry],
    reviewItems: [...existingReviewItems, ...newReviewItems],
    releasedItemIds,
  };
}

export function recordMockFollowUpReview(input: {
  reviewItems: readonly MockReviewItem[];
  reviewItemId: string;
  outcome: AttemptOutcome;
  note?: string;
  nowMs: number;
  reviewId?: string;
}): MockReviewItem[] {
  const { reviewItems, reviewItemId, outcome, note, nowMs } = input;
  return reviewItems.map((item) => {
    if (item.id !== reviewItemId) return item;
    const reviewId =
      input.reviewId ?? `mock-followup-${reviewItemId}-${nowMs}-${item.reviews.length + 1}`;
    if (item.reviews.some((r) => r.id === reviewId)) return item;
    const nextReview: MockFollowUpReview = {
      id: reviewId,
      source: "ordinary_review",
      outcome,
      recordedAtMs: nowMs,
      note: (note ?? "").trim().slice(0, 4000),
    };
    return {
      ...item,
      reviews: [...item.reviews, nextReview],
    };
  });
}

function syntheticSchedulingId(item: MockReviewItem): number {
  const suffix = item.itemId.endsWith("-b") ? 2 : 1;
  return 900_000 + Math.max(1, item.pairOrder) * 10 + suffix;
}

export function deriveMockReviewState(
  item: MockReviewItem,
  settings: LearningSettings,
  todayKey: string,
): DerivedMockReviewState {
  const leetcodeId = syntheticSchedulingId(item);
  const questionId = `lc-${leetcodeId}`;

  const syntheticAttempts: AttemptRecord[] = [
    {
      id: `init-${item.id}`,
      questionId,
      leetcodeId,
      outcome: item.initialOutcome,
      recordedAt: new Date(item.releasedAtMs).toISOString(),
      durationMs: item.initialActiveMs,
      mode: "full_solve",
    },
    ...item.reviews.map((review) => ({
      id: review.id,
      questionId,
      leetcodeId,
      outcome: review.outcome,
      recordedAt: new Date(review.recordedAtMs).toISOString(),
      mode: "full_solve" as const,
    })),
  ];

  const learningState = deriveQuestionLearningState(
    { id: questionId, difficulty: "Medium" },
    syntheticAttempts,
    undefined,
    settings,
    todayKey,
  );

  const lastOutcome =
    item.reviews.length > 0
      ? item.reviews[item.reviews.length - 1]!.outcome
      : item.initialOutcome;

  return {
    dueDate: learningState.dueDate,
    intervalDays: learningState.intervalDays,
    overdueDays: learningState.overdueDays,
    isDue: learningState.isDue,
    isOverdue: learningState.isOverdue,
    lastOutcome,
    followUpCount: item.reviews.length,
    explanation: learningState.explanation,
    learningState,
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function finiteNonNeg(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
}

export function sanitizeMockAssessmentDraft(raw: unknown): MockAssessmentDraft | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.submissionId !== "string" ||
    typeof raw.sessionId !== "string" ||
    typeof raw.slotId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    !isObj(raw.questions)
  ) {
    return null;
  }
  const questions: Record<string, MockAssessmentQuestionDraft> = {};
  for (const [key, value] of Object.entries(raw.questions)) {
    if (!isObj(value) || typeof value.itemId !== "string") continue;
    const outcome = isAttemptOutcome(value.outcome) ? value.outcome : null;
    questions[key] = {
      itemId: value.itemId,
      attempted: Boolean(value.attempted),
      outcome: Boolean(value.attempted) ? outcome : null,
      note:
        Boolean(value.attempted) && typeof value.note === "string"
          ? value.note.slice(0, 4000)
          : "",
    };
  }
  return {
    submissionId: raw.submissionId,
    sessionId: raw.sessionId,
    slotId: raw.slotId,
    pairId: raw.pairId,
    pairOrder: Math.round(raw.pairOrder),
    label: raw.label.slice(0, 60),
    startedAtMs: finiteNonNeg(raw.startedAtMs, 0),
    updatedAtMs: finiteNonNeg(raw.updatedAtMs, 0),
    pairNote: typeof raw.pairNote === "string" ? raw.pairNote.slice(0, 4000) : "",
    questions,
  };
}

function sanitizeQuestionResult(raw: unknown): MockAssessmentQuestionResult | null {
  if (!isObj(raw)) return null;
  if (typeof raw.itemId !== "string" || typeof raw.label !== "string") return null;
  const attempted = Boolean(raw.attempted);
  const outcome = attempted && isAttemptOutcome(raw.outcome) ? raw.outcome : null;
  return {
    itemId: raw.itemId,
    label: raw.label.slice(0, 120),
    attempted,
    markedDone: Boolean(raw.markedDone),
    activeMs: finiteNonNeg(raw.activeMs, 0),
    firstWorkedAtMs:
      typeof raw.firstWorkedAtMs === "number" && Number.isFinite(raw.firstWorkedAtMs)
        ? raw.firstWorkedAtMs
        : null,
    lastWorkedAtMs:
      typeof raw.lastWorkedAtMs === "number" && Number.isFinite(raw.lastWorkedAtMs)
        ? raw.lastWorkedAtMs
        : null,
    outcome,
    note: attempted && typeof raw.note === "string" ? raw.note.slice(0, 4000) : "",
    releasedToRevision: attempted && Boolean(raw.releasedToRevision),
  };
}

export function sanitizeMockHistoryEntry(raw: unknown): MockHistoryEntry | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.submissionId !== "string" ||
    typeof raw.sessionId !== "string" ||
    typeof raw.slotId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    typeof raw.timingStudyDay !== "string" ||
    !Array.isArray(raw.questions) ||
    raw.questions.length !== 2 ||
    !isObj(raw.summary)
  ) {
    return null;
  }
  const q0 = sanitizeQuestionResult(raw.questions[0]);
  const q1 = sanitizeQuestionResult(raw.questions[1]);
  if (!q0 || !q1) return null;
  const deadlineOutcome: MockSubmissionOutcome =
    raw.deadlineOutcome === "expired" ? "expired" : "submitted";
  const pairOutcome: MockPairOutcome =
    raw.summary.pairOutcome === "completed" ||
    raw.summary.pairOutcome === "partial" ||
    raw.summary.pairOutcome === "untouched"
      ? raw.summary.pairOutcome
      : "untouched";

  return {
    id: raw.id,
    submissionId: raw.submissionId,
    sessionId: raw.sessionId,
    slotId: raw.slotId,
    pairId: raw.pairId,
    pairOrder: Math.round(raw.pairOrder),
    label: raw.label.slice(0, 60),
    deadlineOutcome,
    startedAtMs: finiteNonNeg(raw.startedAtMs, 0),
    deadlineAtMs: finiteNonNeg(raw.deadlineAtMs, 0),
    endedAtMs: finiteNonNeg(raw.endedAtMs, 0),
    durationMinutes: finiteNonNeg(raw.durationMinutes, 60),
    elapsedActiveMs: finiteNonNeg(raw.elapsedActiveMs, 0),
    totalQuestionActiveMs: finiteNonNeg(raw.totalQuestionActiveMs, 0),
    totalPausedMs: finiteNonNeg(raw.totalPausedMs, 0),
    timingStudyDay: raw.timingStudyDay,
    savedAtMs: finiteNonNeg(raw.savedAtMs, 0),
    pairNote: typeof raw.pairNote === "string" ? raw.pairNote.slice(0, 4000) : "",
    questions: [q0, q1],
    summary: {
      attemptedCount: finiteNonNeg(raw.summary.attemptedCount, 0),
      untouchedCount: finiteNonNeg(raw.summary.untouchedCount, 0),
      independentCount: finiteNonNeg(raw.summary.independentCount, 0),
      assistedOrFailedCount: finiteNonNeg(raw.summary.assistedOrFailedCount, 0),
      pairOutcome,
    },
  };
}

export function sanitizeMockReviewItem(raw: unknown): MockReviewItem | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.historyId !== "string" ||
    typeof raw.submissionId !== "string" ||
    typeof raw.sessionId !== "string" ||
    typeof raw.slotId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.mockLabel !== "string" ||
    typeof raw.itemId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    !isAttemptOutcome(raw.initialOutcome)
  ) {
    return null;
  }
  const reviews: MockFollowUpReview[] = Array.isArray(raw.reviews)
    ? raw.reviews
        .map((r): MockFollowUpReview | null => {
          if (!isObj(r) || typeof r.id !== "string" || !isAttemptOutcome(r.outcome)) {
            return null;
          }
          return {
            id: r.id,
            source: "ordinary_review",
            outcome: r.outcome,
            recordedAtMs: finiteNonNeg(r.recordedAtMs, 0),
            note: typeof r.note === "string" ? r.note.slice(0, 4000) : "",
          };
        })
        .filter((r): r is MockFollowUpReview => r !== null)
    : [];

  return {
    id: raw.id,
    historyId: raw.historyId,
    submissionId: raw.submissionId,
    sessionId: raw.sessionId,
    slotId: raw.slotId,
    pairId: raw.pairId,
    pairOrder: Math.round(raw.pairOrder),
    mockLabel: raw.mockLabel.slice(0, 60),
    itemId: raw.itemId,
    label: raw.label.slice(0, 120),
    prompt: typeof raw.prompt === "string" ? raw.prompt.slice(0, 2000) : "",
    releasedAtMs: finiteNonNeg(raw.releasedAtMs, 0),
    initialDeadlineOutcome:
      raw.initialDeadlineOutcome === "expired" ? "expired" : "submitted",
    initialActiveMs: finiteNonNeg(raw.initialActiveMs, 0),
    initialOutcome: raw.initialOutcome,
    initialNote: typeof raw.initialNote === "string" ? raw.initialNote.slice(0, 4000) : "",
    reviews,
  };
}
