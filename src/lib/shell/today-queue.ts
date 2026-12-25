import type { StudyPath } from "@/lib/curriculum/study-path";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { CurriculumProgress } from "@/lib/learning/attempts";

export const DEFAULT_TODAY_QUEUE_PREVIEW_LIMIT = 8;

export interface TodayQueueItem {
  position: number;
  topicId: string;
  stepId: string;
  stepNumber: number;
  subtopicId: string;
  question: PracticeQuestion;
}

export interface TodayPracticeQueue {
  next: TodayQueueItem | null;
  items: readonly TodayQueueItem[];
  remainingCount: number;
  coveredCount: number;
  totalCount: number;
}

export function deriveTodayPracticeQueue(
  studyPath: StudyPath,
  progress: CurriculumProgress,
  previewLimit: number = DEFAULT_TODAY_QUEUE_PREVIEW_LIMIT,
  held: ReadonlySet<string> = new Set(),
): TodayPracticeQueue {
  const safeLimit = Math.max(0, Math.floor(previewLimit));
  const items: TodayQueueItem[] = [];
  let next: TodayQueueItem | null = null;
  let totalCount = 0;
  let coveredCount = 0;
  let remainingCount = 0;

  for (const step of studyPath.steps) {
    for (const question of step.questions) {
      totalCount += 1;
      const questionProgress = progress.byQuestion.get(question.id);
      if (questionProgress?.covered) {
        coveredCount += 1;
        continue;
      }

      if (held.has(question.id)) continue;
      remainingCount += 1;
      const item: TodayQueueItem = {
        position: remainingCount,
        topicId: step.topicId,
        stepId: step.id,
        stepNumber: step.stepNumber,
        subtopicId: question.subtopicId,
        question,
      };
      if (!next) {
        next = item;
      }
      if (items.length < safeLimit) {
        items.push(item);
      }
    }
  }

  return {
    next,
    items,
    remainingCount,
    coveredCount,
    totalCount,
  };
}

export function resolveTodayReturnQueueIndex(
  itemsLength: number,
  previousQueueIndex: number,
): number | null {
  if (itemsLength <= 0) {
    return null;
  }
  return Math.max(0, Math.min(Math.floor(previousQueueIndex), itemsLength - 1));
}
