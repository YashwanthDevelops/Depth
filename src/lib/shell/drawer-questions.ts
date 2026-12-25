import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { QuestionProgress } from "@/lib/learning/attempts";

export type DrawerQuestionFilter =
  | "all"
  | "unattempted"
  | "attempted"
  | "independent";

export interface DrawerQuestionFilterOption {
  id: DrawerQuestionFilter;
  label: string;
}

export const DRAWER_QUESTION_FILTERS: readonly DrawerQuestionFilterOption[] = [
  { id: "all", label: "All" },
  { id: "unattempted", label: "Unattempted" },
  { id: "attempted", label: "Attempted" },
  { id: "independent", label: "Independent" },
] as const;

export interface DrawerFilterCounts {
  all: number;
  unattempted: number;
  attempted: number;
  independent: number;
}

export function filterDrawerQuestions(
  questions: readonly PracticeQuestion[],
  questionProgressById: ReadonlyMap<string, QuestionProgress>,
  filter: DrawerQuestionFilter,
): readonly PracticeQuestion[] {
  if (filter === "all") {
    return questions;
  }

  return questions.filter((question) => {
    const progress = questionProgressById.get(question.id);
    switch (filter) {
      case "attempted":
        return Boolean(progress?.covered);
      case "unattempted":
        return !progress?.covered;
      case "independent":
        return Boolean(progress?.independent);
    }
  });
}

export function deriveDrawerFilterCounts(
  questions: readonly PracticeQuestion[],
  questionProgressById: ReadonlyMap<string, QuestionProgress>,
): DrawerFilterCounts {
  let attempted = 0;
  let unattempted = 0;
  let independent = 0;

  for (const question of questions) {
    const progress = questionProgressById.get(question.id);
    if (progress?.covered) {
      attempted += 1;
    } else {
      unattempted += 1;
    }
    if (progress?.independent) {
      independent += 1;
    }
  }

  return {
    all: questions.length,
    unattempted,
    attempted,
    independent,
  };
}

export function resolveActiveAccordionQuestionId(params: {
  visibleQuestions: readonly PracticeQuestion[];
  requestedQuestionId: string | null;
  selectedQuestionId: string | null | undefined;
}): string | null {
  const { visibleQuestions, requestedQuestionId, selectedQuestionId } = params;

  if (selectedQuestionId === null) {
    return null;
  }

  const candidateId =
    selectedQuestionId !== undefined ? selectedQuestionId : requestedQuestionId;

  if (!candidateId) {
    return null;
  }

  return visibleQuestions.some((question) => question.id === candidateId)
    ? candidateId
    : null;
}

export function toggleAccordionQuestion(
  currentExpandedId: string | null,
  questionId: string,
): string | null {
  return currentExpandedId === questionId ? null : questionId;
}
