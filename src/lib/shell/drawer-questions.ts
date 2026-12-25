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

export type DrawerAccordionSelection =
  | { kind: "default" }
  | { kind: "collapsed" }
  | { kind: "selected"; questionId: string };

export const DEFAULT_DRAWER_ACCORDION_SELECTION: DrawerAccordionSelection = {
  kind: "default",
};

export function matchesDrawerFilter(
  progress: QuestionProgress | undefined,
  filter: DrawerQuestionFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "attempted":
      return Boolean(progress?.covered);
    case "unattempted":
      return !progress?.covered;
    case "independent":
      return Boolean(progress?.independent);
  }
}

export function filterDrawerQuestions(
  questions: readonly PracticeQuestion[],
  questionProgressById: ReadonlyMap<string, QuestionProgress>,
  filter: DrawerQuestionFilter,
): readonly PracticeQuestion[] {
  if (filter === "all") {
    return questions;
  }

  return questions.filter((question) =>
    matchesDrawerFilter(questionProgressById.get(question.id), filter),
  );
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
    if (matchesDrawerFilter(progress, "attempted")) {
      attempted += 1;
    } else {
      unattempted += 1;
    }
    if (matchesDrawerFilter(progress, "independent")) {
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
  selection: DrawerAccordionSelection;
}): string | null {
  const { visibleQuestions, requestedQuestionId, selection } = params;

  if (selection.kind === "collapsed") {
    return null;
  }

  const candidateId =
    selection.kind === "selected" ? selection.questionId : requestedQuestionId;

  if (!candidateId) {
    return null;
  }

  return visibleQuestions.some((question) => question.id === candidateId)
    ? candidateId
    : null;
}

export function toggleAccordionSelection(
  currentExpandedId: string | null,
  questionId: string,
): DrawerAccordionSelection {
  return currentExpandedId === questionId
    ? { kind: "collapsed" }
    : { kind: "selected", questionId };
}
