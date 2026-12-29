"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, Calendar, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ATTEMPT_OUTCOMES,
  getAttemptOutcomeMeta,
  isIndependentOutcome,
  type AttemptOutcome,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  COVERAGE_MILESTONE_DURATION_MS,
  detectSessionCoverageMilestones,
  shouldPlayMilestoneAnimation,
  type CoverageMilestone,
} from "@/lib/learning/session-summary";
import { activities, totals, type SolveSession } from "@/lib/learning/solve-session";
import { MASTERY_LABELS } from "@/lib/learning/spaced-repetition";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { clock, type Workspace } from "./session-model";

const playedMilestoneSessions = new Set<string>();

function outcomeGlyph(outcome: AttemptOutcome): { symbol: string; className: string } {
  switch (outcome) {
    case "confident_and_optimal":
      return { symbol: "✓", className: "text-status-optimal" };
    case "independent_with_difficulty":
      return { symbol: "◒", className: "text-status-independent" };
    case "solved_with_help":
      return { symbol: "◐", className: "text-status-assisted" };
    case "could_not_solve":
      return { symbol: "×", className: "text-status-unsolved" };
  }
}

function CoverageMilestoneBanner({
  milestone,
  animate,
}: {
  milestone: CoverageMilestone;
  animate: boolean;
}) {
  const scopeLabel = milestone.kind === "topic" ? "Topic coverage" : "Subtopic coverage";
  return (
    <div
      data-testid="coverage-milestone-banner"
      data-milestone-id={milestone.id}
      data-milestone-animated={animate ? "true" : "false"}
      data-milestone-duration-ms={COVERAGE_MILESTONE_DURATION_MS}
      className="rounded-control border border-status-optimal/40 bg-surface-elevated/60 px-3.5 py-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 40 40"
            className="h-10 w-10 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="20"
              cy="20"
              r="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-border"
            />
            <circle
              cx="20"
              cy="20"
              r="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="106.81"
              strokeDashoffset="0"
              className={
                animate
                  ? "text-status-optimal milestone-ring-animate"
                  : "text-status-optimal"
              }
            />
          </svg>
          <svg
            viewBox="0 0 20 20"
            className={
              animate
                ? "absolute h-4 w-4 text-status-optimal milestone-check-animate"
                : "absolute h-4 w-4 text-status-optimal"
            }
            aria-hidden="true"
          >
            <path
              d="M4.5 10.5L8.2 14.2L15.5 6.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-status-optimal">
              {scopeLabel} milestone
            </span>
            <strong className="text-sm text-ink-primary">{milestone.title}</strong>
          </div>
          <p className="text-xs text-ink-secondary">
            <span className="font-mono tabular-nums text-ink-primary">
              {milestone.coveredCount}/{milestone.totalCount} covered
            </span>
            {" · "}
            <span className="font-mono tabular-nums">
              {milestone.masteredCount}/{milestone.totalCount} mastered
            </span>
            {" · Mastery stays distinct and is earned through independent reviews."}
          </p>
        </div>

        {milestone.nextLabel && (
          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 32 12"
              className="h-3 w-8 shrink-0"
              aria-hidden="true"
            >
              <line
                x1="0"
                y1="6"
                x2="28"
                y2="6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="28"
                strokeDashoffset="0"
                className={
                  animate
                    ? "text-status-independent milestone-next-animate"
                    : "text-status-independent"
                }
              />
            </svg>
            <div
              className={
                animate
                  ? "flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 text-xs text-ink-primary milestone-next-tile-animate"
                  : "flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 text-xs text-ink-primary"
              }
            >
              <span className="text-ink-secondary">Next</span>
              <ArrowRight size={12} className="text-status-independent" />
              <span className="font-medium">{milestone.nextLabel}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SessionSummary({
  session: s,
  model,
  liveEndedSessionId,
  isLatest = false,
}: {
  session: SolveSession;
  model: Workspace;
  liveEndedSessionId: string | null;
  isLatest?: boolean;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [viewMode, setViewMode] = useState<"ledger" | "timeline">("ledger");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lastEdit, setLastEdit] = useState<{ attemptId: string; previous: AttemptRecord } | null>(
    null,
  );

  const canonicalById = useMemo(
    () => new Map(model.canonicalAttempts.map((a) => [a.id, a])),
    [model.canonicalAttempts],
  );
  const effectiveAttempts = useMemo(
    () =>
      s.attempts
        .map((a) => canonicalById.get(a.id) ?? a)
        .filter((a) => !a.deletedAt),
    [s.attempts, canonicalById],
  );
  const deletedAttempts = useMemo(
    () =>
      s.attempts
        .map((a) => canonicalById.get(a.id) ?? a)
        .filter((a) => Boolean(a.deletedAt)),
    [s.attempts, canonicalById],
  );

  const masteredByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const [id, counts] of model.learning.byTopic) {
      map.set(id, counts.masteredCount);
    }
    return map;
  }, [model.learning.byTopic]);

  const masteredBySubtopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const [id, counts] of model.learning.bySubtopic) {
      map.set(id, counts.masteredCount);
    }
    return map;
  }, [model.learning.bySubtopic]);

  const milestones = useMemo(
    () =>
      detectSessionCoverageMilestones({
        session: s,
        curriculum: model.curriculum,
        canonicalAttempts: model.canonicalAttempts,
        masteredByTopic,
        masteredBySubtopic,
        nextRecommendation: model.nextRecommendation,
      }),
    [
      s,
      model.curriculum,
      model.canonicalAttempts,
      masteredByTopic,
      masteredBySubtopic,
      model.nextRecommendation,
    ],
  );

  const [animateMilestones, setAnimateMilestones] = useState(false);

  useEffect(() => {
    if (
      shouldPlayMilestoneAnimation({
        sessionId: s.id,
        liveEndedSessionId,
        playedSessionIds: playedMilestoneSessions,
        prefersReducedMotion,
        hasMilestones: milestones.length > 0,
      })
    ) {
      playedMilestoneSessions.add(s.id);
      setAnimateMilestones(true);
    }
  }, [s.id, liveEndedSessionId, prefersReducedMotion, milestones.length]);

  const time = totals(s, s.ended!);
  const count = effectiveAttempts.length;
  const independent = effectiveAttempts.filter((a) => isIndependentOutcome(a.outcome)).length;
  const maxDurationMs = Math.max(
    1,
    ...effectiveAttempts.map((a) => Math.max(1, a.durationMs ?? 0)),
  );
  const title = (id: string) => model.questions.get(id)?.title;
  const endedEarly = s.queue.length > 0;

  return (
    <section
      data-testid={isLatest ? "latest-session-summary" : "session-summary-card"}
      className="session-card space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="session-row">
          <h2>{new Date(s.started).toLocaleString()}</h2>
          <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
            {endedEarly ? "Ended early" : "Complete"}
          </span>
          {s.blind && (
            <span className="rounded border border-border px-1.5 py-0.5 text-xs">Blind</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <strong className="font-mono tabular-nums">{clock(time.active)} active</strong>
          <span className="font-mono tabular-nums text-ink-secondary">
            · {clock(time.break)} on break
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5 text-xs">
        <div className="space-y-1">
          <p className="font-mono tabular-nums text-ink-primary">
            {count} recorded ·{" "}
            {count ? Math.round((independent * 100) / count) + "% independent" : "No outcomes"} ·{" "}
            {s.skips.length} skipped
          </p>
          <p className="text-ink-secondary">
            {activities.map((k) => k + " " + clock(time[k])).join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {count > 0 && (
            <div
              role="group"
              aria-label="Summary view"
              className="inline-flex rounded-control border border-border bg-sidebar p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "ledger"}
                onClick={() => setViewMode("ledger")}
                className="rounded px-2 py-0.5 text-xs"
              >
                Ledger
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "timeline"}
                onClick={() => setViewMode("timeline")}
                className="rounded px-2 py-0.5 text-xs"
              >
                Timeline
              </button>
            </div>
          )}
          <Button size="sm" variant="ghost" onClick={model.onOpenJournal}>
            <BookOpen size={13} />
            Journal
          </Button>
          {isLatest && (
            <Button size="sm" variant="secondary" onClick={model.onBackToToday}>
              <Calendar size={13} />
              Back to Today
            </Button>
          )}
        </div>
      </div>

      {milestones.length > 0 && (
        <div className="space-y-2">
          {milestones.map((m) => (
            <CoverageMilestoneBanner
              key={`${m.kind}-${m.id}`}
              milestone={m}
              animate={animateMilestones && !prefersReducedMotion}
            />
          ))}
        </div>
      )}

      {lastEdit && (
        <div
          role="status"
          className="session-row rounded-control border border-border px-3 py-2 text-xs"
        >
          <span>
            Attempt updated for {title(lastEdit.previous.questionId)}. Schedule recalculated.
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              model.onUpdateAttempt(lastEdit.attemptId, lastEdit.previous);
              setLastEdit(null);
            }}
          >
            <RotateCcw size={12} /> Undo edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLastEdit(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {viewMode === "timeline" && count > 0 && (
        <div className="space-y-1.5 rounded-control border border-border bg-sidebar/60 p-3">
          <div className="flex h-6 w-full gap-1 overflow-hidden rounded">
            {effectiveAttempts.map((a) => {
              const weight = Math.max(1, a.durationMs ?? 1);
              const meta = getAttemptOutcomeMeta(a.outcome);
              const barColor =
                a.outcome === "confident_and_optimal"
                  ? "bg-status-optimal/70"
                  : a.outcome === "independent_with_difficulty"
                    ? "bg-status-independent/70"
                    : a.outcome === "solved_with_help"
                      ? "bg-status-assisted/70"
                      : "bg-status-unsolved/70";
              return (
                <div
                  key={a.id}
                  style={{ flexGrow: weight }}
                  title={`${title(a.questionId) ?? a.questionId} · ${meta.label} · ${clock(a.durationMs ?? 0)}`}
                  className={`${barColor} flex min-w-[20px] items-center justify-center px-1 font-mono text-[10px] text-canvas`}
                >
                  {clock(a.durationMs ?? 0)}
                </div>
              );
            })}
          </div>
          <div className="flex justify-between font-mono text-[11px] text-ink-secondary">
            <span>00:00</span>
            <span>{clock(time.active)}</span>
          </div>
        </div>
      )}

      {effectiveAttempts.map((a) => {
        const q = model.questions.get(a.questionId);
        const qState = model.learning.byQuestion.get(a.questionId);
        const isEditing = editingId === a.id;
        const glyph = outcomeGlyph(a.outcome);
        const barPct = Math.max(6, Math.round(((a.durationMs ?? 0) / maxDurationMs) * 100));
        return (
          <div key={a.id} className="space-y-1.5 border-t border-border pt-3">
            <div className="session-row">
              <span aria-hidden="true" className={`font-mono text-sm ${glyph.className}`}>
                {glyph.symbol}
              </span>
              <strong>{title(a.questionId)}</strong>
              <span>{getAttemptOutcomeMeta(a.outcome).label}</span>
              <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-surface-elevated sm:inline-block">
                <span
                  className="block h-full rounded-full bg-ink-secondary/60"
                  style={{ width: `${barPct}%` }}
                />
              </span>
              <span className="font-mono">{clock(a.durationMs ?? 0)}</span>
              {qState && (
                <span className="text-xs text-ink-secondary">
                  {MASTERY_LABELS[qState.masteryState]}
                  {qState.dueDate ? ` · Next ${qState.dueDate}` : ""}
                </span>
              )}
              <div className="ml-auto flex items-center gap-1">
                {q && model.onExpandNote && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      model.onExpandNote?.({
                        question: q,
                        note: a.note,
                        tags: a.tags,
                        reflection: a.reflection,
                        sessionId: s.id,
                        attemptId: a.id,
                        outcome: a.outcome,
                      })
                    }
                  >
                    Note
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingId(isEditing ? null : a.id)}
                >
                  {isEditing ? "Cancel" : "Edit"}
                </Button>
                {confirmDeleteId === a.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        model.onDeleteAttempt(a.id);
                        setConfirmDeleteId(null);
                      }}
                    >
                      Confirm delete
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Delete attempt"
                    onClick={() => setConfirmDeleteId(a.id)}
                  >
                    <Trash2 size={14} />
                  </Button>
                )}
              </div>
            </div>
            {a.assistance !== undefined && <p>Assistance {a.assistance}</p>}
            {a.mode && a.mode !== "full_solve" && <p>Mode · {a.mode}</p>}
            {a.gaveUp && <p>Gave up without viewing a solution</p>}
            {a.tags?.length ? <p>Mistakes · {a.tags.join(", ")}</p> : null}
            {a.note && <p>Note · {a.note}</p>}
            {a.reflection && <p>Reflection · {a.reflection}</p>}
            {qState && <p className="text-xs text-ink-secondary">{qState.explanation}</p>}
            {isEditing && (
              <form
                className="session-row pt-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const outcome = String(fd.get("outcome")) as AttemptOutcome;
                  const assistanceRaw = String(fd.get("assistance"));
                  setLastEdit({ attemptId: a.id, previous: a });
                  model.onUpdateAttempt(a.id, {
                    outcome,
                    assistance: assistanceRaw === "" ? undefined : Number(assistanceRaw),
                    editedAt: new Date().toISOString(),
                  });
                  setEditingId(null);
                }}
              >
                <select name="outcome" defaultValue={a.outcome} aria-label="Corrected outcome">
                  {ATTEMPT_OUTCOMES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  name="assistance"
                  defaultValue={a.assistance === undefined ? "" : String(a.assistance)}
                  aria-label="Corrected assistance"
                >
                  <option value="">No assistance</option>
                  {[0, 1, 2, 3, 4].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Help {lvl}
                    </option>
                  ))}
                </select>
                <Button size="sm" type="submit">
                  Save
                </Button>
              </form>
            )}
          </div>
        );
      })}
      {deletedAttempts.map((a) => (
        <div
          key={a.id}
          className="session-row border-t border-border pt-2 text-xs text-ink-secondary"
        >
          <span>Deleted attempt on {title(a.questionId)}</span>
          <Button size="sm" variant="ghost" onClick={() => model.onRestoreAttempt(a.id)}>
            <RotateCcw size={12} /> Undo delete
          </Button>
        </div>
      ))}
      {s.skips.map((skip, i) => (
        <div key={i} className="session-row border-t border-border pt-2 text-xs">
          <strong>{title(skip.question)}</strong> Skipped at {clock(skip.duration)} · {skip.to}
        </div>
      ))}
    </section>
  );
}
