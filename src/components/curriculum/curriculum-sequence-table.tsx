"use client";

import { ExternalLink } from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  type QuestionProgress,
} from "@/lib/learning/attempts";
import {
  AttemptOutcomeBadge,
  DifficultyBadge,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "./curriculum-badges";

interface CurriculumSequenceTableProps {
  questions: PracticeQuestion[];
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  topicById: ReadonlyMap<string, TopicDetail>;
  onSelectTopic: (topicId: string) => void;
}

export function CurriculumSequenceTable({
  questions,
  questionProgressById,
  topicById,
  onSelectTopic,
}: CurriculumSequenceTableProps) {
  return (
    <div
      data-testid="curriculum-sequence-view"
      className="overflow-hidden rounded-xl border border-neutral-800/80 bg-surface"
    >
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-neutral-800/80 bg-[#0D0D0D] text-[11px] uppercase tracking-wider text-ink-secondary">
            <th className="w-16 px-3 py-2.5 font-medium">#</th>
            <th className="px-3 py-2.5 font-medium">Question</th>
            <th className="w-64 px-3 py-2.5 font-medium">Topic · Subtopic</th>
            <th className="w-24 px-3 py-2.5 font-medium">Difficulty</th>
            <th className="w-40 px-3 py-2.5 font-medium">Pass status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/60">
          {questions.map((question) => {
            const questionProgress =
              questionProgressById.get(question.id) ?? EMPTY_QUESTION_PROGRESS;
            const latestOutcome = questionProgress.latestAttempt?.outcome ?? null;

            return (
              <tr
                key={question.id}
                data-testid={`sequence-row-${question.id}`}
                data-practice-number={question.practiceNumber}
                data-prior-review={question.priorReview ? "true" : "false"}
                data-latest-outcome={latestOutcome ?? "none"}
                className="group transition-colors motion-reduce:transition-none hover:bg-[#171717]"
              >
                <td className="px-3 py-2 font-mono text-ink-secondary">
                  #{question.practiceNumber}
                </td>

                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-secondary">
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
                </td>

                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onSelectTopic(question.topicId)}
                    className="inline-flex max-w-full items-center gap-1 text-left text-xs text-ink-secondary hover:text-ink-primary"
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
                      <span className="text-[11px] text-ink-secondary">Not started</span>
                    )}
                    {question.priorReview && <PriorReviewBadge />}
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
