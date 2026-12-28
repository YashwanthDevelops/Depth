import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptOutcome, AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState } from "@/lib/learning/spaced-repetition";
import type { SolveSession } from "@/lib/learning/solve-session";
import {
  DEFAULT_STUDY_DAY_CONFIG,
  studyDayKey,
  type StudyDayConfig,
} from "@/lib/learning/study-day";
import type { DaySummary } from "@/lib/planner/plan-engine";
import type { TodayPracticeQueue } from "./today-queue";

export type TodayDayStatus =
  | "resumed"
  | "overdue"
  | "caught-up"
  | "no-start-date"
  | "active";

export interface TodayDueReviewItem {
  question: PracticeQuestion;
  overdueDays: number;
  isOverdue: boolean;
  estimatedMinutes: number;
}

export interface TodayReflectionSummary {
  estimatedMinutes: number;
  pendingCount: number;
  prompt: string;
}

export interface TodayTimeSummary {
  plannedMinutes: number;
  completedMinutes: number;
  remainingMinutes: number;
  reviewMinutes: number;
  practiceMinutes: number;
  reflectionMinutes: number;
  hasStartDate: boolean;
  isOverloaded: boolean;
  overflowMinutes: number;
}

export interface StudyJournalEntry {
  id: string;
  questionId: string;
  title: string;
  topicTitle: string;
  outcome: AttemptOutcome;
  durationMinutes: number | null;
  recordedAt: string;
  noteSnippet: string | null;
}

export interface TodayWorkspaceModel {
  dayStatus: TodayDayStatus;
  hasActiveSession: boolean;
  timeSummary: TodayTimeSummary;
  dueReviews: readonly TodayDueReviewItem[];
  overdueCount: number;
  reflection: TodayReflectionSummary;
  journalEntries: readonly StudyJournalEntry[];
}

export interface DeriveTodayWorkspaceInput {
  todayKey: string;
  queue: TodayPracticeQueue;
  questionById: ReadonlyMap<string, PracticeQuestion>;
  learningState: DerivedLearningState;
  daySummary: DaySummary | null;
  hasStartDate: boolean;
  activeSession: SolveSession | null;
  attempts: readonly AttemptRecord[];
  studyDayConfig?: StudyDayConfig;
}

const DEFAULT_REVIEW_MINUTES_PER_ITEM = 15;
const DEFAULT_PRACTICE_MINUTES_PER_ITEM = 25;
const DEFAULT_REFLECTION_MINUTES = 10;

function extractNoteSnippet(attempt: AttemptRecord): string | null {
  const raw = attempt.note ?? "";
  const firstLine = raw
    .split(/\r?\n/)
    .map((line: string) => line.trim())
    .find((line: string) => line.length > 0);
  if (!firstLine) return null;
  return firstLine.length > 96 ? `${firstLine.slice(0, 93)}...` : firstLine;
}

export function deriveTodayWorkspace(
  input: DeriveTodayWorkspaceInput,
): TodayWorkspaceModel {
  const {
    todayKey,
    queue,
    questionById,
    learningState,
    daySummary,
    hasStartDate,
    activeSession,
    attempts,
    studyDayConfig = DEFAULT_STUDY_DAY_CONFIG,
  } = input;

  // 1. Due & overdue reviews from actual learning state, filtered to public curriculum
  const dueReviews: TodayDueReviewItem[] = [];
  for (const state of learningState.byQuestion.values()) {
    if (!state.isDue && !state.isOverdue) continue;
    const question = questionById.get(state.questionId);
    if (!question) continue;
    dueReviews.push({
      question,
      overdueDays: state.overdueDays,
      isOverdue: state.isOverdue,
      estimatedMinutes: DEFAULT_REVIEW_MINUTES_PER_ITEM,
    });
  }

  dueReviews.sort((a, b) => {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
    return a.question.practiceNumber - b.question.practiceNumber;
  });

  const overdueCount = dueReviews.filter((item) => item.isOverdue).length;

  // 2. Study journal entries for today's study day (excluding deleted and non-curriculum/blind items)
  const todayAttempts: AttemptRecord[] = [];
  for (const attempt of attempts) {
    if (attempt.deletedAt) continue;
    if (!questionById.has(attempt.questionId)) continue;
    const parsedMs = Date.parse(attempt.recordedAt);
    if (!Number.isFinite(parsedMs)) continue;
    if (studyDayKey(parsedMs, studyDayConfig) !== todayKey) continue;
    todayAttempts.push(attempt);
  }

  todayAttempts.sort(
    (a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt),
  );

  const journalEntries: StudyJournalEntry[] = todayAttempts.map((attempt) => {
    const question = questionById.get(attempt.questionId)!;
    const durationMinutes =
      typeof attempt.durationMs === "number" && attempt.durationMs > 0
        ? Math.max(1, Math.round(attempt.durationMs / 60_000))
        : null;
    return {
      id: attempt.id,
      questionId: attempt.questionId,
      title: question.title,
      topicTitle: question.topicTitle,
      outcome: attempt.outcome,
      durationMinutes,
      recordedAt: attempt.recordedAt,
      noteSnippet: extractNoteSnippet(attempt),
    };
  });

  const pendingReflectionCount = journalEntries.filter(
    (entry) => !entry.noteSnippet,
  ).length;

  // 3. Time summary from actual planner estimates when available, or safe fallback
  const fallbackReviewMinutes = dueReviews.length * DEFAULT_REVIEW_MINUTES_PER_ITEM;
  const fallbackPracticeMinutes =
    queue.remainingCount > 0
      ? Math.min(2, queue.remainingCount) * DEFAULT_PRACTICE_MINUTES_PER_ITEM
      : 0;
  const fallbackReflectionMinutes =
    pendingReflectionCount > 0 || journalEntries.length > 0
      ? DEFAULT_REFLECTION_MINUTES
      : 0;
  const fallbackCompletedMinutes = journalEntries.reduce(
    (sum, entry) => sum + (entry.durationMinutes ?? 0),
    0,
  );

  const reviewMinutes = daySummary
    ? daySummary.scheduledRevisionMinutes
    : fallbackReviewMinutes;
  const practiceMinutes = daySummary
    ? daySummary.scheduledSolveMinutes
    : fallbackPracticeMinutes;
  const reflectionMinutes = daySummary
    ? daySummary.scheduledReflectionMinutes
    : fallbackReflectionMinutes;
  const plannedMinutes = daySummary
    ? daySummary.scheduledTotalMinutes
    : reviewMinutes + practiceMinutes + reflectionMinutes;
  const completedMinutes = daySummary
    ? daySummary.completedSessionMinutes
    : fallbackCompletedMinutes;
  const remainingMinutes = Math.max(0, plannedMinutes - completedMinutes);

  const timeSummary: TodayTimeSummary = {
    plannedMinutes,
    completedMinutes,
    remainingMinutes,
    reviewMinutes,
    practiceMinutes,
    reflectionMinutes,
    hasStartDate,
    isOverloaded: Boolean(daySummary?.overloaded && !daySummary.isPaused),
    overflowMinutes: daySummary?.overflowMinutes ?? 0,
  };

  // 4. Reflection summary
  const reflectionPrompt =
    pendingReflectionCount > 0
      ? `Capture takeaways for ${pendingReflectionCount} ${pendingReflectionCount === 1 ? "attempt" : "attempts"} logged today.`
      : journalEntries.length > 0
        ? "Today's attempts have notes recorded. Review your journal when ready."
        : "Log a quick takeaway after your next solve to keep the journal sharp.";

  const reflection: TodayReflectionSummary = {
    estimatedMinutes: reflectionMinutes,
    pendingCount: pendingReflectionCount,
    prompt: reflectionPrompt,
  };

  // 5. Day status
  const hasActiveSession = activeSession !== null;
  let dayStatus: TodayDayStatus;
  if (hasActiveSession) {
    dayStatus = "resumed";
  } else if (overdueCount > 0 || timeSummary.isOverloaded) {
    dayStatus = "overdue";
  } else if (
    (daySummary?.isDayComplete && !daySummary.extraWorkOptedIn) ||
    (dueReviews.length === 0 && queue.remainingCount === 0)
  ) {
    dayStatus = "caught-up";
  } else if (!hasStartDate) {
    dayStatus = "no-start-date";
  } else {
    dayStatus = "active";
  }

  return {
    dayStatus,
    hasActiveSession,
    timeSummary,
    dueReviews,
    overdueCount,
    reflection,
    journalEntries,
  };
}
