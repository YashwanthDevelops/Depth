"use client";

import { useMemo, useRef, useState } from "react";
import { FilterX, Layers, ListOrdered, RotateCcw, Search, X } from "lucide-react";
import {
  ATTEMPT_STATUS_FILTER_OPTIONS,
  clearAllProblemsFilters,
  deriveActiveFilterChips,
  filterAndSortProblems,
  hasActiveProblemsFilters,
  PREVIOUS_EXPERIENCE_FILTER_OPTIONS,
  removeProblemsFilter,
  setTopicFilter,
  toggleProblemsSort,
  type AttemptStatusFilter,
  type PreviousExperienceFilter,
  type ProblemsFilterFacet,
  type ProblemsSortField,
} from "@/lib/curriculum/problems-filter";
import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  SubtopicDetail,
  TopicDetail,
} from "@/lib/curriculum/types";
import {
  ATTEMPT_OUTCOMES,
  EMPTY_QUESTION_PROGRESS,
  type AttemptOutcome,
  type CurriculumProgress,
  type ProgressCounts,
} from "@/lib/learning/attempts";
import type { FocusReturnTarget } from "@/lib/shell/context-panel";
import type { ProblemsViewPersistence } from "@/lib/storage/use-problems-view-persistence";
import { cn } from "@/lib/utils";
import { formatTopicNumber } from "./curriculum-badges";
import { CurriculumSequenceTable } from "./curriculum-sequence-table";
import { CurriculumTopicList } from "./curriculum-topic-list";
import { DensityToggle } from "@/components/shell/density-toggle";
import { ProblemsTableSkeleton } from "@/components/shell/skeletons";

interface PracticeCurriculumViewProps {
  curriculum: PracticeCurriculum;
  progress: CurriculumProgress;
  attemptsHydrated?: boolean;
  topicById: ReadonlyMap<string, TopicDetail>;
  selectedTopicId: string | null;
  selectedSubtopicId: string | null;
  selectedQuestionId: string | null;
  problemsView: ProblemsViewPersistence;
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
  onOpenQuestionDrawer: (question: PracticeQuestion, scrollTop: number) => void;
}

type BrowseMode = "sequence" | "topics";

const DIFFICULTY_OPTIONS: readonly Difficulty[] = ["Easy", "Medium", "Hard"];

function navigateProblemRows(event: React.KeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement) ||
      !event.target.hasAttribute("data-problems-row-trigger") ||
      !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

  const rows = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-problems-row-trigger]"),
  );
  const index = rows.indexOf(event.target);
  const next = event.key === "Home" ? 0
    : event.key === "End" ? rows.length - 1
    : index + (event.key === "ArrowDown" ? 1 : -1);
  event.preventDefault();
  rows[next]?.focus();
}

const SELECT_CLASS =
  "h-8 w-full cursor-pointer rounded-control border border-border bg-surface px-2.5 text-xs text-ink-primary transition-colors duration-[180ms] ease-out hover:border-[#364152] hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary";

function FilterChipButton({
  chip,
  testId,
  variant = "bar",
  onRemove,
}: {
  chip: ReturnType<typeof deriveActiveFilterChips>[number];
  testId: string;
  variant?: "bar" | "empty";
  onRemove: (facet: ProblemsFilterFacet) => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={`Remove ${chip.label} filter: ${chip.valueLabel}`}
      onClick={() => onRemove(chip.facet)}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1 rounded-control border border-border text-ink-primary transition-colors duration-[110ms] ease-out hover:border-[#364152] hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
        variant === "bar"
          ? "bg-surface px-2 py-0.5 text-[11px]"
          : "bg-canvas px-2.5 py-1 text-xs",
      )}
    >
      <span className="text-ink-secondary">{chip.label}:</span>
      <span className="max-w-[45vw] truncate">{chip.valueLabel}</span>
      <X aria-hidden="true" className="h-3 w-3 text-ink-secondary" />
    </button>
  );
}

export function PracticeCurriculumView({
  curriculum,
  progress,
  attemptsHydrated = true,
  topicById,
  selectedTopicId,
  selectedSubtopicId,
  selectedQuestionId,
  problemsView,
  onSelectTopic,
  onSelectSubtopic,
  onOpenQuestionDrawer,
}: PracticeCurriculumViewProps) {
  const [browseMode, setBrowseMode] = useState<BrowseMode>("sequence");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { coveredCount, independentCount, priorReviewCount } = progress.overall;
  const { filters, sort, hydrated, setFilters, setSort } = problemsView;

  const subtopicById = useMemo(() => {
    const map = new Map<string, SubtopicDetail>();
    for (const topic of curriculum.topics) {
      for (const subtopic of topic.subtopics) {
        map.set(subtopic.id, subtopic);
      }
    }
    return map;
  }, [curriculum.topics]);

  const availableSubtopics = useMemo(() => {
    if (filters.topicId) {
      const selectedTopic = topicById.get(filters.topicId);
      if (selectedTopic) {
        return selectedTopic.subtopics.map((subtopic) => ({
          id: subtopic.id,
          label: subtopic.title,
        }));
      }
    }
    return curriculum.topics.flatMap((topic) =>
      topic.subtopics.map((subtopic) => ({
        id: subtopic.id,
        label: `${formatTopicNumber(topic.number)} ${topic.title} · ${subtopic.title}`,
      })),
    );
  }, [curriculum.topics, filters.topicId, topicById]);

  const filteredQuestions = useMemo(
    () =>
      filterAndSortProblems(
        curriculum.orderedQuestions,
        progress.byQuestion,
        filters,
        sort,
      ),
    [curriculum.orderedQuestions, progress.byQuestion, filters, sort],
  );

  const { filteredTopics, filteredProgress } = useMemo(() => {
    if (
      !hasActiveProblemsFilters(filters) &&
      sort.field === "sequence" &&
      sort.direction === "asc"
    ) {
      return {
        filteredTopics: curriculum.topics,
        filteredProgress: progress,
      };
    }

    const grouped = new Map<string, PracticeQuestion[]>();
    for (const question of filteredQuestions) {
      const group = grouped.get(question.subtopicId);
      if (group) group.push(question);
      else grouped.set(question.subtopicId, [question]);
    }
    const byTopic = new Map<string, ProgressCounts>();
    const bySubtopic = new Map<string, ProgressCounts>();
    let overallTotal = 0;
    let overallCovered = 0;
    let overallIndependent = 0;
    let overallPrior = 0;

    const topics: TopicDetail[] = [];

    for (const topic of curriculum.topics) {
      let topicTotal = 0;
      let topicCovered = 0;
      let topicIndependent = 0;
      let topicPrior = 0;
      const matchingSubtopics: SubtopicDetail[] = [];

      for (const subtopic of topic.subtopics) {
        const matchingQuestions = grouped.get(subtopic.id) ?? [];
        if (matchingQuestions.length === 0) {
          continue;
        }

        let subtopicCovered = 0;
        let subtopicIndependent = 0;
        let subtopicPrior = 0;

        for (const question of matchingQuestions) {
          if (question.priorReview) {
            subtopicPrior += 1;
          }
          const qProgress =
            progress.byQuestion.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
          if (qProgress.covered) {
            subtopicCovered += 1;
          }
          if (qProgress.independent) {
            subtopicIndependent += 1;
          }
        }

        bySubtopic.set(subtopic.id, {
          totalCount: matchingQuestions.length,
          coveredCount: subtopicCovered,
          independentCount: subtopicIndependent,
          priorReviewCount: subtopicPrior,
        });

        topicTotal += matchingQuestions.length;
        topicCovered += subtopicCovered;
        topicIndependent += subtopicIndependent;
        topicPrior += subtopicPrior;

        matchingSubtopics.push({
          ...subtopic,
          questions: matchingQuestions,
        });
      }

      if (matchingSubtopics.length === 0) {
        continue;
      }

      byTopic.set(topic.id, {
        totalCount: topicTotal,
        coveredCount: topicCovered,
        independentCount: topicIndependent,
        priorReviewCount: topicPrior,
      });

      overallTotal += topicTotal;
      overallCovered += topicCovered;
      overallIndependent += topicIndependent;
      overallPrior += topicPrior;

      topics.push({
        ...topic,
        subtopics: matchingSubtopics,
        questionCount: topicTotal,
        priorReviewCount: topicPrior,
      });
    }

    return {
      filteredTopics: topics,
      filteredProgress: {
        overall: {
          totalCount: overallTotal,
          coveredCount: overallCovered,
          independentCount: overallIndependent,
          priorReviewCount: overallPrior,
        },
        byTopic,
        bySubtopic,
        byQuestion: progress.byQuestion,
      },
    };
  }, [curriculum.topics, filteredQuestions, filters, progress, sort]);

  const activeChips = useMemo(
    () => deriveActiveFilterChips(filters, topicById, subtopicById),
    [filters, topicById, subtopicById],
  );

  const hasFilters = activeChips.length > 0;

  const handleTopicChange = (nextTopicId: string) => {
    const resolvedTopicId = nextTopicId === "" ? null : nextTopicId;
    const validSubtopicIds = resolvedTopicId
      ? new Set(
          (topicById.get(resolvedTopicId)?.subtopics ?? []).map((s) => s.id),
        )
      : undefined;
    setFilters((prev) => setTopicFilter(prev, resolvedTopicId, validSubtopicIds));
  };

  const handleRemoveChip = (facet: ProblemsFilterFacet) => {
    setFilters((prev) => removeProblemsFilter(prev, facet));
  };

  const handleClearAll = () => {
    setFilters(clearAllProblemsFilters());
  };

  const handleSortChange = (field: ProblemsSortField) => {
    setSort((prev) => toggleProblemsSort(prev, field));
  };

  const handleOpenRowDrawer = (question: PracticeQuestion) => {
    onOpenQuestionDrawer(question, scrollContainerRef.current?.scrollTop ?? 0);
  };

  const handleSelectTopicFromSequence = (
    topicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => {
    if (
      returnFocusTo &&
      returnFocusTo.kind === "problems-row-topic" &&
      returnFocusTo.scrollTop === undefined
    ) {
      onSelectTopic(topicId, {
        ...returnFocusTo,
        scrollTop: scrollContainerRef.current?.scrollTop ?? 0,
      });
      return;
    }
    onSelectTopic(topicId, returnFocusTo);
  };

  return (
    <section
      data-testid="practice-curriculum-view"
      data-problems-hydrated={hydrated ? "true" : "false"}
      aria-label="Complete practice curriculum"
      className="flex h-full flex-col overflow-hidden bg-canvas"
    >
      <div className="max-h-[55%] shrink-0 overflow-y-auto border-b border-border bg-sidebar px-3 py-2 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-ink-primary">
              All Problems
            </h1>
            <p className="mt-1 hidden text-xs text-ink-secondary sm:block">
              Curated practice sequence · Prior solves tracked separately from this pass
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DensityToggle testIdPrefix="problems-density" />
            <div
              role="tablist"
              aria-label="Curriculum view mode"
              className="inline-flex rounded-card border border-border bg-canvas p-1"
            >
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === "sequence"}
              onClick={() => setBrowseMode("sequence")}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                browseMode === "sequence"
                  ? "border-accent/55 bg-accent/15 text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
              )}
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span>Original sequence</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === "topics"}
              onClick={() => {
                setBrowseMode("topics");
                if (sort.field === "topic") {
                  setSort((prev) => ({ ...prev, field: "sequence" }));
                }
              }}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                browseMode === "topics"
                  ? "border-accent/55 bg-accent/15 text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>By topic</span>
            </button>
            </div>
          </div>
        </div>

        <div data-testid="curriculum-summary" className="mt-3 hidden gap-2.5 sm:grid sm:grid-cols-5 sm:gap-3">
          <div
            data-testid="summary-topics"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Topics</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.topicCount}
            </div>
          </div>

          <div
            data-testid="summary-subtopics"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Subtopics</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.subtopicCount}
            </div>
          </div>

          <div
            data-testid="summary-questions"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Practice questions</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.questionCount}
            </div>
          </div>

          <div
            data-testid="summary-this-pass"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>This pass</span>
              <span
                data-testid="summary-independent"
                className={cn(
                  "font-mono text-[10px]",
                  independentCount > 0 ? "text-success" : "text-ink-secondary",
                )}
              >
                {independentCount} independent
              </span>
            </div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {coveredCount} / {curriculum.questionCount}
            </div>
          </div>

          <div
            data-testid="summary-prior-solves"
            className="rounded-card border border-dashed border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Prior solves</span>
              <span className="text-[10px]">Not credited</span>
            </div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {priorReviewCount}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2.5">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-secondary"
              />
              <input
                type="search"
                aria-label="Search problems"
                data-testid="problems-search-input"
                value={filters.query ?? ""}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    query: event.target.value,
                  }))
                }
                placeholder="Title, LC number, #sequence or topic"
                className="h-8 min-w-0 w-full rounded-control border border-border bg-surface pl-8 pr-8 text-xs text-ink-primary placeholder:text-ink-secondary/75 transition-colors duration-[110ms] ease-out hover:border-[#364152] focus:border-ink-primary/50 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary motion-reduce:transition-none"
              />
              {(filters.query?.length ?? 0) > 0 && (
                <button
                  type="button"
                  data-testid="problems-search-clear"
                  aria-label="Clear search"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      query: "",
                    }))
                  }
                  className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-control text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {browseMode === "topics" && (
              <div className="flex shrink-0 items-center gap-1.5">
                <select
                  className={cn(SELECT_CLASS, "w-32 sm:w-36")}
                  aria-label="Sort within subtopics"
                  value={sort.field === "topic" ? "sequence" : sort.field}
                  onChange={(event) =>
                    handleSortChange(event.target.value as ProblemsSortField)
                  }
                >
                  <option value="sequence">Sequence</option>
                  <option value="title">Title</option>
                  <option value="difficulty">Difficulty</option>
                  <option value="status">Status</option>
                </select>
                <button
                  type="button"
                  data-testid="problems-grouped-sort-direction"
                  className="h-8 w-8 shrink-0 cursor-pointer rounded-control border border-border bg-surface font-mono text-xs text-ink-primary transition-colors duration-[110ms] hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary motion-reduce:transition-none"
                  aria-label={sort.direction === "asc" ? "Sort descending" : "Sort ascending"}
                  onClick={() =>
                    handleSortChange(sort.field === "topic" ? "sequence" : sort.field)
                  }
                >
                  {sort.direction === "asc" ? "\u2191" : "\u2193"}
                </button>
              </div>
            )}
          </div>

        <div
          data-testid="problems-filter-bar"
          aria-label="Filter problems"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Topic
            </span>
            <select
              aria-label="Topic"
              data-testid="filter-topic"
              value={filters.topicId ?? ""}
              onChange={(event) => handleTopicChange(event.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">All topics</option>
              {curriculum.topics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {formatTopicNumber(topic.number)} {topic.title}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Subtopic
            </span>
            <select
              aria-label="Subtopic"
              data-testid="filter-subtopic"
              value={filters.subtopicId ?? ""}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  subtopicId: event.target.value === "" ? null : event.target.value,
                }))
              }
              className={SELECT_CLASS}
            >
              <option value="">All subtopics</option>
              {availableSubtopics.map((subtopic) => (
                <option key={subtopic.id} value={subtopic.id}>
                  {subtopic.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Difficulty
            </span>
            <select
              aria-label="Difficulty"
              data-testid="filter-difficulty"
              value={filters.difficulty ?? ""}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  difficulty:
                    event.target.value === ""
                      ? null
                      : (event.target.value as Difficulty),
                }))
              }
              className={SELECT_CLASS}
            >
              <option value="">All difficulties</option>
              {DIFFICULTY_OPTIONS.map((difficulty) => (
                <option key={difficulty} value={difficulty}>
                  {difficulty}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Attempt status
            </span>
            <select
              aria-label="Attempt status"
              data-testid="filter-attempt-status"
              value={filters.attemptStatus}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  attemptStatus: event.target.value as AttemptStatusFilter,
                }))
              }
              className={SELECT_CLASS}
            >
              {ATTEMPT_STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Latest outcome
            </span>
            <select
              aria-label="Latest outcome"
              data-testid="filter-latest-outcome"
              value={filters.latestOutcome ?? ""}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  latestOutcome:
                    event.target.value === ""
                      ? null
                      : (event.target.value as AttemptOutcome),
                }))
              }
              className={SELECT_CLASS}
            >
              <option value="">All outcomes</option>
              {ATTEMPT_OUTCOMES.map((outcome) => (
                <option key={outcome.id} value={outcome.id}>
                  {outcome.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-secondary">
              Previous experience
            </span>
            <select
              aria-label="Previous experience"
              data-testid="filter-previous-experience"
              value={filters.previousExperience}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  previousExperience: event.target
                    .value as PreviousExperienceFilter,
                }))
              }
              className={SELECT_CLASS}
            >
              {PREVIOUS_EXPERIENCE_FILTER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="problems-match-count"
              aria-live="polite"
              className="font-mono text-xs text-ink-secondary"
            >
              Showing{" "}
              <span className="font-medium text-ink-primary">
                {filteredQuestions.length}
              </span>{" "}
              of{" "}
              <span className="font-medium text-ink-primary">
                {curriculum.questionCount}
              </span>{" "}
              {filteredQuestions.length === 1 ? "problem" : "problems"}
            </span>

            {hasFilters && (
              <div
                data-testid="active-filter-chips"
                className="flex flex-wrap items-center gap-1.5"
              >
                {activeChips.map((chip) => (
                  <FilterChipButton
                    key={chip.id}
                    chip={chip}
                    testId={`filter-chip-${chip.facet}`}
                    variant="bar"
                    onRemove={handleRemoveChip}
                  />
                ))}
              </div>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              data-testid="clear-all-filters"
              onClick={handleClearAll}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors duration-[110ms] ease-out hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Clear all</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onKeyDown={navigateProblemRows}
        data-testid="problems-scroll-container"
        className="flex-1 overflow-y-auto px-2 pb-6 pt-3 sm:px-6"
      >
        {!hydrated || !attemptsHydrated ? (
          <ProblemsTableSkeleton />
        ) : filteredQuestions.length === 0 ? (
          <div
            data-testid="problems-empty-state"
            className="flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-surface px-6 py-12 text-center"
          >
            <FilterX
              aria-hidden="true"
              className="h-7 w-7 text-ink-secondary/70"
            />
            <h2 className="mt-3 text-sm font-semibold text-ink-primary">
              No problems match these filters
            </h2>
            <p className="mt-1 max-w-md text-xs text-ink-secondary">
              Remove one of the active filters below or clear all filters to return to the full {curriculum.questionCount}-problem curriculum.
            </p>
            {activeChips.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {activeChips.map((chip) => (
                  <FilterChipButton
                    key={chip.id}
                    chip={chip}
                    testId={`empty-remove-chip-${chip.facet}`}
                    variant="empty"
                    onRemove={handleRemoveChip}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              data-testid="empty-clear-all-filters"
              onClick={handleClearAll}
              className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-accent/60 bg-accent/15 px-3 text-xs font-medium text-ink-primary transition-colors duration-[110ms] hover:bg-accent/25 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear all filters</span>
            </button>
          </div>
        ) : browseMode === "sequence" ? (
          <CurriculumSequenceTable
            questions={filteredQuestions}
            questionProgressById={progress.byQuestion}
            topicById={topicById}
            sort={sort}
            selectedQuestionId={selectedQuestionId}
            onSortChange={handleSortChange}
            onSelectTopic={handleSelectTopicFromSequence}
            onOpenQuestionDrawer={handleOpenRowDrawer}
          />
        ) : (
          <CurriculumTopicList
            topics={filteredTopics}
            progress={filteredProgress}
            topicById={topicById}
            selectedTopicId={selectedTopicId}
            selectedSubtopicId={selectedSubtopicId}
            selectedQuestionId={selectedQuestionId}
            onSelectTopic={onSelectTopic}
            onSelectSubtopic={onSelectSubtopic}
            onOpenQuestionDrawer={handleOpenRowDrawer}
          />
        )}
      </div>
    </section>
  );
}
