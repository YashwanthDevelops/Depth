"use client";

import { useEffect, useRef } from "react";
import { ExternalLink, Layers, PanelRightClose, X } from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  ATTEMPT_OUTCOMES,
  EMPTY_QUESTION_PROGRESS,
  isIndependentOutcome,
  type AttemptOutcome,
  type ProgressCounts,
  type QuestionProgress,
} from "@/lib/learning/attempts";
import type {
  FocusQuestionSource,
  ResolvedSubtopicDrawerData,
} from "@/lib/shell/context-panel";
import {
  AttemptOutcomeBadge,
  AttemptOutcomeIcon,
  DifficultyBadge,
  formatCount,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SubtopicQuestionDrawerProps {
  drawerData: ResolvedSubtopicDrawerData;
  topicById: ReadonlyMap<string, TopicDetail>;
  subtopicProgress: ProgressCounts;
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  activeQuestionId?: string | null;
  activeQuestionSource?: FocusQuestionSource | null;
  returnLabel: string;
  onRecordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
  ) => void;
  onCollapsePanel: () => void;
  onClose: () => void;
}

export function SubtopicQuestionDrawer({
  drawerData,
  topicById,
  subtopicProgress,
  questionProgressById,
  activeQuestionId = null,
  activeQuestionSource = null,
  returnLabel,
  onRecordAttempt,
  onCollapsePanel,
  onClose,
}: SubtopicQuestionDrawerProps) {
  const {
    topic,
    subtopic,
    subtopicOrder,
    subtopicTotal,
    practiceRangeLabel,
  } = drawerData;
  const drawerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    drawerRef.current?.focus({ preventScroll: true });
  }, [subtopic.id, activeQuestionId]);

  useEffect(() => {
    if (!activeQuestionId || !drawerRef.current) {
      return;
    }
    const escapedQuestionId = CSS.escape(activeQuestionId);
    const activeRow = drawerRef.current.querySelector<HTMLElement>(
      `[data-testid="question-row-${escapedQuestionId}"]`,
    );
    activeRow?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [activeQuestionId, subtopic.id]);

  const formattedTopicNumber = formatTopicNumber(topic.number);

  return (
    <section
      ref={drawerRef}
      tabIndex={-1}
      data-testid="subtopic-question-drawer"
      data-topic-id={topic.id}
      data-subtopic-id={subtopic.id}
      aria-label={`${subtopic.title} question drawer`}
      className="flex h-full flex-col bg-sidebar outline-none"
    >
      <div className="border-b border-border px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
              <span className="font-mono text-ink-primary/85">
                Topic {formattedTopicNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Subtopic {subtopicOrder}/{subtopicTotal}
              </span>
              {practiceRangeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{practiceRangeLabel}</span>
                </>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <h2 className="truncate text-lg font-semibold tracking-tight text-ink-primary">
                {subtopic.title}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="collapse-right-panel"
              onClick={onCollapsePanel}
              aria-label="Collapse right panel"
              title="Collapse right panel"
              className="shrink-0"
            >
              <PanelRightClose className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="close-subtopic-drawer"
              onClick={onClose}
              aria-label="Close question drawer"
              title={`Close and return to ${returnLabel} (Esc)`}
              className="shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div
            data-testid="drawer-coverage-summary"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Coverage</span>
              <span className="text-[10px]">Pass</span>
            </div>
            <div className="mt-1 font-mono text-sm font-medium text-ink-primary">
              {subtopicProgress.coveredCount} / {subtopicProgress.totalCount}
            </div>
          </div>

          <div
            data-testid="drawer-independent-summary"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Independent</span>
              <span className="text-[10px]">Unaided</span>
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-sm font-medium",
                subtopicProgress.independentCount > 0
                  ? "text-success"
                  : "text-ink-primary",
              )}
            >
              {subtopicProgress.independentCount} / {subtopicProgress.totalCount}
            </div>
          </div>

          <div
            data-testid="drawer-prior-summary"
            className="rounded-card border border-dashed border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Prior solves</span>
              <span className="text-[10px]">Separate</span>
            </div>
            <div className="mt-1 font-mono text-sm font-medium text-ink-primary">
              {subtopicProgress.priorReviewCount}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
          <span className="truncate">
            Returns to <span className="text-ink-primary">{returnLabel}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1">
            <kbd className="rounded-[4px] border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
              Esc
            </kbd>
            <span>Close</span>
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <ul
          aria-label={`${subtopic.title} practice questions`}
          className="space-y-3"
        >
          {subtopic.questions.map((question) => {
            const questionProgress =
              questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
            const latestOutcome = questionProgress.latestAttempt?.outcome ?? null;
            const isActiveQuestion = activeQuestionId === question.id;

            return (
              <li
                key={question.id}
                data-testid={`question-row-${question.id}`}
                data-practice-number={question.practiceNumber}
                data-leetcode-id={question.leetcodeId}
                data-difficulty={question.difficulty}
                data-prior-review={question.priorReview ? "true" : "false"}
                data-covered={questionProgress.covered ? "true" : "false"}
                data-independent={questionProgress.independent ? "true" : "false"}
                data-latest-outcome={latestOutcome ?? "none"}
                data-attempt-count={questionProgress.attemptCount}
                data-active-question={isActiveQuestion ? "true" : "false"}
                className={cn(
                  "group rounded-card border p-3 transition-[background-color,border-color,box-shadow] duration-[180ms] ease-out motion-reduce:transition-none",
                  isActiveQuestion
                    ? "border-accent bg-surface-elevated ring-1 ring-accent/35"
                    : "border-border bg-surface hover:border-[#364152] hover:bg-surface-elevated/80",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                    <span className="font-mono text-ink-primary/85">
                      #{question.practiceNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">LC {question.leetcodeId}</span>
                    {isActiveQuestion && (
                      <span
                        data-testid="active-question-source-badge"
                        className="rounded-[4px] border border-accent/50 bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
                      >
                        {activeQuestionSource === "search" ? "From Search" : "From Today"}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {question.priorReview && <PriorReviewBadge />}
                    <DifficultyBadge difficulty={question.difficulty} />
                  </div>
                </div>

                <div className="mt-2">
                  <a
                    href={question.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open on LeetCode in a new tab"
                    className="inline-flex max-w-full items-center gap-1.5 rounded-control text-sm font-medium text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                  >
                    <span className="truncate">{question.title}</span>
                    <ExternalLink
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-75 transition-opacity duration-[180ms] motion-reduce:transition-none group-hover:opacity-100"
                    />
                  </a>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
                  <div
                    data-testid={`question-status-${question.id}`}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {latestOutcome ? (
                      <>
                        <AttemptOutcomeBadge outcome={latestOutcome} />
                        <span className="font-mono text-[10px] text-ink-secondary">
                          {formatCount(questionProgress.attemptCount, "attempt")}
                        </span>
                        {questionProgress.independent &&
                          !isIndependentOutcome(latestOutcome) && (
                            <span className="text-[10px] text-success">
                              · Unaided pass
                            </span>
                          )}
                      </>
                    ) : (
                      <span>Not attempted this pass</span>
                    )}
                  </div>

                  <QuestionDependencyCue
                    leetcodeId={question.leetcodeId}
                    topicById={topicById}
                  />
                </div>

                <div className="mt-1 text-[11px] text-ink-secondary">
                  {question.priorReview
                    ? latestOutcome
                      ? "Prior solve · kept separate from this pass"
                      : "Prior solve · awaiting review"
                    : "No prior solve"}
                </div>

                <div
                  role="group"
                  aria-label={`Record attempt for ${question.title}`}
                  className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3"
                >
                  {ATTEMPT_OUTCOMES.map((outcome) => {
                    const isLatest = latestOutcome === outcome.id;
                    return (
                      <button
                        key={outcome.id}
                        type="button"
                        data-testid={`record-attempt-${question.id}-${outcome.id}`}
                        data-outcome={outcome.id}
                        data-latest={isLatest ? "true" : "false"}
                        onClick={() => onRecordAttempt(question, outcome.id)}
                        className={cn(
                          "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-control border px-2.5 py-2 text-left text-[11px] font-medium leading-tight transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                          outcome.id === "could_not_solve" && "border-dashed",
                          isLatest && outcome.independent
                            ? "border-success/60 bg-success/15 text-success"
                            : isLatest
                              ? "border-accent/70 bg-accent/15 text-ink-primary"
                              : "border-border bg-sidebar text-ink-secondary hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary",
                        )}
                      >
                        <AttemptOutcomeIcon
                          outcome={outcome.id}
                          className={cn(
                            "h-3 w-3 shrink-0",
                            isLatest && outcome.independent && "text-success",
                          )}
                        />
                        <span className="truncate">{outcome.label}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
