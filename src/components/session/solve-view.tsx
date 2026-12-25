"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Pause, Play, PanelsTopLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ATTEMPT_OUTCOMES } from "@/lib/learning/attempts";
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

type Props = { model: Workspace; session: SolveSession; focus: boolean };

function Work({ model, session: s, focus }: Props) {
  const { send, error } = model.controller;
  const now = useClock();
  const note = useRef<HTMLInputElement>(null);
  const [destination, setDestination] = useState<(typeof destinations)[number]>("Queue end");
  const question = model.questions.get(s.queue[0]);
  const draft = s.drafts[s.queue[0]] ?? {};
  const tags = draft.tags ?? [];
  const open = running(s);
  const onBreak = open?.kind === "break";
  const { mode, minutes } = s.settings;
  const time = totals(s, now);
  const alerts = sessionAlerts(s, question?.difficulty ?? "Easy", now);
  const timed = mode !== "Untimed";
  const toggle = () => send({ type: open && !onBreak ? "pause" : "start" });
  const skip = () => send({ type: "skip", to: destination });
  useEffect(() => {
    const doc = note.current?.ownerDocument;
    function shortcut(event: KeyboardEvent) {
      if (error || event.isComposing || !event.target || !(event.target as Element).closest) return;
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        (event.target as HTMLElement).closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        note.current?.focus();
      } else if (event.key === " " && !(event.target as HTMLElement).closest("button,a,summary")) {
        event.preventDefault();
        toggle();
      }
    }
    doc?.addEventListener("keydown", shortcut, true);
    return () => doc?.removeEventListener("keydown", shortcut, true);
  });
  if (!question) return <Button onClick={() => send({ type: "end" })}>End session</Button>;
  return (
    <fieldset disabled={!!error} className="session-card min-w-0 space-y-4" tabIndex={-1}>
      <div className="session-row">
        <span className="font-mono">
          LC {question.leetcodeId} · {question.difficulty}
        </span>
        {!focus && (
          <span className="ml-auto">
            {clock(time.active)} active / {minutes ? minutes + " min" : "Open"}
          </span>
        )}
      </div>
      <h1>{question.title}</h1>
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
              ? clock(mode === "Countdown" ? alerts.target - time.current : time.current)
              : "Untimed"}
        </strong>
        <span>
          {onBreak ? "Break" : open ? "Working" : "Paused"}
          {!onBreak && mode === "Elapsed" && " · Target " + clock(alerts.target)}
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
      {alerts.over && !onBreak && (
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
              onClick={() => send({ type: "draft", patch: { assistance: Number(level) } })}
            >
              {label}
            </Button>
          ))}
          <span>Use LeetCode for help. Choose a level here or skip below.</span>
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
        <label>
          Assistance
          <select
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

type PiPWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>;
  };
};

export function SolveView(props: Props) {
  const { model, session, focus } = props;
  const [companion, setCompanion] = useState<Window | null>(null);
  const [problem, setProblem] = useState("");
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

  async function launch(floating: boolean) {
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
    if (!win) return setProblem("Allow pop-ups, then choose Separate window.");
    setProblem("");
    win.document.title = "Depth · Solve session";
    for (const style of document.querySelectorAll('style,link[rel="stylesheet"]')) {
      win.document.head.append(style.cloneNode(true));
    }
    win.document.body.className = document.body.className;
    win.document.documentElement.className = document.documentElement.className;
    setCompanion(win);
  }

  return (
    <>
      {!focus && (
        <div className="session-row">
          <Button variant="secondary" size="sm" onClick={() => launch(true)}>
            <PanelsTopLeft size={14} />
            Floating companion
          </Button>
          <Button variant="ghost" size="sm" onClick={() => launch(false)}>
            Separate window
          </Button>
          {problem && <span role="alert">{problem}</span>}
        </div>
      )}
      <div className="mx-auto max-w-3xl space-y-3">
        {!focus && (
          <details className="session-card">
            <summary>Session queue · {session.queue.length} left</summary>
            <div className="max-h-60 overflow-auto">
              {session.queue.map((id, i) => (
                <button
                  key={id}
                  className="session-item"
                  aria-current={i === 0}
                  disabled={!i || session.finish}
                  onClick={() => model.controller.send({ type: "switch", id })}
                >
                  {model.questions.get(id)?.title} {i === 0 && <span>Current</span>}
                </button>
              ))}
            </div>
          </details>
        )}
        <Work key={session.queue[0]} {...props} />
      </div>
      {companion &&
        createPortal(
          <div className="session-ui p-2">
            {model.controller.error && (
              <Button onClick={model.controller.retry}>Retry session</Button>
            )}
            <Work key={session.queue[0]} {...props} focus />
          </div>,
          companion.document.body,
        )}
    </>
  );
}
