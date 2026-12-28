import type {
  Difficulty,
  PracticeQuestion,
  SubtopicDetail,
  TopicDetail,
} from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  getAttemptOutcomeMeta,
  isAttemptOutcome,
  type AttemptOutcome,
  type QuestionProgress,
} from "@/lib/learning/attempts";

export type ProblemsSortField =
  | "sequence"
  | "title"
  | "topic"
  | "difficulty"
  | "status";

export type ProblemsSortDirection = "asc" | "desc";

export interface ProblemsSortState {
  field: ProblemsSortField;
  direction: ProblemsSortDirection;
}

export type AttemptStatusFilter =
  | "all"
  | "unattempted"
  | "attempted"
  | "independent";

export type PreviousExperienceFilter = "all" | "prior_review" | "new";

export type ProblemsFilterFacet =
  | "query"
  | "topic"
  | "subtopic"
  | "difficulty"
  | "attemptStatus"
  | "latestOutcome"
  | "previousExperience";

export interface ProblemsFilterState {
  query?: string;
  topicId: string | null;
  subtopicId: string | null;
  difficulty: Difficulty | null;
  attemptStatus: AttemptStatusFilter;
  latestOutcome: AttemptOutcome | null;
  previousExperience: PreviousExperienceFilter;
}

export interface ProblemsViewState {
  filters: ProblemsFilterState;
  sort: ProblemsSortState;
  updatedAt: string;
}

export interface ActiveFilterChip {
  id: string;
  facet: ProblemsFilterFacet;
  label: string;
  valueLabel: string;
}

export const DEFAULT_PROBLEMS_FILTER_STATE: ProblemsFilterState = {
  topicId: null,
  subtopicId: null,
  difficulty: null,
  attemptStatus: "all",
  latestOutcome: null,
  previousExperience: "all",
};

export const DEFAULT_PROBLEMS_SORT_STATE: ProblemsSortState = {
  field: "sequence",
  direction: "asc",
};

export const DEFAULT_PROBLEMS_VIEW_STATE: ProblemsViewState = {
  filters: DEFAULT_PROBLEMS_FILTER_STATE,
  sort: DEFAULT_PROBLEMS_SORT_STATE,
  updatedAt: new Date(0).toISOString(),
};

export const ATTEMPT_STATUS_FILTER_OPTIONS: readonly {
  id: AttemptStatusFilter;
  label: string;
}[] = [
  { id: "all", label: "All statuses" },
  { id: "unattempted", label: "Unattempted" },
  { id: "attempted", label: "Attempted" },
  { id: "independent", label: "Independent" },
] as const;

export const PREVIOUS_EXPERIENCE_FILTER_OPTIONS: readonly {
  id: PreviousExperienceFilter;
  label: string;
}[] = [
  { id: "all", label: "All experience" },
  { id: "prior_review", label: "Prior solve (Review)" },
  { id: "new", label: "New to me" },
] as const;

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

const OUTCOME_RANK: Record<AttemptOutcome, number> = {
  could_not_solve: 1,
  solved_with_help: 2,
  independent_with_difficulty: 3,
  confident_and_optimal: 4,
};

const VALID_DIFFICULTIES: ReadonlySet<string> = new Set<Difficulty>([
  "Easy",
  "Medium",
  "Hard",
]);

const VALID_ATTEMPT_STATUSES: ReadonlySet<string> = new Set<AttemptStatusFilter>([
  "all",
  "unattempted",
  "attempted",
  "independent",
]);

const VALID_PREVIOUS_EXPERIENCES: ReadonlySet<string> =
  new Set<PreviousExperienceFilter>(["all", "prior_review", "new"]);

const VALID_SORT_FIELDS: ReadonlySet<string> = new Set<ProblemsSortField>([
  "sequence",
  "title",
  "topic",
  "difficulty",
  "status",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function hasActiveProblemsFilters(filters: ProblemsFilterState): boolean {
  return (
    Boolean(filters.query && filters.query.trim().length > 0) ||
    filters.topicId !== null ||
    filters.subtopicId !== null ||
    filters.difficulty !== null ||
    filters.attemptStatus !== "all" ||
    filters.latestOutcome !== null ||
    filters.previousExperience !== "all"
  );
}

export function setTopicFilter(
  filters: ProblemsFilterState,
  topicId: string | null,
  validSubtopicIdsForTopic?: ReadonlySet<string>,
): ProblemsFilterState {
  const nextSubtopicId =
    topicId !== null &&
    filters.subtopicId !== null &&
    validSubtopicIdsForTopic &&
    !validSubtopicIdsForTopic.has(filters.subtopicId)
      ? null
      : filters.subtopicId;

  return {
    ...filters,
    topicId,
    subtopicId: nextSubtopicId,
  };
}

export function removeProblemsFilter(
  filters: ProblemsFilterState,
  facet: ProblemsFilterFacet,
): ProblemsFilterState {
  switch (facet) {
    case "query":
      return { ...filters, query: "" };
    case "topic":
      return { ...filters, topicId: null };
    case "subtopic":
      return { ...filters, subtopicId: null };
    case "difficulty":
      return { ...filters, difficulty: null };
    case "attemptStatus":
      return { ...filters, attemptStatus: "all" };
    case "latestOutcome":
      return { ...filters, latestOutcome: null };
    case "previousExperience":
      return { ...filters, previousExperience: "all" };
  }
}

export function clearAllProblemsFilters(): ProblemsFilterState {
  return { ...DEFAULT_PROBLEMS_FILTER_STATE };
}

export function toggleProblemsSort(
  current: ProblemsSortState,
  field: ProblemsSortField,
): ProblemsSortState {
  if (current.field === field) {
    return {
      field,
      direction: current.direction === "asc" ? "desc" : "asc",
    };
  }
  return {
    field,
    direction: "asc",
  };
}

function matchesQuery(question: PracticeQuestion, rawQuery: string | undefined): boolean {
  const normalized = rawQuery?.trim().toLowerCase() ?? "";
  if (normalized.length === 0) {
    return true;
  }

  if (normalized.startsWith("#")) {
    const numQuery = normalized.slice(1).trim();
    if (numQuery.length > 0 && /^\d+$/.test(numQuery)) {
      return String(question.practiceNumber) === numQuery;
    }
  }

  const lcMatch = normalized.match(/^lc\s*(\d+)$/i);
  if (lcMatch) {
    return String(question.leetcodeId) === lcMatch[1];
  }

  return (
    question.title.toLowerCase().includes(normalized) ||
    question.topicTitle.toLowerCase().includes(normalized) ||
    question.subtopicTitle.toLowerCase().includes(normalized) ||
    String(question.leetcodeId).includes(normalized) ||
    `lc ${question.leetcodeId}`.includes(normalized) ||
    `#${question.practiceNumber}`.includes(normalized)
  );
}

function matchesFilters(
  question: PracticeQuestion,
  progress: QuestionProgress,
  filters: ProblemsFilterState,
): boolean {
  if (!matchesQuery(question, filters.query)) {
    return false;
  }

  if (filters.topicId !== null && question.topicId !== filters.topicId) {
    return false;
  }

  if (filters.subtopicId !== null && question.subtopicId !== filters.subtopicId) {
    return false;
  }

  if (filters.difficulty !== null && question.difficulty !== filters.difficulty) {
    return false;
  }

  if (filters.attemptStatus === "unattempted" && progress.covered) {
    return false;
  }
  if (filters.attemptStatus === "attempted" && !progress.covered) {
    return false;
  }
  if (filters.attemptStatus === "independent" && !progress.independent) {
    return false;
  }

  if (filters.latestOutcome !== null) {
    if (progress.latestAttempt?.outcome !== filters.latestOutcome) {
      return false;
    }
  }

  if (filters.previousExperience === "prior_review" && !question.priorReview) {
    return false;
  }
  if (filters.previousExperience === "new" && question.priorReview) {
    return false;
  }

  return true;
}

function getStatusRank(progress: QuestionProgress): number {
  const outcome = progress.latestAttempt?.outcome ?? null;
  return outcome ? OUTCOME_RANK[outcome] : 0;
}

function compareQuestions(
  a: PracticeQuestion,
  b: PracticeQuestion,
  progressByQuestion: ReadonlyMap<string, QuestionProgress>,
  sort: ProblemsSortState,
): number {
  let baseComparison = 0;

  switch (sort.field) {
    case "sequence":
      baseComparison = a.practiceNumber - b.practiceNumber;
      break;
    case "title":
      baseComparison = a.title.localeCompare(b.title);
      break;
    case "topic":
      baseComparison =
        a.topicNumber - b.topicNumber ||
        a.subtopicTitle.localeCompare(b.subtopicTitle);
      break;
    case "difficulty":
      baseComparison =
        DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
      break;
    case "status": {
      const progressA = progressByQuestion.get(a.id) ?? EMPTY_QUESTION_PROGRESS;
      const progressB = progressByQuestion.get(b.id) ?? EMPTY_QUESTION_PROGRESS;
      baseComparison = getStatusRank(progressA) - getStatusRank(progressB);
      break;
    }
  }

  if (baseComparison !== 0) {
    return sort.direction === "desc" ? -baseComparison : baseComparison;
  }

  return a.practiceNumber - b.practiceNumber;
}

export function filterAndSortProblems(
  questions: readonly PracticeQuestion[],
  progressByQuestion: ReadonlyMap<string, QuestionProgress>,
  filters: ProblemsFilterState,
  sort: ProblemsSortState,
): PracticeQuestion[] {
  const filtered = questions.filter((question) => {
    const progress =
      progressByQuestion.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
    return matchesFilters(question, progress, filters);
  });

  return filtered.sort((a, b) =>
    compareQuestions(a, b, progressByQuestion, sort),
  );
}

export function deriveActiveFilterChips(
  filters: ProblemsFilterState,
  topicById: ReadonlyMap<string, TopicDetail>,
  subtopicById: ReadonlyMap<string, SubtopicDetail>,
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  const trimmedQuery = filters.query?.trim() ?? "";
  if (trimmedQuery.length > 0) {
    chips.push({
      id: "chip-query",
      facet: "query",
      label: "Search",
      valueLabel: trimmedQuery,
    });
  }

  if (filters.topicId !== null) {
    const topicTitle = topicById.get(filters.topicId)?.title ?? filters.topicId;
    chips.push({
      id: "chip-topic",
      facet: "topic",
      label: "Topic",
      valueLabel: topicTitle,
    });
  }

  if (filters.subtopicId !== null) {
    const subtopicTitle =
      subtopicById.get(filters.subtopicId)?.title ?? filters.subtopicId;
    chips.push({
      id: "chip-subtopic",
      facet: "subtopic",
      label: "Subtopic",
      valueLabel: subtopicTitle,
    });
  }

  if (filters.difficulty !== null) {
    chips.push({
      id: "chip-difficulty",
      facet: "difficulty",
      label: "Difficulty",
      valueLabel: filters.difficulty,
    });
  }

  if (filters.attemptStatus !== "all") {
    const statusLabel =
      ATTEMPT_STATUS_FILTER_OPTIONS.find((o) => o.id === filters.attemptStatus)
        ?.label ?? filters.attemptStatus;
    chips.push({
      id: "chip-attempt-status",
      facet: "attemptStatus",
      label: "Attempt status",
      valueLabel: statusLabel,
    });
  }

  if (filters.latestOutcome !== null) {
    chips.push({
      id: "chip-latest-outcome",
      facet: "latestOutcome",
      label: "Latest outcome",
      valueLabel: getAttemptOutcomeMeta(filters.latestOutcome).label,
    });
  }

  if (filters.previousExperience !== "all") {
    const experienceLabel =
      PREVIOUS_EXPERIENCE_FILTER_OPTIONS.find(
        (o) => o.id === filters.previousExperience,
      )?.label ?? filters.previousExperience;
    chips.push({
      id: "chip-previous-experience",
      facet: "previousExperience",
      label: "Experience",
      valueLabel: experienceLabel,
    });
  }

  return chips;
}

export function createProblemsViewState(
  input: {
    filters: ProblemsFilterState;
    sort: ProblemsSortState;
  },
  nowIso: string = new Date().toISOString(),
): ProblemsViewState {
  return {
    filters: { ...input.filters },
    sort: { ...input.sort },
    updatedAt: nowIso,
  };
}

export function sanitizeProblemsViewState(
  value: unknown,
  topics?: readonly TopicDetail[],
): ProblemsViewState | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawFilters = isRecord(value.filters) ? value.filters : null;
  const rawSort = isRecord(value.sort) ? value.sort : null;
  if (!rawFilters && !rawSort) {
    return null;
  }

  const query =
    rawFilters && typeof rawFilters.query === "string"
      ? rawFilters.query.trim()
      : "";

  const topicId =
    rawFilters &&
    typeof rawFilters.topicId === "string" &&
    rawFilters.topicId.trim().length > 0
      ? rawFilters.topicId
      : null;

  const subtopicId =
    rawFilters &&
    typeof rawFilters.subtopicId === "string" &&
    rawFilters.subtopicId.trim().length > 0
      ? rawFilters.subtopicId
      : null;

  const difficulty =
    rawFilters &&
    typeof rawFilters.difficulty === "string" &&
    VALID_DIFFICULTIES.has(rawFilters.difficulty)
      ? (rawFilters.difficulty as Difficulty)
      : null;

  const attemptStatus =
    rawFilters &&
    typeof rawFilters.attemptStatus === "string" &&
    VALID_ATTEMPT_STATUSES.has(rawFilters.attemptStatus)
      ? (rawFilters.attemptStatus as AttemptStatusFilter)
      : "all";

  const latestOutcome =
    rawFilters && isAttemptOutcome(rawFilters.latestOutcome)
      ? rawFilters.latestOutcome
      : null;

  const previousExperience =
    rawFilters &&
    typeof rawFilters.previousExperience === "string" &&
    VALID_PREVIOUS_EXPERIENCES.has(rawFilters.previousExperience)
      ? (rawFilters.previousExperience as PreviousExperienceFilter)
      : "all";

  const sortField =
    rawSort &&
    typeof rawSort.field === "string" &&
    VALID_SORT_FIELDS.has(rawSort.field)
      ? (rawSort.field as ProblemsSortField)
      : DEFAULT_PROBLEMS_SORT_STATE.field;

  const sortDirection =
    rawSort && (rawSort.direction === "asc" || rawSort.direction === "desc")
      ? rawSort.direction
      : DEFAULT_PROBLEMS_SORT_STATE.direction;

  const updatedAt =
    typeof value.updatedAt === "string" && value.updatedAt.length > 0
      ? value.updatedAt
      : new Date(0).toISOString();

  return {
    filters: {
      ...(query.length > 0 ? { query } : {}),
      topicId: !topics || topics.some((topic) => topic.id === topicId) ? topicId : null,
      subtopicId: !topics || topics.some((topic) =>
        (!topicId || topic.id === topicId) &&
        topic.subtopics.some((subtopic) => subtopic.id === subtopicId)
      ) ? subtopicId : null,
      difficulty,
      attemptStatus,
      latestOutcome,
      previousExperience,
    },
    sort: {
      field: sortField,
      direction: sortDirection,
    },
    updatedAt,
  };
}
