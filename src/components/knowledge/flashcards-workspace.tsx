"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Eye, RotateCcw } from "lucide-react";
import type { FlashcardRating, KnowledgeNote } from "@/lib/knowledge/types";
import {
  buildFlashcardDeck,
  rateFlashcard,
  summarizeFlashcardDeck,
} from "@/lib/knowledge/flashcards";
import type { UseStudyLibraryReturn } from "@/lib/storage/use-study-library";
import { Button } from "@/components/ui/button";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export interface FlashcardsWorkspaceProps {
  notes: readonly KnowledgeNote[];
  library: UseStudyLibraryReturn;
  concealedQuestionIds: ReadonlySet<string>;
}

export function FlashcardsWorkspace({
  notes,
  library,
  concealedQuestionIds,
}: FlashcardsWorkspaceProps) {
  const [revealed, setRevealed] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  const deck = useMemo(
    () => buildFlashcardDeck(notes, library.flashcardSchedules, concealedQuestionIds, nowIso),
    [notes, library.flashcardSchedules, concealedQuestionIds, nowIso],
  );
  const summary = useMemo(() => summarizeFlashcardDeck(deck), [deck]);
  const dueCards = useMemo(() => deck.filter((c) => c.isDue), [deck]);
  const currentCard = dueCards[0] ?? null;

  const handleRate = useCallback(
    async (rating: FlashcardRating) => {
      if (!currentCard) return;
      const stamped = new Date().toISOString();
      const { schedule, event } = rateFlashcard(currentCard, rating, makeId("fcrev"), stamped);
      await library.recordFlashcardOutcome(schedule, event);
      setRevealed(false);
      setSessionReviewed((c) => c + 1);
      setNowIso(stamped);
    },
    [currentCard, library],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (!currentCard) return;
      if (e.key === " " || e.key === "Enter") {
        if (!revealed) {
          e.preventDefault();
          setRevealed(true);
        }
      } else if (revealed && e.key === "1") {
        e.preventDefault();
        void handleRate("forgot");
      } else if (revealed && e.key === "2") {
        e.preventDefault();
        void handleRate("partial");
      } else if (revealed && e.key === "3") {
        e.preventDefault();
        void handleRate("remembered");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, revealed, handleRate]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Total cards", value: summary.total },
          { label: "Due now", value: summary.due },
          { label: "New cards", value: summary.newCount },
          { label: "Reviewed this session", value: sessionReviewed },
        ].map((stat) => (
          <div key={stat.label} className="rounded-lg border border-border bg-surface p-3">
            <div className="text-[11px] text-ink-secondary">{stat.label}</div>
            <div className="mt-1 font-mono text-xl font-semibold text-ink-primary">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-md border border-border bg-surface px-3 py-2 text-xs text-ink-secondary">
        Prompts are generated from your personal note sections (approach, complexity, edge cases). Recall ratings are scheduled separately and never alter full-solve mastery or spaced-repetition attempts.
      </div>

      {currentCard ? (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
            <span className="rounded border border-border bg-canvas px-2 py-0.5 font-mono uppercase">
              {currentCard.kind.replace(/_/g, " ")}
            </span>
            <span>{currentCard.noteTitle}</span>
          </div>

          <h2 className="text-lg font-medium leading-snug text-ink-primary">
            {currentCard.prompt}
          </h2>

          {revealed ? (
            <div className="space-y-4">
              <div className="whitespace-pre-wrap rounded-lg border border-border bg-canvas p-4 text-sm leading-relaxed text-ink-primary">
                {currentCard.answer}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 text-xs"
                  onClick={() => void handleRate("forgot")}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Forgot (1)
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 text-xs"
                  onClick={() => void handleRate("partial")}
                >
                  Partial (2)
                </Button>
                <Button
                  type="button"
                  className="h-10 bg-accent text-xs font-medium text-canvas hover:bg-accent/90"
                  onClick={() => void handleRate("remembered")}
                >
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Remembered (3)
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              className="h-11 text-sm"
              onClick={() => setRevealed(true)}
            >
              <Eye className="mr-2 h-4 w-4" />
              Reveal answer (Space)
            </Button>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
          <h2 className="text-sm font-semibold text-ink-primary">
            {summary.total === 0
              ? "No flashcards yet"
              : "All due recall cards complete"}
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            {summary.total === 0
              ? "Add approach, complexity, or edge-case content to a note to generate flashcards."
              : "Your recall history is saved separately from full-solve mastery."}
          </p>
        </section>
      )}

      {library.flashcardReviews.length > 0 ? (
        <section className="space-y-2 rounded-lg border border-border bg-surface p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Recent Recall History ({library.flashcardReviews.length})
          </h3>
          <div className="space-y-1">
            {library.flashcardReviews.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded border border-border/60 bg-canvas px-3 py-1.5 text-xs"
              >
                <span className="truncate font-mono text-ink-primary">{ev.cardId}</span>
                <div className="flex shrink-0 items-center gap-3 text-[11px]">
                  <span className="capitalize text-ink-secondary">{ev.rating}</span>
                  <span className="font-mono text-accent">→ {ev.nextIntervalDays}d</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
