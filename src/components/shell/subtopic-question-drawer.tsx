"use client";

import { useEffect, useRef } from "react";
import { ExternalLink, Layers, X } from "lucide-react";
import type { TopicDetail } from "@/lib/curriculum/types";
import type { ResolvedSubtopicDrawerData } from "@/lib/shell/context-panel";
import {
  DifficultyBadge,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";

interface SubtopicQuestionDrawerProps {
  drawerData: ResolvedSubtopicDrawerData;
  topicById: ReadonlyMap<string, TopicDetail>;
  returnLabel: string;
  onClose: () => void;
}

export function SubtopicQuestionDrawer({
  drawerData,
  topicById,
  returnLabel,
  onClose,
}: SubtopicQuestionDrawerProps) {
  const {
    topic,
    subtopic,
    subtopicOrder,
    subtopicTotal,
    practiceRangeLabel,
    priorReviewCount,
  } = drawerData;
  const drawerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    drawerRef.current?.focus({ preventScroll: true });
  }, [subtopic.id]);

  const formattedTopicNumber = formatTopicNumber(topic.number);

  return (
    <section
      ref={drawerRef}
      tabIndex={-1}
      data-testid="subtopic-question-drawer"
      data-topic-id={topic.id}
      data-subtopic-id={subtopic.id}
      aria-label={`${subtopic.title} question drawer`}
      className="flex h-full flex-col bg-surface outline-none"
    >
      <div className="border-b border-neutral-800/80 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
              <span className="font-mono text-ink-primary/80">
                Topic {formattedTopicNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Subtopic {subtopicOrder}/{subtopicTotal}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
              <h2 className="truncate text-lg font-semibold tracking-tight text-ink-primary">
                {subtopic.title}
              </h2>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            data-testid="close-subtopic-drawer"
            onClick={onClose}
            aria-label="Close question drawer"
            title={`Close and return to ${returnLabel} (Esc)`}
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-ink-secondary">Questions</div>
            <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono">
              <span className="text-sm font-medium text-ink-primary">
                {subtopic.questions.length}
              </span>
              {practiceRangeLabel && (
                <span className="truncate text-[10px] text-ink-secondary">
                  {practiceRangeLabel}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-ink-secondary">This pass</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              0 / {subtopic.questions.length}
            </div>
          </div>

          <div className="rounded-lg border border-dashed border-neutral-800 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-ink-secondary">Prior solves</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {priorReviewCount}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-ink-secondary">
          <span>
            Returns to <span className="text-ink-primary">{returnLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-neutral-800 bg-[#0B0B0B] px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
              Esc
            </kbd>
            <span>Close</span>
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <ul
          aria-label={`${subtopic.title} practice questions`}
          className="space-y-2"
        >
          {subtopic.questions.map((question) => (
            <li
              key={question.id}
              data-testid={`question-row-${question.id}`}
              data-practice-number={question.practiceNumber}
              data-leetcode-id={question.leetcodeId}
              data-difficulty={question.difficulty}
              data-prior-review={question.priorReview ? "true" : "false"}
              className="group rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3.5 py-2.5 transition-colors motion-reduce:transition-none hover:border-neutral-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-ink-secondary">
                  <span className="font-mono text-ink-primary/80">
                    #{question.practiceNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">LC {question.leetcodeId}</span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {question.priorReview && <PriorReviewBadge />}
                  <DifficultyBadge difficulty={question.difficulty} />
                </div>
              </div>

              <div className="mt-1.5">
                <a
                  href={question.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open on LeetCode in a new tab"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm font-medium text-ink-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                >
                  <span className="truncate">{question.title}</span>
                  <ExternalLink
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-75 transition-opacity motion-reduce:transition-none group-hover:opacity-100"
                  />
                </a>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
                <span>
                  {question.priorReview
                    ? "Prior solve · awaiting review"
                    : "No prior solve"}
                </span>
                <QuestionDependencyCue
                  leetcodeId={question.leetcodeId}
                  topicById={topicById}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
