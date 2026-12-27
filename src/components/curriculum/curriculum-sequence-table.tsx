"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from "lucide-react";
import type {
  ProblemsSortField,
  ProblemsSortState,
} from "@/lib/curriculum/problems-filter";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  type QuestionProgress,
} from "@/lib/learning/attempts";
import type { FocusReturnTarget } from "@/lib/shell/context-panel";
import { cn } from "@/lib/utils";
import {
  AttemptOutcomeBadge,
  DifficultyBadge,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
  QuestionStatusIcon,
} from "./curriculum-badges";

interface CurriculumSequenceTableProps {
  questions: PracticeQuestion[];
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  topicById: ReadonlyMap<string, TopicDetail>;
  sort: ProblemsSortState;
  selectedQuestionId?: string | null;
  onSortChange: (field: ProblemsSortField) => void;
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onOpenQuestionDrawer: (question: PracticeQuestion) => void;
}

const SORTABLE_COLUMNS: readonly {
  field: ProblemsSortField;
  label: string;
  widthClass: string;
}[] = [
  { field: "sequence", label: "#", widthClass: "w-16" },
  { field: "title", label: "Question", widthClass: "" },
  { field: "topic", label: "Topic · Subtopic", widthClass: "w-64" },
  { field: "difficulty", label: "Difficulty", widthClass: "w-28" },
  { field: "status", label: "Pass status", widthClass: "w-56" },
] as const;

function SortIndicator({
  active,
  direction,
}: {
  active: boolean;
  direction: "asc" | "desc";
}) {
  if (!active) {
    return (
      <ArrowUpDown
        aria-hidden="true"
        className="h-3 w-3 shrink-0 text-ink-secondary/45"
      />
    );
  }
  return direction === "asc" ? (
    <ArrowUp aria-hidden="true" className="h-3 w-3 shrink-0 text-ink-primary" />
  ) : (
    <ArrowDown
      aria-hidden="true"
      className="h-3 w-3 shrink-0 text-ink-primary"
    />
  );
}

export function CurriculumSequenceTable({
  questions,
  questionProgressById,
  topicById,
  sort,
  selectedQuestionId = null,
  onSortChange,
  onSelectTopic,
  onOpenQuestionDrawer,
}: CurriculumSequenceTableProps) {
  return (
    <div
      data-testid="curriculum-sequence-view"
      className="rounded-card border border-border bg-surface overflow-clip"
    >
      <table className="w-full border-collapse text-left text-xs">
        <thead
          data-testid="problems-table-header"
          className="sticky top-0 z-10 bg-sidebar shadow-[inset_0_-1px_0_var(--color-border)]"
        >
          <tr className="h-10 text-[11px] uppercase tracking-wider text-ink-secondary">
            {SORTABLE_COLUMNS.map((column) => {
              const isActive = sort.field === column.field;
              const ariaSort = isActive
                ? sort.direction === "asc"
                  ? "ascending"
                  : "descending"
                : "none";

              return (
                <th
                  key={column.field}
                  scope="col"
                  aria-sort={ariaSort}
                  className={cn("px-3 py-2 font-medium", column.widthClass)}
                >
                  <button
                    type="button"
                    data-testid={`sort-col-${column.field}`}
                    onClick={() => onSortChange(column.field)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 rounded-control px-1 py-0.5 uppercase tracking-wider transition-colors duration-[180ms] ease-out hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                      isActive ? "text-ink-primary" : "text-ink-secondary",
                    )}
                  >
                    <span>{column.label}</span>
                    <SortIndicator active={isActive} direction={sort.direction} />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {questions.map((question) => {
            const questionProgress =
              questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
            const latestOutcome = questionProgress.latestAttempt?.outcome ?? null;
            const isSelected = selectedQuestionId === question.id;

            return (
              <tr
                key={question.id}
                data-testid={`sequence-row-${question.id}`}
                data-practice-number={question.practiceNumber}
                data-prior-review={question.priorReview ? "true" : "false"}
                data-latest-outcome={latestOutcome ?? "none"}
                data-selected={isSelected ? "true" : "false"}
                onClick={() => onOpenQuestionDrawer(question)}
                className={cn(
                  "group h-[var(--density-table-row-h)] cursor-pointer transition-colors duration-[180ms] ease-out motion-reduce:transition-none hover:bg-surface-elevated",
                  isSelected && "bg-accent/10",
                )}
              >
                <td className="px-3 py-[var(--density-table-cell-py)] font-mono text-ink-secondary">
                  #{question.practiceNumber}
                </td>

                <td className="px-3 py-[var(--density-table-cell-py)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[length:var(--type-row-meta-size)] text-ink-secondary">
                      LC {question.leetcodeId}
                    </span>
                    <button
                      type="button"
                      data-problems-row-trigger={question.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenQuestionDrawer(question);
                      }}
                      className="cursor-pointer rounded-control text-left text-[length:var(--type-row-title-size)] leading-snug text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                    >
                      {question.title}
                    </button>
                    <a
                      href={question.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      aria-label={`Open ${question.title} on LeetCode`}
                      title="Open on LeetCode"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-control text-ink-secondary/70 transition-colors duration-[180ms] hover:bg-surface hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <QuestionDependencyCue
                      leetcodeId={question.leetcodeId}
                      topicById={topicById}
                    />
                  </div>
                </td>

                <td className="px-3 py-2">
                  <button
                    type="button"
                    data-problems-row-topic-trigger={question.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectTopic(question.topicId, {
                        kind: "problems-row-topic",
                        questionId: question.id,
                      });
                    }}
                    className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-control text-left text-xs text-ink-secondary transition-colors duration-[180ms] hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                  >
                    <span className="font-mono text-ink-primary/80">
                      {formatTopicNumber(question.topicNumber)}
                    </span>
                    <span className="truncate font-medium text-ink-primary/90">
                      {question.topicTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{question.subtopicTitle}</span>
                  </button>
                </td>

                <td className="px-3 py-2">
                  <DifficultyBadge difficulty={question.difficulty} />
                </td>

                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {latestOutcome ? (
                      <AttemptOutcomeBadge outcome={latestOutcome} compact />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary">
                        <QuestionStatusIcon outcome={null} className="h-3 w-3" />
                        <span>Not started</span>
                      </span>
                    )}
                    {question.priorReview && (
                      <PriorReviewBadge
                        compact
                        attempted={Boolean(latestOutcome)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
