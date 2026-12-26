"use client";

import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Circle, Play, Search } from "lucide-react";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { MistakeLessonState } from "@/lib/knowledge/types";
import {
  deriveMistakeJournalEntries,
  filterMistakeJournalEntries,
  getMistakeCategories,
  getRelatedPracticeQuestionIds,
} from "@/lib/knowledge/mistake-journal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface MistakeJournalWorkspaceProps {
  attempts: readonly AttemptRecord[];
  questionsById: ReadonlyMap<string, PracticeQuestion>;
  mistakeStates: ReadonlyMap<string, MistakeLessonState>;
  concealedQuestionIds: ReadonlySet<string>;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onToggleUnderstood: (entryId: string, understood: boolean, lessonNote?: string) => void;
  onStartPracticeSession: (questionIds: string[]) => void;
  onOpenQuestionNote: (question: PracticeQuestion) => void;
}

export function MistakeJournalWorkspace({
  attempts,
  questionsById,
  mistakeStates,
  concealedQuestionIds,
  isLoading,
  error,
  onRetry,
  onToggleUnderstood,
  onStartPracticeSession,
  onOpenQuestionNote,
}: MistakeJournalWorkspaceProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<"all" | "needs_review" | "understood">("all");
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonDraft, setLessonDraft] = useState("");

  const allEntries = useMemo(
    () => deriveMistakeJournalEntries(attempts, questionsById, mistakeStates, concealedQuestionIds),
    [attempts, questionsById, mistakeStates, concealedQuestionIds],
  );
  const categories = useMemo(() => getMistakeCategories(allEntries), [allEntries]);
  const filteredEntries = useMemo(
    () => filterMistakeJournalEntries(allEntries, { category, status, query }),
    [allEntries, category, status, query],
  );
  const practiceIds = useMemo(
    () => getRelatedPracticeQuestionIds(filteredEntries),
    [filteredEntries],
  );

  const understoodCount = useMemo(
    () => allEntries.filter((e) => e.understood).length,
    [allEntries],
  );

  if (isLoading) {
    return (
      <div data-testid="mistake-journal-loading" className="p-6 text-sm text-ink-secondary">
        Loading Mistake Journal…
      </div>
    );
  }

  return (
    <div
      data-testid="mistake-journal-workspace"
      className="flex h-full flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-sidebar px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
            Mistake Journal
          </h1>
          <p className="text-xs text-ink-secondary">
            {allEntries.length} recorded {allEntries.length === 1 ? "entry" : "entries"} ·{" "}
            {understoodCount} understood · {allEntries.length - understoodCount} to review
          </p>
        </div>
        <Button
          size="sm"
          data-testid="mistake-start-practice"
          disabled={practiceIds.length === 0}
          onClick={() => onStartPracticeSession(practiceIds)}
        >
          <Play className="h-3.5 w-3.5" />
          Start related practice ({practiceIds.length})
        </Button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between border-b border-border bg-surface px-6 py-2 text-xs">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-secondary" />
          <input
            type="search"
            aria-label="Search mistakes"
            data-testid="mistake-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mistakes, reflections, or problems…"
            className="h-8 w-full rounded-control border border-border bg-sidebar pl-8 pr-3 text-xs text-ink-primary placeholder:text-ink-secondary/70 focus:outline-none focus-visible:outline-2 focus-visible:outline-ink-primary"
          />
        </div>

        <select
          aria-label="Filter by mistake category"
          data-testid="mistake-category-filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-8 rounded-control border border-border bg-sidebar px-2.5 text-xs text-ink-primary"
        >
          <option value="all">All categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <div className="flex rounded-control border border-border bg-sidebar p-0.5 text-xs">
          {(
            [
              ["all", "All"],
              ["needs_review", "Needs review"],
              ["understood", "Understood"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatus(id)}
              className={cn(
                "cursor-pointer rounded px-2.5 py-1 font-medium transition-colors",
                status === id
                  ? "bg-surface-elevated text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {allEntries.length === 0 ? (
          <div
            data-testid="mistake-journal-empty"
            className="rounded-card border border-border bg-surface p-8 text-center"
          >
            <p className="text-sm font-medium text-ink-primary">No mistakes recorded yet</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Tag mistakes or add reflections during Solve Sessions to populate your Mistake Journal automatically.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-card border border-border bg-surface p-6 text-center text-xs text-ink-secondary">
            No entries match the current search or filters.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry) => {
              const question = questionsById.get(entry.questionId);
              const isEditing = editingLessonId === entry.id;
              return (
                <article
                  key={entry.id}
                  data-testid="mistake-journal-entry"
                  className={cn(
                    "rounded-card border bg-surface p-4 transition-colors",
                    entry.understood ? "border-success/40" : "border-border",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-border bg-sidebar px-2 py-0.5 text-[11px] font-medium text-accent">
                          {entry.category}
                        </span>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          LC {entry.leetcodeId}
                        </span>
                        <span className="text-sm font-medium text-ink-primary">
                          {entry.questionTitle}
                        </span>
                        {entry.topicTitle && (
                          <span className="text-xs text-ink-secondary">· {entry.topicTitle}</span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {entry.observation}
                      </p>
                      {entry.lessonNote && !isEditing && (
                        <p className="rounded bg-canvas px-2.5 py-1.5 text-xs text-ink-primary">
                          Lesson: {entry.lessonNote}
                        </p>
                      )}
                      {isEditing && (
                        <div className="mt-2 flex flex-col gap-2">
                          <textarea
                            value={lessonDraft}
                            onChange={(e) => setLessonDraft(e.target.value)}
                            placeholder="Write the key takeaway to avoid repeating this mistake..."
                            className="min-h-[60px] w-full rounded-control border border-border bg-sidebar p-2 text-xs text-ink-primary focus:outline-none"
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                onToggleUnderstood(entry.id, entry.understood, lessonDraft.trim());
                                setEditingLessonId(null);
                              }}
                            >
                              Save lesson
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingLessonId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant={entry.understood ? "secondary" : "ghost"}
                        data-testid={`toggle-understood-${entry.id}`}
                        onClick={() => onToggleUnderstood(entry.id, !entry.understood)}
                      >
                        {entry.understood ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                            Understood
                          </>
                        ) : (
                          <>
                            <Circle className="h-3.5 w-3.5" />
                            Mark understood
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingLessonId(entry.id);
                          setLessonDraft(entry.lessonNote ?? "");
                        }}
                      >
                        Lesson
                      </Button>
                      {question && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onOpenQuestionNote(question)}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Note
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onStartPracticeSession([entry.questionId])}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Practice
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
