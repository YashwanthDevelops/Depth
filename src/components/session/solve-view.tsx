"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Eye, EyeOff, Pause, Play, PanelsTopLeft } from "lucide-react";
import { isEditableTargetElement, isNativeInteractiveControl } from "@/lib/shell/practice-shortcuts";
import { Button } from "@/components/ui/button";
import {
  ATTEMPT_OUTCOMES,
  REVISION_MODES,
  getAttemptOutcomeMeta,
  type RevisionMode,
} from "@/lib/learning/attempts";
import {
  BLIND_REVEAL_OPTIONS,
  createBlindCueState,
  isCueConcealed,
  type BlindCueKind,
} from "@/lib/learning/blind-revision";
import { MASTERY_LABELS } from "@/lib/learning/spaced-repetition";
import {
  activities,
  destinations,
  minute,
  running,
  sessionAlerts,
  totals,
  type SolveSession,
} from "@/lib/learning/solve-session";
import { clock, useClock, type Workspace } from "./session-model";

const mistakes = [
  "Recognition",
  "Concept",
  "Approach",
  "Java implementation",
  "Edge cases",
  "Complexity",
  "Debugging",
  "Recall",
  "Speed",
  "Carelessness",
];

export type SolveViewProps = {
  model: Workspace;
  session: SolveSession;
  focus: boolean;
  onLaunchCompanion?: (floating: boolean) => void;
  companionError?: string;
};

function isBlindQuestion(session: SolveSession, questionId: string): boolean {
  if (!session.blind) return false;
  if (session.reviewIds && session.reviewIds.length > 0) {
    return session.reviewIds.includes(questionId);
  }
  return true;
}

export function SolveWork({
  model,
  session: s,
  focus,
}: {
  model: Workspace;
  session: SolveSession;
  focus: boolean;
}) {
  const { send, error } = model.controller;
  const now = useClock();
  const note = useRef<HTMLInputElement>(null);
  const [destination, setDestination] = useState<(typeof destinations)[number]>("Queue end");
  const questionId = s.queue[0];
  const question = model.questions.get(questionId);
  const draft = s.drafts[questionId] ?? {};
  const tags = draft.tags ?? [];
  const open = running(s);
  const onBreak = open?.kind === "break";
  const { mode, minutes } = s.settings;
  const time = totals(s, now);
  const alerts = sessionAlerts(s, question?.difficulty ?? "Easy", now);
  const timed = mode !== "Untimed";
  const toggle = () => send({ type: open && !onBreak ? "pause" : "start" });
  const skip = () => send({ type: "skip", to: destination });

  const blindActive = Boolean(questionId && isBlindQuestion(s, questionId));
  const blindState = createBlindCueState(
    blindActive,
    (draft.revealedCues ?? []) as BlindCueKind[],
  );
  const hideDifficulty = isCueConcealed(blindState, "difficulty");
  const hidePattern = isCueConcealed(blindState, "pattern");
  const hideNotes = isCueConcealed(blindState, "notes_mistakes");
  const hidePreviousWork = isCueConcealed(blindState, "previous_work");

  const qLearning = questionId ? model.learning.byQuestion.get(questionId) : undefined;
  const priorAttempts = useMemo(
    () =>
      model.canonicalAttempts.filter(
        (a) => a.questionId === questionId && !a.deletedAt,
      ),
    [model.canonicalAttempts, questionId],
  );
  const priorNotes = priorAttempts.filter((a) => a.note || (a.tags && a.tags.length > 0));
  const currentRevisionMode: RevisionMode = draft.mode ?? s.revisionMode ?? "full_solve";
  const isFutureDue = Boolean(
    qLearning?.dueDate && qLearning.dueDate > model.learning.todayKey,
  );

  useEffect(() => {
    const doc = note.current?.ownerDocument;
    function shortcut(event: KeyboardEvent) {
      if (
        error ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        isEditableTargetElement(event.target)
      ) {
        return;
      }
      if (!event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        note.current?.focus();
      } else if (event.key === " " && !isNativeInteractiveControl(event.target)) {
        event.preventDefault();
        toggle();
      }
    }
    doc?.addEventListener("keydown", shortcut, true);
    return () => doc?.removeEventListener("keydown", shortcut, true);
  });

  if (!question) return <Button onClick={() => send({ type: "end" })}>End session</Button>;

  return (
    <fieldset
      disabled={!!error}
      className="session-card min-w-0 space-y-4"
      tabIndex={-1}
      data-testid="solve-work"
      data-blind={blindActive ? "true" : "false"}
    >
      <div className="session-row">
        <span className="font-mono" data-testid="solve-question-meta">
          LC {question.leetcodeId}
          {!hideDifficulty && ` · ${question.difficulty}`}
          {!hidePattern && ` · #${question.practiceNumber}`}
        </span>
        {blindActive && (
          <span
            data-testid="blind-mode-badge"
            className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-xs"
          >
            <EyeOff size={12} /> Blind
          </span>
        )}
        <Button
          size="sm"
          variant="ghost"
          data-testid="toggle-blind-mode"
          onClick={() => send({ type: "blind", enabled: !s.blind })}
        >
          {s.blind ? (
            <>
              <Eye size={13} /> Switch to guided
            </>
          ) : (
            <>
              <EyeOff size={13} /> Switch to blind
            </>
          )}
        </Button>
        {!focus && (
          <span className="ml-auto">
            {clock(time.active)} active / {minutes ? minutes + " min" : "Open"}
          </span>
        )}
      </div>

      <h1>{question.title}</h1>

      {!hidePattern ? (
        <p className="text-xs text-ink-secondary" data-testid="solve-pattern-info">
          {question.topicTitle} · {question.subtopicTitle}
          {qLearning ? ` · ${MASTERY_LABELS[qLearning.masteryState]}` : ""}
        </p>
      ) : (
        <p className="text-xs text-ink-secondary" data-testid="solve-pattern-hidden">
          Pattern, topic, difficulty and prior history are concealed in blind revision.
        </p>
      )}

      {/* Explicit blind reveal controls */}
      {blindActive && (
        <div
          data-testid="blind-reveal-controls"
          className="space-y-2 rounded-control border border-border bg-canvas p-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {BLIND_REVEAL_OPTIONS.map((opt) => {
              const revealed = blindState.revealedCues.includes(opt.cue);
              return (
                <Button
                  key={opt.cue}
                  size="sm"
                  variant={revealed ? "ghost" : "secondary"}
                  disabled={revealed}
                  data-testid={`reveal-${opt.cue}`}
                  onClick={() => send({ type: "reveal", cue: opt.cue })}
                >
                  {revealed ? `${opt.label.replace("Reveal ", "")} revealed` : opt.label}
                </Button>
              );
            })}
          </div>
          {blindState.suggestedAssistance !== undefined && (
            <p data-testid="suggested-assistance-notice" className="text-ink-secondary">
              Revealed cues suggest assistance level{" "}
              <strong className="font-mono text-ink-primary">
                {blindState.suggestedAssistance}
              </strong>{" "}
              (you can adjust it below before recording).
            </p>
          )}
        </div>
      )}

      {/* Revealed or guided prior notes & mistakes */}
      {!hideNotes && priorNotes.length > 0 && (
        <div
          data-testid="prior-notes-panel"
          className="space-y-1 rounded-control border border-border bg-canvas p-3 text-xs"
        >
          <strong className="text-ink-primary">Prior notes & mistakes</strong>
          {priorNotes.slice(-3).map((a) => (
            <p key={a.id} className="text-ink-secondary">
              {a.tags?.length ? `[${a.tags.join(", ")}] ` : ""}
              {a.note ?? ""}
            </p>
          ))}
        </div>
      )}

      {/* Revealed or guided previous work & scheduling context */}
      {!hidePreviousWork && qLearning && qLearning.effectiveAttemptCount > 0 && (
        <div
          data-testid="previous-work-panel"
          className="space-y-1 rounded-control border border-border bg-canvas p-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-ink-primary">
              Previous work · {MASTERY_LABELS[qLearning.masteryState]}
            </strong>
            <span className="font-mono text-ink-secondary">
              {qLearning.intervalDays ? `Interval ${qLearning.intervalDays}d` : ""}
              {qLearning.dueDate ? ` · Due ${qLearning.dueDate}` : ""}
            </span>
          </div>
          <p className="text-ink-secondary">{qLearning.explanation}</p>
          {priorAttempts.slice(-3).map((a) => (
            <p key={a.id} className="text-[11px] text-ink-secondary">
              {a.recordedAt.slice(0, 10)} · {getAttemptOutcomeMeta(a.outcome).label}
              {a.reflection ? ` — ${a.reflection}` : ""}
            </p>
          ))}
        </div>
      )}

      <div className="session-row">
        <a
          href={question.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (!open || onBreak) send({ type: "start" });
          }}
          className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 font-medium text-canvas"
        >
          Open on LeetCode <ExternalLink size={15} />
        </a>
        <Button variant="secondary" onClick={toggle} aria-keyshortcuts="Space">
          {open && !onBreak ? <Pause size={15} /> : <Play size={15} />}
          {onBreak ? "End break" : open ? "Pause" : time.current ? "Resume timer" : "Start timer"}
        </Button>
        {!onBreak && (
          <Button variant="ghost" size="sm" onClick={() => send({ type: "break" })}>
            Take break
          </Button>
        )}
      </div>

      <div className="session-row rounded-control bg-canvas p-4">
        <strong className="font-mono text-3xl tabular-nums" data-testid="problem-time">
          {onBreak
            ? clock(10 * minute - Math.max(0, now - open.start))
            : timed
              ? clock(
                  mode === "Countdown" && !hideDifficulty
                    ? alerts.target - time.current
                    : time.current,
                )
              : "Untimed"}
        </strong>
        <span>
          {onBreak ? "Break" : open ? "Working" : "Paused"}
          {!onBreak && mode === "Elapsed" && !hideDifficulty && " · Target " + clock(alerts.target)}
        </span>
        {!onBreak && (
          <select
            className="ml-auto"
            aria-label="Activity"
            value={s.activity}
            onChange={(e) =>
              send({ type: "activity", kind: e.target.value as SolveSession["activity"] })
            }
          >
            {activities.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
        )}
      </div>

      {alerts.expired && (
        <div className="session-row" role="status">
          <strong>Session time reached</strong>
          <Button size="sm" onClick={() => send({ type: "extend" })}>
            Extend 15 min
          </Button>
          <Button size="sm" variant="secondary" onClick={() => send({ type: "finish" })}>
            Finish current
          </Button>
          <Button size="sm" variant="ghost" onClick={() => send({ type: "end" })}>
            End now
          </Button>
        </div>
      )}
      {s.finish && <p>Session ends after this question.</p>}
      {alerts.reminder && !onBreak && (
        <div className="session-row" role="status">
          Time for a break?
          <Button size="sm" onClick={() => send({ type: "break" })}>
            Break for 10 min
          </Button>
          <Button variant="secondary" size="sm" onClick={() => send({ type: "postpone" })}>
            Remind in 10 min
          </Button>
        </div>
      )}
      {alerts.over && !onBreak && !hideDifficulty && (
        <div role="status" className="session-row">
          <strong>Target reached</strong>
          <Button size="sm" onClick={() => send({ type: "continue" })}>
            Continue
          </Button>
          {[
            ["Hint", 1],
            ["Solution", 4],
          ].map(([label, level]) => (
            <Button
              key={label}
              size="sm"
              variant="secondary"
              onClick={() => {
                send({ type: "draft", patch: { assistance: Number(level) } });
                send({ type: "continue" });
              }}
            >
              {label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={skip}>
            Skip
          </Button>
          <span>Use LeetCode for help, continue, or skip.</span>
        </div>
      )}
      {alerts.unusual && <p role="alert">Unusually long session. Check your time before saving.</p>}
      <details>
        <summary>Adjust time</summary>
        <form
          className="session-row mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            send({
              type: "correct",
              duration: Number(new FormData(e.currentTarget).get("minutes")) * minute,
            });
          }}
        >
          <label>
            Question minutes
            <input
              name="minutes"
              type="number"
              min="0"
              step="any"
              required
              placeholder={String(Math.floor(time.current / minute))}
            />
          </label>
          <Button size="sm" variant="secondary" type="submit">
            Apply and pause
          </Button>
        </form>
      </details>

      {/* Revision mode & early reassessment */}
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Revision mode
          <select
            aria-label="Attempt revision mode"
            value={currentRevisionMode}
            onChange={(e) => send({ type: "mode", mode: e.target.value as RevisionMode })}
          >
            {REVISION_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        {currentRevisionMode !== "full_solve" && (
          <span className="text-xs text-ink-secondary">
            Practice mode — recorded without advancing mastery.
          </span>
        )}
        {isFutureDue && (
          <label className="session-row text-xs">
            <input
              type="checkbox"
              checked={Boolean(draft.earlyReassessment)}
              onChange={(e) =>
                send({ type: "draft", patch: { earlyReassessment: e.target.checked } })
              }
            />
            Early reassessment (reschedule without advancing mastery)
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1">
          Quick note
          <input
            ref={note}
            value={draft.note ?? ""}
            placeholder="Add a note (N)"
            onChange={(e) => send({ type: "draft", patch: { note: e.target.value } })}
          />
        </label>
        {model.onExpandNote && (
          <Button
            size="sm"
            variant="secondary"
            data-testid="expand-quick-note-button"
            onClick={() =>
              model.onExpandNote?.({
                question,
                note: draft.note,
                tags: draft.tags,
                reflection: draft.reflection,
                sessionId: s.id,
                attemptId: `${s.id}/${question.id}`,
              })
            }
          >
            Expand note
          </Button>
        )}
        <label>
          Assistance
          <select
            aria-label="Assistance"
            value={draft.assistance ?? ""}
            onChange={(e) =>
              send({
                type: "draft",
                patch: { assistance: e.target.value === "" ? undefined : Number(e.target.value) },
              })
            }
          >
            <option value="">Optional</option>
            {["None", "Hint", "Guidance", "Walkthrough", "Solution"].map((label, i) => (
              <option key={label} value={i}>
                {i} · {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details>
        <summary>Mistakes and reflection {tags.length > 0 && "· " + tags.length + " tags"}</summary>
        <div className="session-row my-3">
          {[...new Set([...mistakes, ...tags])].map((tag) => (
            <button
              key={tag}
              aria-pressed={tags.includes(tag)}
              className="session-tag"
              onClick={() =>
                send({
                  type: "draft",
                  patch: {
                    tags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag],
                  },
                })
              }
            >
              {tag}
            </button>
          ))}
        </div>
        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const tag = String(new FormData(e.currentTarget).get("tag")).trim();
            if (tag && !tags.includes(tag))
              send({ type: "draft", patch: { tags: [...tags, tag] } });
            e.currentTarget.reset();
          }}
        >
          <input name="tag" aria-label="Custom mistake" placeholder="Custom mistake" />
          <Button type="submit" size="sm" variant="secondary">
            Add tag
          </Button>
        </form>
        <label>
          Reflection
          <textarea
            value={draft.reflection ?? ""}
            onChange={(e) => send({ type: "draft", patch: { reflection: e.target.value } })}
          />
        </label>
      </details>
      <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2">
        {ATTEMPT_OUTCOMES.map((outcome) => (
          <Button
            key={outcome.id}
            variant="secondary"
            className="h-auto min-h-10 whitespace-normal text-xs"
            onClick={() => send({ type: "record", outcome: outcome.id })}
          >
            {outcome.label}
          </Button>
        ))}
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => send({ type: "record", outcome: "could_not_solve", gaveUp: true })}
      >
        Give up without viewing solution
      </Button>
      <div className="session-row">
        <select
          aria-label="Skip destination"
          value={destination}
          onChange={(e) => setDestination(e.target.value as typeof destination)}
        >
          {destinations.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <Button size="sm" variant="secondary" onClick={skip}>
          Skip
        </Button>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => send({ type: "end" })}>
          End session
        </Button>
      </div>
    </fieldset>
  );
}

export function SolveView({
  model,
  session,
  focus,
  onLaunchCompanion,
  companionError,
}: SolveViewProps) {
  const lastRecorded = session.attempts.at(-1);
  const lastState = lastRecorded ? model.learning.byQuestion.get(lastRecorded.questionId) : undefined;
  const lastQuestion = lastRecorded ? model.questions.get(lastRecorded.questionId) : undefined;

  return (
    <>
      {!focus && onLaunchCompanion && (
        <div className="session-row">
          <Button variant="secondary" size="sm" onClick={() => onLaunchCompanion(true)}>
            <PanelsTopLeft size={14} />
            Floating companion
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onLaunchCompanion(false)}>
            Separate window
          </Button>
          {companionError && <span role="alert">{companionError}</span>}
        </div>
      )}
      <div className="mx-auto max-w-3xl space-y-3">
        {lastRecorded && lastState && lastQuestion && (
          <div
            role="status"
            data-testid="solve-mastery-feedback"
            className="session-card text-xs space-y-1"
          >
            <div className="session-row">
              <strong>{lastQuestion.title}</strong>
              <span>{MASTERY_LABELS[lastState.masteryState]}</span>
              {lastState.dueDate && (
                <span className="font-mono">
                  Next review {lastState.dueDate} ({lastState.intervalDays}d)
                </span>
              )}
            </div>
            <p className="text-ink-secondary">{lastState.explanation}</p>
          </div>
        )}
        {!focus && (
          <details className="session-card">
            <summary>Session queue · {session.queue.length} left</summary>
            <div className="max-h-60 overflow-auto">
              {session.queue.map((id, i) => {
                const concealUpcoming = i > 0 && isBlindQuestion(session, id);
                return (
                  <button
                    key={id}
                    className="session-item"
                    aria-current={i === 0}
                    disabled={!i || session.finish}
                    onClick={() => model.controller.send({ type: "switch", id })}
                  >
                    {concealUpcoming
                      ? `Hidden revision item #${i + 1}`
                      : model.questions.get(id)?.title}{" "}
                    {i === 0 && <span>Current</span>}
                  </button>
                );
              })}
            </div>
          </details>
        )}
        <SolveWork key={session.queue[0]} model={model} session={session} focus={focus} />
      </div>
    </>
  );
}
