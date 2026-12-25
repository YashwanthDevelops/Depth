import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type {
  DerivedLearningState,
  LearningSettings,
  MasteryState,
  QuestionLearningState,
  ResultSeverityTier,
} from "./spaced-repetition";

export type RevisionViewId =
  | "overdue"
  | "due"
  | "upcoming"
  | "weakened"
  | "mastered"
  | "all";

export type RevisionSortId =
  | "priority"
  | "due_date"
  | "difficulty"
  | "practice_number"
  | "estimated_minutes";

export interface RevisionFilterOptions {
  view: RevisionViewId;
  topicId?: string;
  difficulty?: Difficulty | "all";
  masteryState?: MasteryState | "all";
  search?: string;
  sort?: RevisionSortId;
}

export interface RevisionQueueItem {
  question: PracticeQuestion;
  state: QuestionLearningState;
  priorityScore: number;
  baseUrgency: number;
  agingBoost: number;
  estimatedMinutes: number;
}

export interface RevisionViewCounts {
  overdue: number;
  due: number;
  upcoming: number;
  weakened: number;
  mastered: number;
  all: number;
}

export interface RevisionWorkspaceData {
  todayKey: string;
  counts: RevisionViewCounts;
  items: RevisionQueueItem[];
  totalEstimatedMinutes: number;
}

export interface WeakPatternSummary {
  topicId: string;
  topicTitle: string;
  subtopicId: string;
  subtopicTitle: string;
  attemptedCount: number;
  weakEvents: number;
  weakenedCount: number;
  questionIds: string[];
}

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

const TIER_URGENCY: Record<ResultSeverityTier, number> = {
  failure: 50,
  full_solution: 40,
  approach: 32,
  revealed_help: 31,
  small_hint: 30,
  independent_difficulty: 20,
  confident: 10,
};

/**
 * Priority & overdue aging formula:
 * - Base urgency: weakened (60) > failed (50) > full solution (40) > assisted (30-32) > difficult independent (20) > confident (10)
 * - Overdue aging: +10 points (one full tier) for every `agingDaysPerTier` (default 7) overdue days, preserving `originalDueDate`.
 */
export function computeRevisionPriority(
  state: QuestionLearningState,
  settings: LearningSettings,
): { priorityScore: number; baseUrgency: number; agingBoost: number } {
  const baseUrgency =
    state.masteryState === "weakened"
      ? 60
      : state.lastResultTier
        ? TIER_URGENCY[state.lastResultTier]
        : 0;
  const agingStep = Math.max(1, settings.agingDaysPerTier);
  const agingBoost = Math.floor(state.overdueDays / agingStep) * 10;
  return {
    priorityScore: baseUrgency + agingBoost,
    baseUrgency,
    agingBoost,
  };
}

function matchesView(state: QuestionLearningState, view: RevisionViewId, todayKey: string): boolean {
  switch (view) {
    case "overdue":
      return state.isOverdue;
    case "due":
      return state.isDue;
    case "upcoming":
      return state.dueDate !== null && state.dueDate > todayKey;
    case "weakened":
      return state.masteryState === "weakened";
    case "mastered":
      return state.masteryState === "mastered";
    case "all":
      return true;
  }
}

export function deriveRevisionWorkspace(
  curriculum: PracticeCurriculum,
  learning: DerivedLearningState,
  settings: LearningSettings,
  options: RevisionFilterOptions,
): RevisionWorkspaceData {
  const counts: RevisionViewCounts = {
    overdue: 0,
    due: 0,
    upcoming: 0,
    weakened: 0,
    mastered: 0,
    all: curriculum.orderedQuestions.length,
  };

  const search = options.search?.trim().toLowerCase() ?? "";
  const items: RevisionQueueItem[] = [];

  for (const question of curriculum.orderedQuestions) {
    const state = learning.byQuestion.get(question.id);
    if (!state) continue;

    if (state.isOverdue) counts.overdue += 1;
    if (state.isDue) counts.due += 1;
    if (state.dueDate !== null && state.dueDate > learning.todayKey) counts.upcoming += 1;
    if (state.masteryState === "weakened") counts.weakened += 1;
    if (state.masteryState === "mastered") counts.mastered += 1;

    if (!matchesView(state, options.view, learning.todayKey)) continue;
    if (options.topicId && options.topicId !== "all" && question.topicId !== options.topicId) {
      continue;
    }
    if (
      options.difficulty &&
      options.difficulty !== "all" &&
      question.difficulty !== options.difficulty
    ) {
      continue;
    }
    if (
      options.masteryState &&
      options.masteryState !== "all" &&
      state.masteryState !== options.masteryState
    ) {
      continue;
    }
    if (search) {
      const hay = `${question.title} lc ${question.leetcodeId} #${question.practiceNumber} ${question.topicTitle} ${question.subtopicTitle}`.toLowerCase();
      if (!hay.includes(search)) continue;
    }

    const { priorityScore, baseUrgency, agingBoost } = computeRevisionPriority(state, settings);
    items.push({
      question,
      state,
      priorityScore,
      baseUrgency,
      agingBoost,
      estimatedMinutes: settings.targets[question.difficulty] ?? 30,
    });
  }

  const sort = options.sort ?? "priority";
  items.sort((a, b) => {
    switch (sort) {
      case "due_date": {
        const ad = a.state.dueDate ?? "9999-12-31";
        const bd = b.state.dueDate ?? "9999-12-31";
        return ad.localeCompare(bd) || b.priorityScore - a.priorityScore || a.question.practiceNumber - b.question.practiceNumber;
      }
      case "difficulty":
        return (
          DIFFICULTY_RANK[b.question.difficulty] - DIFFICULTY_RANK[a.question.difficulty] ||
          b.priorityScore - a.priorityScore ||
          a.question.practiceNumber - b.question.practiceNumber
        );
      case "practice_number":
        return a.question.practiceNumber - b.question.practiceNumber;
      case "estimated_minutes":
        return (
          a.estimatedMinutes - b.estimatedMinutes ||
          b.priorityScore - a.priorityScore ||
          a.question.practiceNumber - b.question.practiceNumber
        );
      case "priority":
      default: {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        const ad = a.state.dueDate ?? "9999-12-31";
        const bd = b.state.dueDate ?? "9999-12-31";
        if (ad !== bd) return ad.localeCompare(bd);
        return a.question.practiceNumber - b.question.practiceNumber;
      }
    }
  });

  const totalEstimatedMinutes = items.reduce((sum, item) => sum + item.estimatedMinutes, 0);

  return {
    todayKey: learning.todayKey,
    counts,
    items,
    totalEstimatedMinutes,
  };
}

/**
 * Weak-pattern minimum-evidence thresholds:
 * A subtopic surfaces for targeted weak-pattern practice when it has:
 * - at least `settings.weakPatternMinQuestions` (default 2) attempted questions, AND
 * - at least `settings.weakPatternMinWeakEvents` (default 2) failed/assisted qualifying study-day events (or weakened items).
 */
export function deriveWeakPatterns(
  curriculum: PracticeCurriculum,
  learning: DerivedLearningState,
  settings: LearningSettings,
): WeakPatternSummary[] {
  const results: WeakPatternSummary[] = [];

  for (const topic of curriculum.topics) {
    for (const subtopic of topic.subtopics) {
      let attemptedCount = 0;
      let weakEvents = 0;
      let weakenedCount = 0;
      const weakQuestionIds: string[] = [];

      for (const q of subtopic.questions) {
        const state = learning.byQuestion.get(q.id);
        if (!state || state.effectiveAttemptCount === 0) continue;
        attemptedCount += 1;
        weakEvents += state.weakEventCount;
        if (state.masteryState === "weakened") {
          weakenedCount += 1;
        }
        if (state.weakEventCount > 0 || state.masteryState === "weakened" || state.masteryState === "learning") {
          weakQuestionIds.push(q.id);
        }
      }

      if (
        attemptedCount >= settings.weakPatternMinQuestions &&
        weakEvents >= settings.weakPatternMinWeakEvents &&
        weakQuestionIds.length > 0
      ) {
        results.push({
          topicId: topic.id,
          topicTitle: topic.title,
          subtopicId: subtopic.id,
          subtopicTitle: subtopic.title,
          attemptedCount,
          weakEvents,
          weakenedCount,
          questionIds: weakQuestionIds,
        });
      }
    }
  }

  results.sort(
    (a, b) =>
      b.weakenedCount - a.weakenedCount ||
      b.weakEvents - a.weakEvents ||
      a.subtopicTitle.localeCompare(b.subtopicTitle),
  );

  return results;
}

export function deriveMixedSessionQueue(
  dueReviewIds: readonly string[],
  newQuestionIds: readonly string[],
  reviewOrder: "reviews_first" | "new_first" = "reviews_first",
): string[] {
  const ordered =
    reviewOrder === "new_first"
      ? [...newQuestionIds, ...dueReviewIds]
      : [...dueReviewIds, ...newQuestionIds];
  return Array.from(new Set(ordered));
}

export function derivePriorSolveAssessmentQueue(
  curriculum: PracticeCurriculum,
  learning: DerivedLearningState,
): PracticeQuestion[] {
  return curriculum.orderedQuestions.filter((q) => {
    if (!q.priorReview) return false;
    const state = learning.byQuestion.get(q.id);
    return !state || state.effectiveAttemptCount === 0;
  });
}
