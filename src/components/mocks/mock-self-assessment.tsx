"use client";

import { useState } from "react";
import { CheckCircle2, Clock, EyeOff, History, Lock, Play } from "lucide-react";
import {
  ATTEMPT_OUTCOMES,
  getAttemptOutcomeMeta,
  type AttemptOutcome,
} from "@/lib/learning/attempts";
import {
  canSaveAssessmentDraft,
  type MockAssessmentDraft,
  type MockHistoryEntry,
  type SaveMockAssessmentResult,
} from "@/lib/mocks/mock-assessment";
import { formatMockDurationMs, type MockSession } from "@/lib/mocks/mock-session";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MockSelfAssessmentPanelProps {
  session: MockSession;
  draft: MockAssessmentDraft | undefined;
  savedEntry: MockHistoryEntry | undefined;
  onStartOrResume: () => void;
  onUpdateQuestion: (
    itemId: string,
    patch: { outcome?: AttemptOutcome | null; note?: string },
  ) => void;
  onUpdatePairNote: (note: string) => void;
  onSave: () => SaveMockAssessmentResult;
  onInterrupt?: () => void;
}

export function MockSelfAssessmentPanel({
  session,
  draft,
  savedEntry,
  onStartOrResume,
  onUpdateQuestion,
  onUpdatePairNote,
  onSave,
  onInterrupt,
}: MockSelfAssessmentPanelProps) {
  const [error, setError] = useState<string | null>(null);
  const submission = session.submission;

  if (!submission) return null;

  if (savedEntry) {
    return (
      <section
        data-testid="mock-assessment-saved"
        aria-label={`Saved assessment for ${savedEntry.label}`}
        className="space-y-3 rounded-card border border-success/40 bg-surface p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-ink-primary">
                Assessment saved · {savedEntry.label}
              </h3>
            </div>
            <p className="text-xs text-ink-secondary tabular-nums">
              Timing study day: <strong className="text-ink-primary">{savedEntry.timingStudyDay}</strong>{" "}
              · Deadline:{" "}
              <strong className="capitalize text-ink-primary">{savedEntry.deadlineOutcome}</strong>{" "}
              · Attempted: {savedEntry.summary.attemptedCount}, Untouched:{" "}
              {savedEntry.summary.untouchedCount} · Independent:{" "}
              {savedEntry.summary.independentCount}, Assisted/failed:{" "}
              {savedEntry.summary.assistedOrFailedCount}
            </p>
          </div>
          <span className="rounded-control bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success capitalize">
            {savedEntry.summary.pairOutcome}
          </span>
        </div>

        <ul className="divide-y divide-border rounded-control border border-border">
          {savedEntry.questions.map((q, idx) => (
            <li
              key={q.itemId}
              data-testid={`mock-saved-q-${idx + 1}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink-primary">{q.label}</span>
                  {q.attempted && q.outcome ? (
                    <>
                      <span className="rounded-control bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                        {getAttemptOutcomeMeta(q.outcome).shortLabel}
                      </span>
                      {q.releasedToRevision && (
                        <span className="rounded-control bg-surface-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary">
                          Released to Revision
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-control bg-surface-subtle px-1.5 py-0.5 text-[10px] text-ink-muted">
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      Untouched · concealed
                    </span>
                  )}
                </div>
                {q.attempted && q.note && (
                  <p className="text-[11px] text-ink-secondary">{q.note}</p>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-ink-secondary tabular-nums">
                <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                {formatMockDurationMs(q.activeMs)}
              </span>
            </li>
          ))}
        </ul>

        {savedEntry.pairNote && (
          <p className="rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
            <strong className="font-medium text-ink-primary">Pair note:</strong>{" "}
            {savedEntry.pairNote}
          </p>
        )}

        <p className="text-[11px] text-ink-muted">
          Kept separate from practice coverage, independent progress and mastery. Later ordinary
          reviews in Revision cannot rewrite this mock result.
        </p>
      </section>
    );
  }

  const readyToSave = canSaveAssessmentDraft(session, draft);
  const attemptedQuestions = submission.questions.filter((q) => q.attempted);

  const handleSave = () => {
    setError(null);
    const res = onSave();
    if (!res.ok) {
      setError(res.message);
    }
  };

  if (!draft) {
    return (
      <section
        data-testid="mock-assessment-cta"
        aria-label={`Self-assess ${submission.label}`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent/40 bg-surface px-5 py-4"
      >
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink-primary">
            Self-assess {submission.label}
          </h3>
          <p className="text-xs text-ink-secondary">
            Record outcomes for attempted questions only ({attemptedQuestions.length}/2 attempted).
            Untouched questions stay concealed and out of Revision.
          </p>
        </div>
        <Button
          size="sm"
          data-testid="mock-assessment-start"
          onClick={onStartOrResume}
        >
          <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Start assessment
        </Button>
      </section>
    );
  }

  return (
    <section
      data-testid="mock-self-assessment-panel"
      aria-label={`Self-assessment for ${submission.label}`}
      className="space-y-4 rounded-card border border-accent/40 bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink-primary">
              Self-assessment · {submission.label}
            </h3>
          </div>
          <p className="text-xs text-ink-secondary tabular-nums">
            Deadline status:{" "}
            <strong className="capitalize text-ink-primary">
              {submission.outcome === "expired" ? "Expired at deadline" : "Submitted within deadline"}
            </strong>{" "}
            · Active time: {formatMockDurationMs(submission.elapsedActiveMs)}. Progress is saved
            automatically so you can interrupt and resume anytime.
          </p>
        </div>
        {onInterrupt && (
          <Button
            size="sm"
            variant="secondary"
            data-testid="mock-assessment-interrupt"
            onClick={onInterrupt}
          >
            Save draft &amp; close
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          data-testid="mock-assessment-error"
          className="rounded-control border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink-primary"
        >
          {error}
        </div>
      )}

      <div className="space-y-3">
        {submission.questions.map((q, idx) => {
          const qDraft = draft.questions[q.itemId];
          const selectedOutcome = qDraft?.outcome ?? null;
          const note = qDraft?.note ?? "";

          if (!q.attempted) {
            return (
              <div
                key={q.itemId}
                data-testid={`mock-assess-q-${idx + 1}`}
                data-attempted="false"
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-subtle px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <EyeOff className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className="font-medium text-ink-primary">{q.label}</span>
                  <span className="rounded-control border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                    Untouched
                  </span>
                </div>
                <div className="flex items-center gap-3 text-ink-muted tabular-nums">
                  <span>{formatMockDurationMs(q.activeMs)}</span>
                  <span>Content concealed · not released to Revision</span>
                </div>
              </div>
            );
          }

          return (
            <fieldset
              key={q.itemId}
              data-testid={`mock-assess-q-${idx + 1}`}
              data-attempted="true"
              className="space-y-3 rounded-control border border-border bg-canvas px-4 py-3"
            >
              <legend className="sr-only">Assess {q.label}</legend>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink-primary">{q.label}</span>
                  <span
                    className={cn(
                      "rounded-control px-1.5 py-0.5 text-[10px] font-medium",
                      q.markedDone
                        ? "bg-success/15 text-success"
                        : "bg-accent/15 text-accent",
                    )}
                  >
                    {q.markedDone ? "Marked complete" : "Attempted"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-ink-secondary tabular-nums">
                  <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                  Time spent: {formatMockDurationMs(q.activeMs)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                {ATTEMPT_OUTCOMES.map((meta) => {
                  const selected = selectedOutcome === meta.id;
                  return (
                    <button
                      key={meta.id}
                      type="button"
                      data-testid={`mock-assess-q-${idx + 1}-outcome-${meta.id}`}
                      aria-pressed={selected}
                      onClick={() => onUpdateQuestion(q.itemId, { outcome: meta.id })}
                      className={cn(
                        "rounded-control border px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        selected
                          ? "border-accent bg-accent/15 text-ink-primary"
                          : "border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary",
                      )}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              <label className="block space-y-1 text-[11px] text-ink-secondary">
                <span>Reflection note (optional)</span>
                <textarea
                  rows={2}
                  data-testid={`mock-assess-q-${idx + 1}-note`}
                  value={note}
                  onChange={(e) => onUpdateQuestion(q.itemId, { note: e.target.value })}
                  placeholder="What went well or tripped you up on this question?"
                  className="w-full resize-y rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </label>
            </fieldset>
          );
        })}
      </div>

      <label className="block space-y-1 text-[11px] text-ink-secondary">
        <span>Pair summary note (optional)</span>
        <textarea
          rows={2}
          data-testid="mock-assessment-pair-note"
          value={draft.pairNote}
          onChange={(e) => onUpdatePairNote(e.target.value)}
          placeholder="Notes on pacing, switching, or time allocation across the pair..."
          className="w-full resize-y rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-ink-muted">
          {attemptedQuestions.length === 0
            ? "Both questions are untouched. Saving records an untouched mock entry and releases 0 items to Revision."
            : readyToSave
              ? `Ready to save 1 mock history entry and release ${attemptedQuestions.length} attempted question(s) to Revision.`
              : "Select an outcome for every attempted question to save."}
        </span>
        <Button
          size="sm"
          data-testid="mock-assessment-save"
          disabled={!readyToSave}
          onClick={handleSave}
        >
          Save assessment
        </Button>
      </div>
    </section>
  );
}

interface MockHistoryListProps {
  history: readonly MockHistoryEntry[];
  onSelectSlot?: (slotId: string) => void;
}

export function MockHistoryList({ history, onSelectSlot }: MockHistoryListProps) {
  if (history.length === 0) return null;

  const sorted = [...history].sort((a, b) => b.endedAtMs - a.endedAtMs);

  return (
    <section
      data-testid="mock-history-list"
      aria-label="Mock history"
      className="space-y-2"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Mock History
        </h2>
        <span className="text-[11px] text-ink-muted tabular-nums">
          {history.length} saved {history.length === 1 ? "entry" : "entries"} · separate from practice totals
        </span>
      </div>
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        <ul className="divide-y divide-border">
          {sorted.map((entry) => (
            <li
              key={entry.id}
              data-testid={`mock-history-entry-${String(entry.pairOrder).padStart(2, "0")}`}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-primary">{entry.label}</span>
                  <span className="rounded-control bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium capitalize text-ink-secondary">
                    {entry.deadlineOutcome}
                  </span>
                  <span className="rounded-control bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium capitalize text-accent">
                    {entry.summary.pairOutcome}
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary tabular-nums">
                  Timing day {entry.timingStudyDay} · {formatMockDurationMs(entry.elapsedActiveMs)}{" "}
                  active · {entry.summary.attemptedCount} attempted, {entry.summary.untouchedCount}{" "}
                  untouched · {entry.summary.independentCount} independent
                </p>
              </div>
              {onSelectSlot && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onSelectSlot(entry.slotId)}
                  className="h-6 px-2 text-[10px]"
                >
                  View
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
