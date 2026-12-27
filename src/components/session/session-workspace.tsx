"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Check, Clock3, History, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activities,
  createSession,
  modes,
  totals,
  type Settings,
  type SolveSession,
} from "@/lib/learning/solve-session";
import {
  ATTEMPT_OUTCOMES,
  REVISION_MODES,
  getAttemptOutcomeMeta,
  isIndependentOutcome,
  type AttemptOutcome,
  type AttemptRecord,
  type RevisionMode,
} from "@/lib/learning/attempts";
import { deriveMixedSessionQueue } from "@/lib/learning/revision-queue";
import { MASTERY_LABELS } from "@/lib/learning/spaced-repetition";
import {
  activeToday,
  clock,
  directSession,
  newId,
  useClock,
  type Screen,
  type Workspace,
} from "./session-model";
import { SolveView, SolveWork } from "./solve-view";

function DailyTime({ model }: { model: Workspace }) {
  const now = useClock();
  const { history, active, settings } = model.controller.state;
  const time = activeToday(
    active ? [...history, active] : history,
    now,
    model.learningSettings.studyDay,
  );
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs text-ink-secondary">
      <Clock3 size={14} />
      {clock(time)} active / {settings.budget} min
    </span>
  );
}

export function SessionNotice({ model }: { model: Workspace }) {
  const { ready, error, retry, durable, saving } = model.controller;
  if (error)
    return (
      <div role="alert" className="flex items-center justify-between gap-3 text-xs">
        {error}
        <Button size="sm" variant="secondary" onClick={retry}>
          Retry session
        </Button>
      </div>
    );
  if (!ready) return <span role="status">Loading sessions…</span>;
  if (!durable) return <span role="status">Sessions last only in this tab.</span>;
  if (saving) return <span className="text-xs text-ink-secondary">Saving…</span>;
  return null;
}

export function TodayControls({ model }: { model: Workspace }) {
  const { ready, state } = model.controller;
  const dueCount = model.dueReviewIds.length;
  return (
    <div className="space-y-2 border-b border-border bg-surface px-3.5 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DailyTime model={model} />
        <Button size="sm" variant="secondary" disabled={!ready} onClick={() => model.show("Today")}>
          {state.active ? "Full Today" : "Start session"} <ArrowUpRight size={13} />
        </Button>
      </div>
      {dueCount > 0 && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
          <span data-testid="today-due-summary" className="font-mono tabular-nums">
            <span className="text-status-due">
              {dueCount} {dueCount === 1 ? "review" : "reviews"} due
            </span>
            {" · "}
            <span className="text-status-optimal">
              {model.learning.overall.masteredCount} mastered
            </span>
          </span>
          <button
            type="button"
            onClick={model.onOpenRevision}
            className="font-medium text-ink-primary underline hover:opacity-80"
          >
            Open Revision
          </button>
        </div>
      )}
      <SessionNotice model={model} />
    </div>
  );
}

function Planner({ model }: { model: Workspace }) {
  const { controller: c, questions, ready, unfinished, dueReviewIds, learningSettings, show } = model;
  const { settings, active } = c.state;
  const [search, setSearch] = useState("");
  const custom = settings.source === "Custom";
  const isRevision = settings.source === "Revision";
  const isMixed = settings.source === "Mixed";
  const reviewOrder = settings.reviewOrder ?? learningSettings.reviewOrder;
  const blindMode = settings.blindMode ?? learningSettings.defaultBlindMode;
  const revisionMode = settings.revisionMode ?? learningSettings.defaultRevisionMode;

  const ids = useMemo(() => {
    let raw: string[];
    if (custom) {
      raw = settings.custom;
    } else if (isRevision) {
      raw = dueReviewIds;
    } else if (isMixed) {
      raw = deriveMixedSessionQueue(dueReviewIds, ready, reviewOrder);
    } else {
      raw = ready;
    }
    return raw.filter((id) => questions.has(id));
  }, [custom, isRevision, isMixed, settings.custom, dueReviewIds, ready, reviewOrder, questions]);

  const dueSet = useMemo(() => new Set(dueReviewIds), [dueReviewIds]);

  function update(patch: Partial<Settings>) {
    c.send({ type: "settings", settings: { ...settings, ...patch } });
  }
  const options = [...questions.values()].filter((q) =>
    (q.title + " " + q.leetcodeId + " " + q.topicTitle)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="session-row">
        <h1>Today</h1>
        <DailyTime model={model} />
        <span>
          {model.covered} covered · {model.learning.overall.masteredCount} mastered ·{" "}
          {dueReviewIds.length} due · {ready.length} ready · {unfinished.length} unfinished
        </span>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <section className="session-card space-y-4">
          <h2>Session settings</h2>
          <div className="grid grid-cols-2 gap-3">
            <label>
              Source
              <select
                value={settings.source}
                onChange={(e) => update({ source: e.target.value as Settings["source"] })}
              >
                <option value="New">New</option>
                <option value="Revision">Revision ({dueReviewIds.length} due)</option>
                <option value="Mixed">Mixed (Reviews + New)</option>
                <option value="Custom">Custom</option>
              </select>
            </label>
            <label>
              Session length
              <select
                value={settings.minutes}
                onChange={(e) => update({ minutes: Number(e.target.value) })}
              >
                {[30, 60, 90, 120, 0].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + " min" : "Open"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Timer
              <select
                value={settings.mode}
                onChange={(e) => update({ mode: e.target.value as Settings["mode"] })}
              >
                {modes.map((mode) => (
                  <option key={mode}>{mode}</option>
                ))}
              </select>
            </label>
            <label>
              Daily budget (min)
              <Minutes value={settings.budget} save={(budget) => update({ budget })} />
            </label>
          </div>

          {(isRevision || isMixed) && (
            <div className="space-y-3 border-t border-border pt-3">
              {isMixed && (
                <label>
                  Mixed order
                  <select
                    aria-label="Mixed order"
                    value={reviewOrder}
                    onChange={(e) =>
                      update({ reviewOrder: e.target.value as "reviews_first" | "new_first" })
                    }
                  >
                    <option value="reviews_first">Reviews first (default)</option>
                    <option value="new_first">New work first</option>
                  </select>
                </label>
              )}
              <label>
                Revision mode
                <select
                  aria-label="Revision mode"
                  value={revisionMode}
                  onChange={(e) => update({ revisionMode: e.target.value as RevisionMode })}
                >
                  {REVISION_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                      {!m.earnsMastery ? " (practice only)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="session-row">
                <input
                  type="checkbox"
                  checked={blindMode}
                  onChange={(e) => update({ blindMode: e.target.checked })}
                />
                Blind revision (conceal patterns, difficulty & prior work)
              </label>
            </div>
          )}

          <fieldset className="grid grid-cols-3 gap-2">
            <legend className="mb-2">Question targets (min)</legend>
            {(["Easy", "Medium", "Hard"] as const).map((d) => (
              <label key={d}>
                {d}
                <Minutes
                  value={settings.targets[d]}
                  save={(n) => update({ targets: { ...settings.targets, [d]: n } })}
                />
              </label>
            ))}
          </fieldset>
          <label className="session-row">
            <input
              type="checkbox"
              checked={settings.breaks}
              onChange={(e) => update({ breaks: e.target.checked })}
            />
            10 min break after 50 min of work
          </label>
          {active ? (
            <Button className="w-full" onClick={() => show("Solve")}>
              Resume session
            </Button>
          ) : (
            <Button
              className="w-full"
              disabled={!ids.length || !c.ready || !!c.error}
              onClick={() => {
                const reviewIds = isRevision
                  ? ids
                  : isMixed
                    ? ids.filter((id) => dueSet.has(id))
                    : [];
                c.send({
                  type: "begin",
                  session: createSession(newId(), ids, Date.now(), settings, {
                    blind: isRevision || isMixed ? blindMode : false,
                    revisionMode: isRevision || isMixed ? revisionMode : "full_solve",
                    reviewIds,
                  }),
                });
                show("Solve");
              }}
            >
              Quick Start
            </Button>
          )}
          <p>
            Settings are saved for your next session. Timing starts when you launch a problem or
            start the timer.
          </p>
        </section>
        <div className="space-y-4">
          {unfinished.length > 0 && (
            <section className="session-card">
              <h2>Unfinished today</h2>
              {unfinished.map((id) => (
                <button
                  key={id}
                  className="session-item"
                  disabled={!!active || !c.ready || !!c.error}
                  onClick={() => {
                    directSession(c, id, false);
                    show("Solve");
                  }}
                >
                  {questions.get(id)?.title}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </section>
          )}
          <section className="session-card">
            <h2>Queue preview · {ids.length}</h2>
            {!ids.length && (
              <p>
                {custom
                  ? "Select questions below."
                  : isRevision
                    ? "No due reviews right now. Switch to Mixed or open Revision to browse upcoming items."
                    : "Nothing left in today’s queue. Choose Custom to revisit a problem."}
              </p>
            )}
            <ol className="max-h-[42vh] overflow-auto">
              {ids.map((id, i) => {
                const isConcealed =
                  blindMode && (isRevision || (isMixed && dueSet.has(id)));
                return (
                  <li key={id} className="session-item">
                    <span className="font-mono">{i + 1}</span>
                    {isConcealed ? (
                      <>
                        <strong>Hidden review item #{i + 1}</strong>
                        <span className="ml-auto text-xs text-ink-secondary">Blind</span>
                      </>
                    ) : (
                      <>
                        <strong>{questions.get(id)?.title}</strong>
                        <span className="ml-auto">{questions.get(id)?.difficulty}</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
          {custom && (
            <section className="session-card space-y-3">
              <input
                type="search"
                placeholder="Search practice questions"
                aria-label="Search practice questions"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="max-h-64 overflow-auto">
                {options.map((q) => (
                  <button
                    key={q.id}
                    aria-pressed={ids.includes(q.id)}
                    className="session-item"
                    onClick={() =>
                      update({
                        custom: ids.includes(q.id)
                          ? ids.filter((id) => id !== q.id)
                          : [...ids, q.id],
                      })
                    }
                  >
                    {q.title} {ids.includes(q.id) && <Check size={14} />}
                  </button>
                ))}
                {!options.length && <p>No matching questions.</p>}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Minutes({ value, save }: { value: number; save: (n: number) => void }) {
  return (
    <input
      key={value}
      type="number"
      min="1"
      max="1440"
      required
      defaultValue={value}
      onBlur={(e) =>
        e.target.validity.valid ? save(e.target.valueAsNumber) : (e.target.value = String(value))
      }
    />
  );
}

function Summary({ session: s, model }: { session: SolveSession; model: Workspace }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lastEdit, setLastEdit] = useState<{ attemptId: string; previous: AttemptRecord } | null>(
    null,
  );
  const canonicalById = useMemo(
    () => new Map(model.canonicalAttempts.map((a) => [a.id, a])),
    [model.canonicalAttempts],
  );
  const effectiveAttempts = s.attempts
    .map((a) => canonicalById.get(a.id) ?? a)
    .filter((a) => !a.deletedAt);
  const deletedAttempts = s.attempts
    .map((a) => canonicalById.get(a.id) ?? a)
    .filter((a) => Boolean(a.deletedAt));

  const time = totals(s, s.ended!);
  const count = effectiveAttempts.length;
  const independent = effectiveAttempts.filter((a) => isIndependentOutcome(a.outcome)).length;
  const title = (id: string) => model.questions.get(id)?.title;

  return (
    <section className="session-card space-y-3">
      <div className="session-row">
        <h2>{new Date(s.started).toLocaleString()}</h2>
        <strong>{clock(time.active)} active</strong> · {clock(time.break)} on break
        {s.blind && <span className="rounded border border-border px-1.5 py-0.5 text-xs">Blind</span>}
      </div>
      <p>{activities.map((k) => k + " " + clock(time[k])).join(" · ")}</p>
      <p>
        {count} recorded ·{" "}
        {count ? Math.round((independent * 100) / count) + "% independent" : "No outcomes"} ·{" "}
        {s.skips.length} skipped
      </p>
      {lastEdit && (
        <div role="status" className="session-row rounded-control border border-border px-3 py-2 text-xs">
          <span>Attempt updated for {title(lastEdit.previous.questionId)}. Schedule recalculated.</span>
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
      {effectiveAttempts.map((a) => {
        const qState = model.learning.byQuestion.get(a.questionId);
        const isEditing = editingId === a.id;
        return (
          <div key={a.id} className="space-y-1.5 border-t border-border pt-3">
            <div className="session-row">
              <strong>{title(a.questionId)}</strong>
              <span>{getAttemptOutcomeMeta(a.outcome).label}</span>
              <span className="font-mono">{clock(a.durationMs ?? 0)}</span>
              {qState && (
                <span className="text-xs text-ink-secondary">
                  {MASTERY_LABELS[qState.masteryState]}
                  {qState.dueDate ? ` · Next ${qState.dueDate}` : ""}
                </span>
              )}
              <div className="ml-auto flex items-center gap-1">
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
        <div key={a.id} className="session-row border-t border-border pt-2 text-xs text-ink-secondary">
          <span>Deleted attempt on {title(a.questionId)}</span>
          <Button size="sm" variant="ghost" onClick={() => model.onRestoreAttempt(a.id)}>
            <RotateCcw size={12} /> Undo delete
          </Button>
        </div>
      ))}
      {s.skips.map((skip, i) => (
        <div key={i} className="session-row">
          <strong>{title(skip.question)}</strong> Skipped at {clock(skip.duration)} · {skip.to}
        </div>
      ))}
    </section>
  );
}

type PiPWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>;
  };
};

export function SessionWorkspace({ model, screen }: { model: Workspace; screen: Screen | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const {
    state: { active, history },
    error,
  } = model.controller;
  const { show } = model;
  const [focus, setFocus] = useState(false);
  const [companion, setCompanion] = useState<Window | null>(null);
  const [companionError, setCompanionError] = useState("");
  const view = screen === "Solve" && !active ? "History" : screen;

  useEffect(() => {
    if (!companion) return;
    const closed = () => setCompanion(null);
    const close = () => companion.close();
    window.addEventListener("pagehide", close);
    companion.addEventListener("pagehide", closed);
    return () => {
      window.removeEventListener("pagehide", close);
      companion.removeEventListener("pagehide", closed);
      close();
    };
  }, [companion]);

  useEffect(() => {
    if (!active && companion && !companion.closed) {
      companion.close();
    }
  }, [active, companion]);

  async function launchCompanion(floating: boolean) {
    if (companion && !companion.closed) return companion.focus();
    const pip = (window as PiPWindow).documentPictureInPicture;
    let win: Window | null = null;
    if (floating && pip) {
      try {
        win = await pip.requestWindow({ width: 420, height: 720 });
      } catch {
        /* Try the regular window below. */
      }
    }
    win ??= window.open("", "_blank", "popup,width=440,height=720,resizable=yes");
    if (!win) return setCompanionError("Allow pop-ups, then choose Separate window.");
    setCompanionError("");
    win.document.title = "Depth · Solve session";
    for (const style of document.querySelectorAll('style,link[rel="stylesheet"]')) {
      win.document.head.append(style.cloneNode(true));
    }
    win.document.body.className = document.body.className;
    win.document.documentElement.className = document.documentElement.className;
    setCompanion(win);
  }

  useEffect(() => {
    const dialog = ref.current!;
    if (view) {
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      dialog.focus();
    } else dialog.close();
    setFocus(false);
  }, [view]);
  return (
    <>
      <dialog
        ref={ref}
        aria-label="Practice workspace"
        className="session-dialog session-ui"
        onKeyDown={(e) => e.stopPropagation()}
        onCancel={(e) => {
          e.preventDefault();
          if (focus) setFocus(false);
          else show(null);
        }}
      >
        {view && (
          <div className="mx-auto max-w-5xl space-y-5 p-6">
            <div className="session-row">
              {!focus && (
                <>
                  <Button
                    size="sm"
                    variant={view === "Today" ? "secondary" : "ghost"}
                    onClick={() => show("Today")}
                  >
                    Today
                  </Button>
                  {active && (
                    <Button size="sm" variant="secondary" onClick={() => show("Solve")}>
                      Solve session
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={view === "History" ? "secondary" : "ghost"}
                    onClick={() => show("History")}
                  >
                    <History size={14} />
                    History
                  </Button>
                </>
              )}
              <div className="ml-auto">
                <SessionNotice model={model} />
              </div>
              {view === "Solve" && (
                <Button variant="secondary" size="sm" onClick={() => setFocus(!focus)}>
                  {focus ? "Exit focus" : "Focus"}
                </Button>
              )}
              <Button
                aria-label="Back to workspace"
                variant="ghost"
                size="icon-sm"
                onClick={() => show(null)}
              >
                <X size={17} />
              </Button>
            </div>
            {view === "Today" && <Planner model={model} />}
            {view === "Solve" && active && (
              <SolveView
                model={model}
                session={active}
                focus={focus}
                onLaunchCompanion={launchCompanion}
                companionError={companionError}
              />
            )}
            {view === "History" && (
              <>
                <div className="session-row">
                  <h1>Session history</h1>
                  <Button disabled={!!error} onClick={() => show(active ? "Solve" : "Today")}>
                    {active ? "Resume session" : "Another session"}
                  </Button>
                </div>
                {!history.length && <p>End a session to see your first summary.</p>}
                {history
                  .slice()
                  .reverse()
                  .map((s) => (
                    <Summary key={s.id} session={s} model={model} />
                  ))}
              </>
            )}
          </div>
        )}
      </dialog>
      {companion &&
        active &&
        createPortal(
          <div className="session-ui p-2">
            {model.controller.error && (
              <Button onClick={model.controller.retry}>Retry session</Button>
            )}
            <SolveWork key={active.queue[0]} model={model} session={active} focus />
          </div>,
          companion.document.body,
        )}
    </>
  );
}
