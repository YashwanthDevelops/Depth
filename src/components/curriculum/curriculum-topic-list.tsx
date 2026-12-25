"use client";

import { ArrowUpRight, ChevronRight, ExternalLink, Layers, RotateCcw } from "lucide-react";
import type { TopicDetail } from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  type ProgressCounts,
  type QuestionProgress,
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
} from "./curriculum-badges";

interface CurriculumTopicListProps {
  topics: TopicDetail[];
  topicProgressById: ReadonlyMap<string, ProgressCounts>;
  subtopicProgressById: ReadonlyMap<string, ProgressCounts>;
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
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
  topicProgressById,
  subtopicProgressById,
  questionProgressById,
  topicById,
  selectedTopicId,
  selectedSubtopicId,
  onSelectTopic,
  onSelectSubtopic,
}: CurriculumTopicListProps) {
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
              "overflow-hidden rounded-xl border bg-surface",
              isSelected ? "border-neutral-500" : "border-neutral-800/80",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800/80 bg-[#0D0D0D] px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-secondary">
                  <span className="font-mono text-ink-primary/80">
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
                  className="mt-0.5 inline-flex items-center gap-1.5 text-left text-sm font-semibold tracking-tight text-ink-primary hover:underline"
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
                    title="Prior solves awaiting assessment (not credited to this pass)"
                    className="font-mono"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    {topic.priorReviewCount} prior
                  </Badge>
                )}
              </div>
            </div>

            <div className="divide-y divide-neutral-800/60">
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
                          "group/subtopic inline-flex cursor-pointer items-center gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400",
                          selectedSubtopicId === subtopic.id && "text-ink-primary",
                        )}
                      >
                        <Layers
                          className="h-3.5 w-3.5 text-ink-secondary group-hover/subtopic:text-ink-primary"
                          aria-hidden="true"
                        />
                        <h2 className="text-xs font-medium uppercase tracking-wider text-ink-primary group-hover/subtopic:underline">
                          {subtopic.title}
                        </h2>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-ink-secondary opacity-70 transition-transform motion-reduce:transition-none group-hover/subtopic:translate-x-0.5 group-hover/subtopic:text-ink-primary"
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
                            className="group flex items-center justify-between gap-3 rounded-lg border border-neutral-800/60 bg-[#0B0B0B] px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none hover:border-neutral-700"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                                className="inline-flex items-center gap-1 text-sm text-ink-primary hover:underline"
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
                              {question.priorReview && <PriorReviewBadge />}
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
