"use client";

import { ExternalLink, Layers, RotateCcw, X } from "lucide-react";
import type { Difficulty, TopicDetail } from "@/lib/curriculum/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface TopicDetailPanelProps {
  topic: TopicDetail;
  onClose: () => void;
}

function difficultyBadgeVariant(difficulty: Difficulty): "muted" | "default" | "dashed" {
  switch (difficulty) {
    case "Easy":
      return "muted";
    case "Medium":
      return "default";
    case "Hard":
      return "dashed";
  }
}

export function TopicDetailPanel({ topic, onClose }: TopicDetailPanelProps) {
  const formattedNumber = String(topic.number).padStart(2, "0");

  return (
    <section
      data-testid="topic-detail-panel"
      aria-label={`${topic.title} curriculum details`}
      className="flex h-full flex-col bg-[#121212]"
    >
      <div className="border-b border-neutral-800/80 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#A3A3A3]">
              <span className="font-mono text-[#FAFAFA]/80">Topic {formattedNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{topic.region}</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-[#FAFAFA]">
              {topic.title}
            </h2>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close topic details"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-[#A3A3A3]">Questions</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-[#FAFAFA]">
              {topic.questionCount}
            </div>
          </div>
          <div className="rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-[#A3A3A3]">Subtopics</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-[#FAFAFA]">
              {topic.subtopics.length}
            </div>
          </div>
          <div className="rounded-lg border border-neutral-800/80 bg-[#0D0D0D] px-3 py-2">
            <div className="text-[11px] text-[#A3A3A3]">Prior solves</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-[#FAFAFA]">
              {topic.priorReviewCount}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-[#A3A3A3]">
          <span>Prerequisites</span>
          <span className="font-mono text-[#FAFAFA]">
            {topic.prerequisiteTopicIds.length === 0
              ? "None"
              : topic.prerequisiteTopicIds.join(", ")}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="space-y-5">
          {topic.subtopics.map((subtopic) => (
            <div
              key={subtopic.id}
              data-testid={`subtopic-group-${subtopic.id}`}
              className="space-y-2"
            >
              <div className="flex items-center justify-between border-b border-neutral-800/70 pb-1.5">
                <div className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-[#A3A3A3]" />
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#FAFAFA]">
                    {subtopic.title}
                  </h3>
                </div>
                <span className="font-mono text-xs text-[#A3A3A3]">
                  {subtopic.questions.length}
                </span>
              </div>

              <ul className="space-y-1.5">
                {subtopic.questions.map((question) => (
                  <li
                    key={question.id}
                    data-testid={`question-row-${question.id}`}
                    className="group flex items-start justify-between gap-2 rounded-lg border border-neutral-800/70 bg-[#0D0D0D] px-3 py-2 transition-colors hover:border-neutral-700"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] text-[#A3A3A3]">
                        <span className="font-mono text-[#FAFAFA]/75">
                          #{question.practiceNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">LC {question.leetcodeId}</span>
                      </div>
                      <a
                        href={question.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-[#FAFAFA] hover:underline"
                      >
                        <span className="truncate">{question.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-[#A3A3A3] opacity-70 group-hover:opacity-100" />
                      </a>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      {question.priorReview && (
                        <Badge variant="dashed" title="Previously solved — awaiting assessment">
                          <RotateCcw className="h-2.5 w-2.5" />
                          Review
                        </Badge>
                      )}
                      <Badge variant={difficultyBadgeVariant(question.difficulty)}>
                        {question.difficulty}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
