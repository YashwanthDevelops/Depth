"use client";

import { useEffect, useRef } from "react";
import { ChevronRight, ExternalLink, Layers, PanelRightClose, X } from "lucide-react";
import type { TopicDetail } from "@/lib/curriculum/types";
import {
  createEmptyProgressCounts,
  EMPTY_QUESTION_PROGRESS,
  type CurriculumProgress,
} from "@/lib/learning/attempts";
import type {
  FocusReturnTarget,
  TopicPanelFocusReturnTarget,
} from "@/lib/shell/context-panel";
import {
  AttemptOutcomeBadge,
  DifficultyBadge,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
  QuestionStatusIcon,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TopicDetailPanelProps {
  topic: TopicDetail;
  prerequisiteTopics: TopicDetail[];
  topicById: ReadonlyMap<string, TopicDetail>;
  progress: CurriculumProgress;
  pendingFocusTarget?: TopicPanelFocusReturnTarget | null;
  onFocusTargetRestored?: () => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
  onCollapsePanel: () => void;
  onClose: () => void;
}

export function TopicDetailPanel({
  topic,
  prerequisiteTopics,
  topicById,
  progress,
  pendingFocusTarget,
  onFocusTargetRestored,
  onSelectSubtopic,
  onCollapsePanel,
  onClose,
}: TopicDetailPanelProps) {
  const topicProgress =
    progress.byTopic.get(topic.id) ??
    createEmptyProgressCounts(topic.questionCount, topic.priorReviewCount);
  const subtopicProgressById = progress.bySubtopic;
  const questionProgressById = progress.byQuestion;
  const formattedNumber = formatTopicNumber(topic.number);
  const panelRef = useRef<HTMLElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pendingFocusTarget || !panelRef.current) {
      return;
    }

    if (
      typeof pendingFocusTarget.scrollTop === "number" &&
      scrollContainerRef.current
    ) {
      scrollContainerRef.current.scrollTop = pendingFocusTarget.scrollTop;
    }

    const escapedSubtopicId = CSS.escape(pendingFocusTarget.subtopicId);
    const trigger = panelRef.current.querySelector<HTMLButtonElement>(
      `[data-topic-panel-subtopic-trigger="${escapedSubtopicId}"]`,
    );
    if (trigger) {
      const container = scrollContainerRef.current;
      if (typeof pendingFocusTarget.scrollTop !== "number") {
        trigger.scrollIntoView({ block: "nearest", behavior: "auto" });
      } else if (container) {
        const containerRect = container.getBoundingClientRect();
        const triggerRect = trigger.getBoundingClientRect();
        if (
          triggerRect.top < containerRect.top ||
          triggerRect.bottom > containerRect.bottom
        ) {
          trigger.scrollIntoView({ block: "nearest", behavior: "auto" });
        }
      }
      trigger.focus({ preventScroll: true });
      onFocusTargetRestored?.();
    }
  }, [pendingFocusTarget, onFocusTargetRestored, topic.id]);

  return (
    <section
      ref={panelRef}
      data-testid="topic-detail-panel"
      aria-label={`${topic.title} curriculum details`}
      className="flex h-full flex-col bg-sidebar"
    >
      <div className="border-b border-border px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              <span className="font-mono text-ink-primary/85">Topic {formattedNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.region}</span>
            </div>
            <h2 className="mt-1 truncate text-lg font-semibold tracking-tight text-ink-primary">
              {topic.title}
            </h2>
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
              onClick={onClose}
              aria-label="Close topic details"
              className="shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div
            data-testid="topic-coverage-summary"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Coverage</span>
              <span className="text-[10px]">This pass</span>
            </div>
            <div className="mt-1 font-mono text-sm font-medium text-ink-primary">
              {topicProgress.coveredCount} / {topicProgress.totalCount}
            </div>
          </div>

          <div
            data-testid="topic-independent-summary"
            className="rounded-card border border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Independent</span>
              <span className="text-[10px]">Unaided</span>
            </div>
            <div
              className={cn(
                "mt-1 font-mono text-sm font-medium",
                topicProgress.independentCount > 0
                  ? "text-success"
                  : "text-ink-primary",
              )}
            >
              {topicProgress.independentCount} / {topicProgress.totalCount}
            </div>
          </div>

          <div className="rounded-card border border-border bg-surface px-3 py-2">
            <div className="text-[11px] text-ink-secondary">Subtopics</div>
            <div className="mt-1 font-mono text-sm font-medium text-ink-primary">
              {topic.subtopics.length}
            </div>
          </div>

          <div
            data-testid="topic-prior-summary"
            className="rounded-card border border-dashed border-border bg-surface px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Prior solves</span>
              <span className="text-[10px]">Separate</span>
            </div>
            <div className="mt-1 font-mono text-sm font-medium text-ink-primary">
              {topicProgress.priorReviewCount}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-secondary">
          <span className="shrink-0">Prerequisites</span>
          <span className="truncate font-mono text-ink-primary">
            {prerequisiteTopics.length === 0
              ? "None"
              : prerequisiteTopics
                  .map((prereq) => `${formatTopicNumber(prereq.number)} ${prereq.title}`)
                  .join(", ")}
          </span>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        data-testid="topic-detail-scroll-container"
        className="flex-1 overflow-y-auto px-4 py-4"
      >
        <div className="space-y-4">
          {topic.subtopics.map((subtopic) => {
            const subtopicProgress = subtopicProgressById.get(subtopic.id);
            const subtopicCovered = subtopicProgress?.coveredCount ?? 0;

            return (
              <div
                key={subtopic.id}
                data-testid={`subtopic-group-${subtopic.id}`}
                className="space-y-2"
              >
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <button
                    type="button"
                    data-topic-panel-subtopic-trigger={subtopic.id}
                    onClick={() =>
                      onSelectSubtopic(topic.id, subtopic.id, {
                        kind: "topic-panel-subtopic",
                        subtopicId: subtopic.id,
                        scrollTop: scrollContainerRef.current?.scrollTop ?? 0,
                      })
                    }
                    className="group/subtopic flex min-w-0 cursor-pointer items-center gap-2 rounded-control text-left transition-colors duration-[180ms] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                  >
                    <Layers
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary group-hover/subtopic:text-ink-primary"
                      aria-hidden="true"
                    />
                    <h3 className="truncate text-xs font-medium uppercase tracking-wider text-ink-primary group-hover/subtopic:underline">
                      {subtopic.title}
                    </h3>
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-70 transition-transform duration-[180ms] motion-reduce:transition-none group-hover/subtopic:translate-x-0.5 group-hover/subtopic:text-ink-primary"
                      aria-hidden="true"
                    />
                  </button>
                  <span className="shrink-0 font-mono text-xs text-ink-secondary">
                    {subtopicCovered}/{subtopic.questions.length}
                  </span>
                </div>

                <ul className="space-y-2">
                  {subtopic.questions.map((question) => {
                    const questionProgress =
                      questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
                    const latestOutcome = questionProgress.latestAttempt?.outcome ?? null;

                    return (
                      <li
                        key={question.id}
                        data-testid={`question-row-${question.id}`}
                        data-latest-outcome={latestOutcome ?? "none"}
                        className="group flex items-start justify-between gap-2 rounded-card border border-border bg-surface px-3 py-2 transition-[background-color,border-color] duration-[180ms] ease-out motion-reduce:transition-none hover:border-[#364152] hover:bg-surface-elevated"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
                            <QuestionStatusIcon
                              outcome={latestOutcome}
                              className="h-3 w-3"
                              labelled
                            />
                            <span className="font-mono text-ink-primary/85">
                              #{question.practiceNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">LC {question.leetcodeId}</span>
                          </div>
                          <a
                            href={question.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-control text-sm text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                          >
                            <span className="truncate">{question.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-ink-secondary opacity-70 group-hover:opacity-100" />
                          </a>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                            {latestOutcome && (
                              <AttemptOutcomeBadge outcome={latestOutcome} compact />
                            )}
                            <QuestionDependencyCue
                              leetcodeId={question.leetcodeId}
                              topicById={topicById}
                            />
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                          {question.priorReview && (
                            <PriorReviewBadge attempted={Boolean(latestOutcome)} />
                          )}
                          <DifficultyBadge difficulty={question.difficulty} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
