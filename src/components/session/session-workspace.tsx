"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Check, Clock3, History, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activities,
  createSession,
  minute,
  modes,
  totals,
  type Settings,
  type SolveSession,
} from "@/lib/learning/solve-session";
import { getAttemptOutcomeMeta, isIndependentOutcome } from "@/lib/learning/attempts";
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
  const time = activeToday(active ? [...history, active] : history, now);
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
  return (
    <div className="space-y-2 border-b border-border px-4 py-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DailyTime model={model} />
        <Button size="sm" variant="secondary" disabled={!ready} onClick={() => model.show("Today")}>
          {state.active ? "Full Today" : "Start session"} <ArrowUpRight size={13} />
        </Button>
      </div>
      <SessionNotice model={model} />
    </div>
  );
}

function Planner({ model }: { model: Workspace }) {
  const { controller: c, questions, ready, unfinished, show } = model;
  const { settings, active } = c.state;
  const [search, setSearch] = useState("");
  const custom = settings.source === "Custom";
  const ids = (custom ? settings.custom : ready).filter((id) => questions.has(id));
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
          {model.covered} covered · {ready.length} ready · {unfinished.length} unfinished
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
                <option>New</option>
                <option>Custom</option>
                <option disabled>Revision · unavailable</option>
                <option disabled>Mixed · unavailable</option>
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
                c.send({
                  type: "begin",
                  session: createSession(newId(), ids, Date.now(), settings),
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
                  : "Nothing left in today’s queue. Choose Custom to revisit a problem."}
              </p>
            )}
            <ol className="max-h-[42vh] overflow-auto">
              {ids.map((id, i) => (
                <li key={id} className="session-item">
                  <span className="font-mono">{i + 1}</span>
                  <strong>{questions.get(id)?.title}</strong>
                  <span className="ml-auto">{questions.get(id)?.difficulty}</span>
                </li>
              ))}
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
  const time = totals(s, s.ended!);
  const count = s.attempts.length;
  const independent = s.attempts.filter((a) => isIndependentOutcome(a.outcome)).length;
  const title = (id: string) => model.questions.get(id)?.title;
  return (
    <section className="session-card space-y-3">
      <div className="session-row">
        <h2>{new Date(s.started).toLocaleString()}</h2>
        <strong>{clock(time.active)} active</strong> · {clock(time.break)} on break
      </div>
      <p>{activities.map((k) => k + " " + clock(time[k])).join(" · ")}</p>
      <p>
        {count} recorded ·{" "}
        {count ? Math.round((independent * 100) / count) + "% independent" : "No outcomes"} ·{" "}
        {s.skips.length} skipped
      </p>
      {s.attempts.map((a) => (
        <div key={a.id} className="space-y-1 border-t border-border pt-3">
          <div className="session-row">
            <strong>{title(a.questionId)}</strong>
            {getAttemptOutcomeMeta(a.outcome).label}
            <span className="font-mono">{clock(a.durationMs!)}</span>
          </div>
          {a.assistance !== undefined && <p>Assistance {a.assistance}</p>}
          {a.gaveUp && <p>Gave up without viewing a solution</p>}
          {a.tags?.length ? <p>Mistakes · {a.tags.join(", ")}</p> : null}
          {a.note && <p>Note · {a.note}</p>}
          {a.reflection && <p>Reflection · {a.reflection}</p>}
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
