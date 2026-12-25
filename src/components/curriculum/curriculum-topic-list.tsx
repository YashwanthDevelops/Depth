"use client";

import { ArrowUpRight, ChevronRight, ExternalLink, History, Layers } from "lucide-react";
import type { TopicDetail } from "@/lib/curriculum/types";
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
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
}

export function CurriculumTopicList({
  topics,
  progress,
  topicById,
  selectedTopicId,
  selectedSubtopicId,
  onSelectTopic,
  onSelectSubtopic,
}: CurriculumTopicListProps) {
  const {
    byTopic: topicProgressById,
    bySubtopic: subtopicProgressById,
    byQuestion: questionProgressById,
  } = progress;
  return (
    <div data-testid="curriculum-topics-view" className="space-y-4">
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
              "overflow-hidden rounded-card border bg-surface transition-[border-color,box-shadow] duration-[180ms] motion-reduce:transition-none",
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

                return (
                  <div
                    key={subtopic.id}
                    data-testid={`curriculum-subtopic-${subtopic.id}`}
                    className="px-4 py-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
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
                          "group/subtopic inline-flex cursor-pointer items-center gap-2 rounded-control text-left transition-colors duration-[180ms] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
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
                          className="h-3.5 w-3.5 text-ink-secondary opacity-70 transition-transform duration-[180ms] motion-reduce:transition-none group-hover/subtopic:translate-x-0.5 group-hover/subtopic:text-ink-primary"
                          aria-hidden="true"
                        />
                      </button>
                      <span className="font-mono text-xs text-ink-secondary">
                        {subtopicCovered}/{subtopic.questions.length}
                      </span>
                    </div>

                    <ul className="space-y-1">
                      {subtopic.questions.map((question) => {
                        const questionProgress =
                          questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
                        const latestOutcome =
                          questionProgress.latestAttempt?.outcome ?? null;

                        return (
                          <li
                            key={question.id}
                            data-testid={`topic-question-row-${question.id}`}
                            data-practice-number={question.practiceNumber}
                            data-latest-outcome={latestOutcome ?? "none"}
                            className="group flex min-h-11 items-center justify-between gap-3 rounded-control border border-border/70 bg-sidebar px-3 py-2 text-xs transition-[background-color,border-color] duration-[180ms] ease-out motion-reduce:transition-none hover:border-[#364152] hover:bg-surface-elevated"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <QuestionStatusIcon outcome={latestOutcome} labelled />
                              <span className="w-10 shrink-0 font-mono text-ink-secondary">
                                #{question.practiceNumber}
                              </span>
                              <span className="w-16 shrink-0 font-mono text-[11px] text-ink-secondary">
                                LC {question.leetcodeId}
                              </span>
                              <a
                                href={question.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-control text-sm text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                              >
                                <span>{question.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-ink-secondary opacity-65 group-hover:opacity-100" />
                              </a>
                              <QuestionDependencyCue
                                leetcodeId={question.leetcodeId}
                                topicById={topicById}
                              />
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {latestOutcome && (
                                <AttemptOutcomeBadge outcome={latestOutcome} compact />
                              )}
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
          </article>
        );
      })}
    </div>
  );
}
