"use client";

import { useMemo, useState } from "react";
import { Play, Plus, Search, Trash2 } from "lucide-react";
import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import {
  computeWeakPatterns,
  createPatternEntry,
  searchPatterns,
} from "@/lib/knowledge/patterns";
import { STARTER_JAVA_TEMPLATES } from "@/lib/knowledge/java-templates";
import type { UseStudyLibraryReturn } from "@/lib/storage/use-study-library";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export interface PatternsWorkspaceProps {
  curriculum: PracticeCurriculum;
  library: UseStudyLibraryReturn;
  attempts: readonly AttemptRecord[];
  concealedQuestionIds: ReadonlySet<string>;
  onOpenQuestion: (question: PracticeQuestion) => void;
  onPracticePattern?: (questionIds: string[], patternName: string) => void;
  onOpenTemplate?: (templateId: string) => void;
}

export function PatternsWorkspace({
  curriculum,
  library,
  attempts,
  concealedQuestionIds,
  onOpenQuestion,
  onPracticePattern,
  onOpenTemplate,
}: PatternsWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [cuesInput, setCuesInput] = useState("");
  const [mistakeTagsInput, setMistakeTagsInput] = useState("");
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [questionFilter, setQuestionFilter] = useState("");

  const questionById = useMemo(
    () => new Map(curriculum.orderedQuestions.map((q) => [q.id, q])),
    [curriculum.orderedQuestions],
  );

  const visiblePatterns = useMemo(
    () => searchPatterns(library.patterns, searchQuery, concealedQuestionIds),
    [library.patterns, searchQuery, concealedQuestionIds],
  );

  const weakPatterns = useMemo(
    () => computeWeakPatterns(library.patterns, attempts, concealedQuestionIds),
    [library.patterns, attempts, concealedQuestionIds],
  );

  const candidateQuestions = useMemo(() => {
    const q = questionFilter.trim().toLowerCase();
    return curriculum.orderedQuestions
      .filter((item) => !concealedQuestionIds.has(item.id))
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          String(item.leetcodeId).includes(q),
      )
      .slice(0, 8);
  }, [curriculum.orderedQuestions, concealedQuestionIds, questionFilter]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    const entry = createPatternEntry({
      id: makeId("pat"),
      name,
      summary,
      recognitionCues: cuesInput.split(","),
      mistakeTags: mistakeTagsInput.split(","),
      questionIds: selectedQuestionIds,
      templateIds: selectedTemplateIds,
    });
    await library.savePattern(entry);
    setName("");
    setSummary("");
    setCuesInput("");
    setMistakeTagsInput("");
    setSelectedQuestionIds([]);
    setSelectedTemplateIds([]);
    setQuestionFilter("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold text-ink-primary">Reusable Patterns</h1>
            <p className="text-xs text-ink-secondary">
              Link recognition cues, questions, Java templates and mistake tags for targeted weak-pattern practice.
            </p>
          </div>
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-secondary" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patterns or cues…"
              className="rounded-md border border-border bg-canvas py-1.5 pl-8 pr-2 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
            />
          </label>
        </div>

        <div className="grid gap-3 rounded-md border border-border bg-canvas p-3 md:grid-cols-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Pattern name (e.g. Monotonic Stack)"
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
          />
          <input
            type="text"
            value={cuesInput}
            onChange={(e) => setCuesInput(e.target.value)}
            placeholder="Recognition cues (comma separated)"
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
          />
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Short summary / invariant"
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
          />
          <input
            type="text"
            value={mistakeTagsInput}
            onChange={(e) => setMistakeTagsInput(e.target.value)}
            placeholder="Mistake tags (comma separated)"
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
          />

          <div className="space-y-1.5">
            <input
              type="text"
              value={questionFilter}
              onChange={(e) => setQuestionFilter(e.target.value)}
              placeholder="Associate questions (search title or LC #)…"
              className="w-full rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {candidateQuestions.map((q) => {
                const active = selectedQuestionIds.includes(q.id);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() =>
                      setSelectedQuestionIds((prev) =>
                        active ? prev.filter((id) => id !== q.id) : [...prev, q.id],
                      )
                    }
                    className={cn(
                      "rounded border px-1.5 py-0.5 text-[11px]",
                      active
                        ? "border-accent/50 bg-accent/15 text-accent"
                        : "border-border text-ink-secondary hover:text-ink-primary",
                    )}
                  >
                    LC {q.leetcodeId} · {q.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-ink-secondary">Link Java templates</span>
            <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
              {STARTER_JAVA_TEMPLATES.map((tpl) => {
                const active = selectedTemplateIds.includes(tpl.id);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      setSelectedTemplateIds((prev) =>
                        active ? prev.filter((id) => id !== tpl.id) : [...prev, tpl.id],
                      )
                    }
                    className={cn(
                      "rounded border px-1.5 py-0.5 text-[11px]",
                      active
                        ? "border-accent/50 bg-accent/15 text-accent"
                        : "border-border text-ink-secondary hover:text-ink-primary",
                    )}
                  >
                    {tpl.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between md:col-span-2">
            <span className="text-[11px] text-ink-secondary">
              {selectedQuestionIds.length} questions · {selectedTemplateIds.length} templates selected
            </span>
            <Button type="button" size="sm" className="h-8 text-xs" onClick={handleCreate} disabled={!name.trim()}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              Save pattern
            </Button>
          </div>
        </div>
      </section>

      {weakPatterns.length > 0 ? (
        <section className="space-y-2 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Targeted Weak-Pattern Practice
          </h2>
          <div className="grid gap-2 md:grid-cols-2">
            {weakPatterns.map((wp) => (
              <div
                key={wp.pattern.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border bg-canvas p-3 text-xs"
              >
                <div>
                  <div className="font-medium text-ink-primary">{wp.pattern.name}</div>
                  <div className="text-[11px] text-ink-secondary">
                    {wp.strugglingCount} struggling · {wp.practiceQuestionIds.length} practice targets
                  </div>
                </div>
                {onPracticePattern ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 shrink-0 text-xs"
                    onClick={() => onPracticePattern(wp.practiceQuestionIds, wp.pattern.name)}
                  >
                    <Play className="mr-1 h-3 w-3" />
                    Practice
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-2">
        {visiblePatterns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface p-6 text-center text-xs text-ink-secondary md:col-span-2">
            No patterns yet. Create one above to connect recognition cues, questions, templates and mistakes.
          </div>
        ) : (
          visiblePatterns.map((pat) => (
            <article
              key={pat.id}
              className="space-y-2.5 rounded-lg border border-border bg-surface p-4 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink-primary">{pat.name}</h3>
                  {pat.summary ? <p className="mt-0.5 text-ink-secondary">{pat.summary}</p> : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-ink-secondary hover:text-ink-primary"
                  aria-label={`Delete pattern ${pat.name}`}
                  onClick={() => void library.deletePattern(pat.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>

              {pat.recognitionCues.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {pat.recognitionCues.map((cue) => (
                    <span
                      key={cue}
                      className="rounded border border-border bg-canvas px-1.5 py-0.5 text-[10px] text-ink-primary"
                    >
                      Cue: {cue}
                    </span>
                  ))}
                </div>
              ) : null}

              {pat.questionIds.length > 0 ? (
                <div className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-ink-secondary">
                    Linked questions ({pat.questionIds.length})
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {pat.questionIds.map((qid) => {
                      const q = questionById.get(qid);
                      if (!q) return null;
                      return (
                        <button
                          key={qid}
                          type="button"
                          onClick={() => onOpenQuestion(q)}
                          className="rounded border border-border bg-canvas px-2 py-0.5 text-[11px] text-ink-primary hover:border-accent/50 hover:text-accent"
                        >
                          LC {q.leetcodeId} · {q.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {pat.templateIds.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {pat.templateIds.map((tid) => {
                    const tpl = STARTER_JAVA_TEMPLATES.find((t) => t.id === tid);
                    if (!tpl) return null;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onOpenTemplate?.(tid)}
                        className="rounded border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[10px] text-accent hover:bg-accent/20"
                      >
                        {tpl.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {pat.mistakeTags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {pat.mistakeTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-dashed border-border px-1.5 py-0.5 text-[10px] text-ink-secondary"
                    >
                      Mistake: {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
