"use client";

import { ArrowUpRight, ChevronRight, ExternalLink, History, Layers } from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  type CurriculumProgress,
} from "@/lib/learning/attempts";
import type { FocusReturnTarget } from "@/lib/shell/context-panel";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  AttemptOutcomeBadge,
  DifficultyBadge,
  formatCount,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
  QuestionStatusIcon,
} from "./curriculum-badges";

interface CurriculumTopicListProps {
  topics: TopicDetail[];
  progress: CurriculumProgress;
  topicById: ReadonlyMap<string, TopicDetail>;
  selectedTopicId: string | null;
  selectedSubtopicId: string | null;
  selectedQuestionId?: string | null;
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
  onOpenQuestionDrawer: (question: PracticeQuestion) => void;
}

export function CurriculumTopicList({
  topics,
  progress,
  topicById,
  selectedTopicId,
  selectedSubtopicId,
  selectedQuestionId = null,
  onSelectTopic,
  onSelectSubtopic,
  onOpenQuestionDrawer,
}: CurriculumTopicListProps) {
  const {
    byTopic: topicProgressById,
    bySubtopic: subtopicProgressById,
    byQuestion: questionProgressById,
  } = progress;

  return (
    <div data-testid="curriculum-topics-view" className="space-y-1.5">
      {topics.map((topic) => {
        const isSelected = selectedTopicId === topic.id;
        const topicProgress = topicProgressById.get(topic.id);
        const topicCovered = topicProgress?.coveredCount ?? 0;
        const topicIndependent = topicProgress?.independentCount ?? 0;

        return (
          <article
            key={topic.id}
            data-testid={`curriculum-topic-${topic.id}`}
            className={cn(
              "overflow-hidden rounded-card border bg-surface transition-[border-color,box-shadow] duration-[110ms] motion-reduce:transition-none",
              isSelected
                ? "border-accent ring-1 ring-accent/35"
                : "border-border",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-sidebar px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-secondary">
                  <span className="font-mono text-ink-primary/85">
                    Topic {formatTopicNumber(topic.number)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{topic.region}</span>
                </div>
                <button
                  type="button"
                  data-curriculum-topic-trigger={topic.id}
                  onClick={() =>
                    onSelectTopic(topic.id, {
                      kind: "curriculum-topic",
                      topicId: topic.id,
                    })
                  }
                  className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-control text-left text-sm font-semibold tracking-tight text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                >
                  <span>{topic.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-ink-secondary" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink-secondary">
                <span>
                  {topicCovered}/{topic.questionCount} this pass
                </span>
                <span aria-hidden="true">·</span>
                <span className={cn(topicIndependent > 0 && "text-success")}>
                  {topicIndependent} independent
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatCount(topic.questionCount, "problem")} ·{" "}
                  {formatCount(topic.subtopics.length, "subtopic")}
                </span>
                {topic.priorReviewCount > 0 && (
                  <Badge
                    variant="dashed"
                    title="Problems solved before this pass. Only current attempts count toward progress."
                    className="font-mono"
                  >
                    <History className="h-2.5 w-2.5" aria-hidden="true" />
                    {topic.priorReviewCount} prior
                  </Badge>
                )}
              </div>
            </div>

            <div className="divide-y divide-border/70">
              {topic.subtopics.map((subtopic) => {
                const subtopicProgress = subtopicProgressById.get(subtopic.id);
                const subtopicCovered = subtopicProgress?.coveredCount ?? 0;
                const subtopicIndependent = subtopicProgress?.independentCount ?? 0;
                const subtopicTotal = subtopic.questions.length;
                const assistedOrFailed = Math.max(0, subtopicCovered - subtopicIndependent);
                const independentPct = subtopicTotal > 0 ? (subtopicIndependent / subtopicTotal) * 100 : 0;
                const assistedPct = subtopicTotal > 0 ? (assistedOrFailed / subtopicTotal) * 100 : 0;

                return (
                  <div
                    key={subtopic.id}
                    data-testid={`curriculum-subtopic-${subtopic.id}`}
                    className="px-2 py-2 sm:px-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        data-curriculum-subtopic-trigger={subtopic.id}
                        data-selected={selectedSubtopicId === subtopic.id ? "true" : "false"}
                        onClick={() =>
                          onSelectSubtopic(topic.id, subtopic.id, {
                            kind: "curriculum-subtopic",
                            subtopicId: subtopic.id,
                          })
                        }
                        className={cn(
                          "group/subtopic inline-flex cursor-pointer items-center gap-2 rounded-control text-left transition-colors duration-[110ms] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                          selectedSubtopicId === subtopic.id && "text-accent",
                        )}
                      >
                        <Layers
                          className={cn(
                            "h-3.5 w-3.5 group-hover/subtopic:text-ink-primary",
                            selectedSubtopicId === subtopic.id
                              ? "text-accent"
                              : "text-ink-secondary",
                          )}
                          aria-hidden="true"
                        />
                        <h2 className="text-xs font-medium uppercase tracking-wider text-ink-primary group-hover/subtopic:underline">
                          {subtopic.title}
                        </h2>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-ink-secondary opacity-70 transition-transform duration-[110ms] motion-reduce:transition-none group-hover/subtopic:translate-x-0.5 group-hover/subtopic:text-ink-primary"
                          aria-hidden="true"
                        />
                      </button>
                      <div className="flex items-center gap-2.5">
                        <div
                          data-testid={`subtopic-progress-bar-${subtopic.id}`}
                          aria-hidden="true"
                          className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-border/60 sm:flex"
                        >
                          {independentPct > 0 && (
                            <span
                              className="h-full bg-status-optimal"
                              style={{ width: `${independentPct}%` }}
                            />
                          )}
                          {assistedPct > 0 && (
                            <span
                              className="h-full bg-status-assisted"
                              style={{ width: `${assistedPct}%` }}
                            />
                          )}
                        </div>
                        <span className="font-mono text-xs tabular-nums text-ink-secondary">
                          {subtopicCovered}/{subtopicTotal}
                        </span>
                      </div>
                    </div>

                    <ul className="divide-y divide-border/40">
                      {subtopic.questions.map((question) => {
                        const questionProgress =
                          questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
                        const latestOutcome =
                          questionProgress.latestAttempt?.outcome ?? null;
                        const isQuestionSelected = selectedQuestionId === question.id;

                        return (
                          <li
                            key={question.id}
                            data-testid={`topic-question-row-${question.id}`}
                            data-practice-number={question.practiceNumber}
                            data-latest-outcome={latestOutcome ?? "none"}
                            data-selected={isQuestionSelected ? "true" : "false"}
                            onClick={() => onOpenQuestionDrawer(question)}
                            className={cn(
                              "group flex min-h-10 cursor-pointer flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 rounded-control px-2.5 py-1.5 text-xs transition-colors duration-[110ms] ease-out motion-reduce:transition-none hover:bg-surface-elevated",
                              isQuestionSelected && "bg-accent/10",
                            )}
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <QuestionStatusIcon outcome={latestOutcome} labelled />
                              <span className="w-10 shrink-0 font-mono tabular-nums text-ink-secondary">
                                #{question.practiceNumber}
                              </span>
                              <span className="w-14 shrink-0 font-mono text-[11px] tabular-nums text-ink-secondary">
                                LC {question.leetcodeId}
                              </span>
                              <button
                                type="button"
                                data-problems-row-trigger={question.id}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onOpenQuestionDrawer(question);
                                }}
                                className="cursor-pointer rounded-control text-left text-[length:var(--type-row-title-size)] text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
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
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-control text-ink-secondary/70 transition-colors duration-[110ms] hover:bg-surface hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                              </a>
                              <QuestionDependencyCue
                                leetcodeId={question.leetcodeId}
                                topicById={topicById}
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                              {latestOutcome && (
                                <AttemptOutcomeBadge outcome={latestOutcome} compact />
                              )}
                              {question.priorReview && (
                                <PriorReviewBadge
                                  compact
                                  attempted={Boolean(latestOutcome)}
                                />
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
          </article>
        );
      })}
    </div>
  );
}
