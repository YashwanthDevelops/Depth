"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  GitBranch,
  Layers,
  ListOrdered,
  RotateCcw,
} from "lucide-react";
import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  TopicDetail,
} from "@/lib/curriculum/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PracticeCurriculumViewProps {
  curriculum: PracticeCurriculum;
  selectedTopicId: string | null;
  onSelectTopic: (topicId: string) => void;
}

type BrowseMode = "sequence" | "topics";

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

function formatTopicNumber(num: number): string {
  return String(num).padStart(2, "0");
}

function QuestionDependencyCue({
  question,
  topicById,
}: {
  question: PracticeQuestion;
  topicById: ReadonlyMap<string, TopicDetail>;
}) {
  if (question.recommendedAfterPracticeNumber === null) {
    return null;
  }

  const depTitles = question.prerequisiteTopicIds
    .map((id) => topicById.get(id)?.title)
    .filter((title): title is string => Boolean(title));
  const depSuffix = depTitles.length > 0 ? ` · ${depTitles.join(", ")}` : "";

  return (
    <Badge
      variant="dashed"
      title={question.studyNote ?? `Recommended after #${question.recommendedAfterPracticeNumber}`}
      className="font-mono text-[10px]"
    >
      <GitBranch className="h-2.5 w-2.5 text-ink-secondary" />
      After #{question.recommendedAfterPracticeNumber}
      {depSuffix}
    </Badge>
  );
}

export function PracticeCurriculumView({
  curriculum,
  selectedTopicId,
  onSelectTopic,
}: PracticeCurriculumViewProps) {
  const [browseMode, setBrowseMode] = useState<BrowseMode>("sequence");
  const [priorOnly, setPriorOnly] = useState(false);

  const topicById = useMemo(
    () => new Map(curriculum.topics.map((topic) => [topic.id, topic])),
    [curriculum.topics],
  );

  const visibleSequenceQuestions = useMemo(
    () =>
      priorOnly
        ? curriculum.orderedQuestions.filter((question) => question.priorReview)
        : curriculum.orderedQuestions,
    [curriculum.orderedQuestions, priorOnly],
  );

  const visibleTopics = useMemo(() => {
    if (!priorOnly) {
      return curriculum.topics;
    }

    return curriculum.topics
      .map((topic) => {
        const subtopics = topic.subtopics
          .map((subtopic) => ({
            ...subtopic,
            questions: subtopic.questions.filter((question) => question.priorReview),
          }))
          .filter((subtopic) => subtopic.questions.length > 0);
        return {
          ...topic,
          subtopics,
        };
      })
      .filter((topic) => topic.subtopics.length > 0);
  }, [curriculum.topics, priorOnly]);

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

          <div className="flex flex-wrap items-center gap-2">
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

            <button
              type="button"
              aria-pressed={priorOnly}
              onClick={() => setPriorOnly((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
                priorOnly
                  ? "border-neutral-500 bg-neutral-800 text-ink-primary"
                  : "border-dashed border-neutral-800 bg-canvas text-ink-secondary hover:border-neutral-600 hover:text-ink-primary",
              )}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Prior solves only</span>
              <span className="font-mono text-[11px]">{curriculum.priorReviewCount}</span>
            </button>
          </div>
        </div>

        <div
          data-testid="curriculum-summary"
          className="mt-4 grid grid-cols-5 gap-2.5"
        >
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
            <div className="text-[11px] text-ink-secondary">This pass</div>
            <div className="mt-0.5 font-mono text-sm font-medium text-ink-primary">
              {curriculum.completedThisPassCount} / {curriculum.questionCount}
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
              {curriculum.priorReviewCount}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {browseMode === "sequence" ? (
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
                {visibleSequenceQuestions.map((question) => (
                  <tr
                    key={question.id}
                    data-testid={`sequence-row-${question.id}`}
                    data-practice-number={question.practiceNumber}
                    data-prior-review={question.priorReview ? "true" : "false"}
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
                        {question.premium && (
                          <Badge variant="muted" className="text-[10px]">
                            Premium
                          </Badge>
                        )}
                        <QuestionDependencyCue question={question} topicById={topicById} />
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
                      <Badge variant={difficultyBadgeVariant(question.difficulty)}>
                        {question.difficulty}
                      </Badge>
                    </td>

                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-ink-secondary">Not started</span>
                        {question.priorReview && (
                          <Badge
                            variant="dashed"
                            title="Previously solved — awaiting assessment (not credited to this pass)"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Review
                          </Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div data-testid="curriculum-topics-view" className="space-y-4">
            {visibleTopics.map((topic) => {
              const isSelected = selectedTopicId === topic.id;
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
                        onClick={() => onSelectTopic(topic.id)}
                        className="mt-0.5 inline-flex items-center gap-1.5 text-left text-sm font-semibold tracking-tight text-ink-primary hover:underline"
                      >
                        <span>{topic.title}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-ink-secondary" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink-secondary">
                      <span>0/{topic.questionCount} this pass</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {topic.questionCount} problems · {topic.subtopics.length} subtopics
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
                    {topic.subtopics.map((subtopic) => (
                      <div
                        key={subtopic.id}
                        data-testid={`curriculum-subtopic-${subtopic.id}`}
                        className="px-4 py-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Layers className="h-3.5 w-3.5 text-ink-secondary" />
                            <h2 className="text-xs font-medium uppercase tracking-wider text-ink-primary">
                              {subtopic.title}
                            </h2>
                          </div>
                          <span className="font-mono text-xs text-ink-secondary">
                            {subtopic.questions.length}
                          </span>
                        </div>

                        <ul className="space-y-1">
                          {subtopic.questions.map((question) => (
                            <li
                              key={question.id}
                              data-testid={`topic-question-row-${question.id}`}
                              data-practice-number={question.practiceNumber}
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
                                {question.premium && (
                                  <Badge variant="muted" className="text-[10px]">
                                    Premium
                                  </Badge>
                                )}
                                <QuestionDependencyCue
                                  question={question}
                                  topicById={topicById}
                                />
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {question.priorReview && (
                                  <Badge
                                    variant="dashed"
                                    title="Previously solved — awaiting assessment (not credited to this pass)"
                                  >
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
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
