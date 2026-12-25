"use client";

import { useState } from "react";
import { Layers, ListOrdered } from "lucide-react";
import type { PracticeCurriculum, TopicDetail } from "@/lib/curriculum/types";
import type { CurriculumProgress } from "@/lib/learning/attempts";
import type { FocusReturnTarget } from "@/lib/shell/context-panel";
import { cn } from "@/lib/utils";
import { CurriculumSequenceTable } from "./curriculum-sequence-table";
import { CurriculumTopicList } from "./curriculum-topic-list";

interface PracticeCurriculumViewProps {
  curriculum: PracticeCurriculum;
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

type BrowseMode = "sequence" | "topics";

export function PracticeCurriculumView({
  curriculum,
  progress,
  topicById,
  selectedTopicId,
  selectedSubtopicId,
  onSelectTopic,
  onSelectSubtopic,
}: PracticeCurriculumViewProps) {
  const [browseMode, setBrowseMode] = useState<BrowseMode>("sequence");
  const { coveredCount, independentCount, priorReviewCount } = progress.overall;

  return (
    <section
      data-testid="practice-curriculum-view"
      aria-label="Complete practice curriculum"
      className="flex h-full flex-col overflow-hidden bg-canvas"
    >
      <div className="shrink-0 border-b border-neutral-800/80 bg-surface px-6 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-ink-primary">
              Practice Curriculum
            </h1>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Curated practice sequence · Prior solves tracked separately from this pass
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Curriculum view mode"
            className="inline-flex rounded-lg border border-neutral-800 bg-canvas p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === "sequence"}
              onClick={() => setBrowseMode("sequence")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none",
                browseMode === "sequence"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span>Original sequence</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === "topics"}
              onClick={() => setBrowseMode("topics")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none",
                browseMode === "topics"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>By topic</span>
            </button>
          </div>
        </div>

        <div data-testid="curriculum-summary" className="mt-4 grid grid-cols-5 gap-2.5">
          <div
            data-testid="summary-topics"
            className="rounded-lg border border-neutral-800/80 bg-[#0B0B0B] px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Topics</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.topicCount}
            </div>
          </div>

          <div
            data-testid="summary-subtopics"
            className="rounded-lg border border-neutral-800/80 bg-[#0B0B0B] px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Subtopics</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.subtopicCount}
            </div>
          </div>

          <div
            data-testid="summary-questions"
            className="rounded-lg border border-neutral-800/80 bg-[#0B0B0B] px-3 py-2"
          >
            <div className="text-[11px] text-ink-secondary">Practice questions</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.questionCount}
            </div>
          </div>

          <div
            data-testid="summary-this-pass"
            className="rounded-lg border border-neutral-800/80 bg-[#0B0B0B] px-3 py-2"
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
            className="rounded-lg border border-dashed border-neutral-800 bg-[#0B0B0B] px-3 py-2"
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
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {browseMode === "sequence" ? (
          <CurriculumSequenceTable
            questions={curriculum.orderedQuestions}
            questionProgressById={progress.byQuestion}
            topicById={topicById}
            onSelectTopic={onSelectTopic}
          />
        ) : (
          <CurriculumTopicList
            topics={curriculum.topics}
            topicProgressById={progress.byTopic}
            subtopicProgressById={progress.bySubtopic}
            questionProgressById={progress.byQuestion}
            topicById={topicById}
            selectedTopicId={selectedTopicId}
            selectedSubtopicId={selectedSubtopicId}
            onSelectTopic={onSelectTopic}
            onSelectSubtopic={onSelectSubtopic}
          />
        )}
      </div>
    </section>
  );
}
