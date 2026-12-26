"use client";
import { Bell } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { studyDayKey, type StudyDayConfig } from "@/lib/learning/study-day";
import { labels, nextReminder } from "@/lib/planner/reminders";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import { mergeCanonicalAttempts } from "@/lib/learning/attempts";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
} from "@/lib/learning/spaced-repetition";
import {
  reminderViews as allViews,
  type ReminderView,
  type PlannerState,
  type PreparationPreferences,
} from "@/lib/planner/types";
import { getDepthRepository } from "@/lib/storage/repository";
import { useCloudLocked } from "./cloud-controls";
const browserKey = "depth:browser-reminders";
const ledger = "depth:delivered-reminders";
function deliveryId(key: string, view: ReminderView) {
  return key + "/" + view;
}
function readLedger(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ledger) ?? "[]");
    if (Array.isArray(value))
      return value.filter((item) => typeof item === "string");
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
  return [];
}
function browserEnabled() {
  try {
    return (
      localStorage.getItem(browserKey) === "yes" &&
      window.Notification?.permission === "granted"
    );
  } catch {
    return false;
  }
}
function notify(view: ReminderView, open: (view: ReminderView) => void) {
  if (!browserEnabled()) return;
  try {
    const notice = new Notification(labels[view] + " reminder", {
      tag: "depth-" + view,
    });
    notice.onclick = () => {
      window.focus();
      open(view);
      notice.close();
    };
    return notice;
  } catch {
    // Some browsers expose permission but cannot construct desktop notifications.
  }
}
interface Props {
  state: PlannerState;
  curriculum: PracticeCurriculum;
  now: number;
  config: StudyDayConfig;
  todayComplete: boolean;
  earliestReview: string | null;
  update: (patch: Partial<PreparationPreferences>) => void;
  onOpen: (view: ReminderView) => void;
}
export function Reminders({
  state,
  curriculum,
  now,
  config,
  earliestReview,
  todayComplete,
  update,
  onOpen,
}: Props) {
  const locked = useCloudLocked();
  const { preferences: prefs, activeCycle: cycle, revision } = state;
  const enabled = prefs.reminderViews ?? allViews;
  const [expanded, setExpanded] = useState(false);
  const [browser, setBrowser] = useState(browserEnabled);
  const [test, setTest] = useState(false);
  const [delivered, setDelivered] = useState<string[]>([]);
  const notices = useRef(new Map<ReminderView, Notification>());
  const next = useMemo(
    () =>
      nextReminder(now, config, prefs, cycle, earliestReview, todayComplete),
    [now, config, prefs, cycle, earliestReview, todayComplete],
  );
  const due = next && next.at <= now ? next : null;
  const key = cycle?.id + "/" + studyDayKey(now, config);
  const [sent, setSent] = useState<string[]>(readLedger);
  const preview = expanded
    ? nextReminder(
        now,
        config,
        prefs,
        cycle,
        earliestReview,
        todayComplete,
        allViews.filter((view) => sent.includes(deliveryId(key, view))),
      )
    : null;
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key === ledger) setSent(readLedger());
      if (event.key === browserKey) setBrowser(browserEnabled());
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const open = (view: ReminderView) => {
    setExpanded(false);
    setDelivered((previous) =>
      previous.filter((item) => !item.endsWith("/" + view)),
    );
    notices.current.get(view)?.close();
    onOpen(view);
  };
  const action = useRef(open);
  useEffect(() => {
    action.current = open;
  });
  useEffect(() => {
    const active = notices.current;
    const close = () => {
      active.forEach((n) => n.close());
      active.clear();
    };
    window.addEventListener("pagehide", close);
    return () => {
      close();
      window.removeEventListener("pagehide", close);
    };
  }, []);
  useEffect(() => {
    const allowed = browserEnabled();
    setBrowser(allowed);
    for (const [view, notice] of notices.current) {
      if (locked || !allowed || !due?.views.includes(view)) {
        notice.close();
        notices.current.delete(view);
      }
    }
    if (locked || !due) return;
    const { at, views } = due;
    let cancelled = false;
    async function deliver() {
      const repo = getDepthRepository();
      const [saved, settings] = await Promise.all([
        repo.getPlannerState(),
        repo.getLearningSettings(),
      ]);
      const zone = settings?.studyDay;
      if (
        zone &&
        (zone.timezone !== config.timezone ||
          zone.boundaryHour !== config.boundaryHour ||
          (zone.boundaryMinute ?? 0) !== (config.boundaryMinute ?? 0))
      )
        return;
      if (
        cancelled ||
        saved?.activeCycle?.id !== cycle?.id ||
        saved?.revision !== revision ||
        !saved.preferences.remindersEnabled ||
        Date.now() >= at + 60_000 ||
        document.documentElement.style.visibility === "hidden"
      )
        return;
      const previous = readLedger();
      let fresh = views.filter(
        (view) => !previous.includes(deliveryId(key, view)),
      );
      if (!fresh.length) return;
      if (fresh.includes("revision")) {
        const [attempts, overrides, sessions] = await Promise.all([
          repo.getAttempts(),
          repo.getQuestionOverrides(),
          repo.getSessions(),
        ]);
        const history = sessions.active
          ? [...sessions.history, sessions.active]
          : sessions.history;
        const learning = deriveLearningState(
          curriculum,
          mergeCanonicalAttempts(
            attempts,
            history.flatMap((session) => session.attempts),
          ),
          overrides,
          settings ?? DEFAULT_LEARNING_SETTINGS,
          Date.now(),
        );
        if (![...learning.byQuestion.values()].some((item) => item.isDue)) {
          fresh = fresh.filter((view) => view !== "revision");
        }
      }
      if (cancelled || !fresh.length || Date.now() >= at + 60_000) return;
      const ids = fresh.map((view) => deliveryId(key, view));
      const claimed = [...previous, ...ids].slice(-90);
      localStorage.setItem(ledger, JSON.stringify(claimed));
      setSent(claimed);
      setDelivered((old) => [
        ...old.filter((item) => item.startsWith(key + "/")),
        ...ids,
      ]);
      for (const view of fresh) {
        const notice = notify(view, (v) => action.current(v));
        if (notice) notices.current.set(view, notice);
      }
    }

    const attempt = navigator.locks
      ? navigator.locks.request(ledger, deliver)
      : deliver();
    // Retry on the next clock tick only after confirming eligibility and ownership.
    void attempt.catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [now, locked, key, due, revision, cycle?.id, config, curriculum]);
  async function toggleBrowser() {
    try {
      const allow =
        !browser && (await Notification.requestPermission()) === "granted";
      localStorage.setItem(browserKey, allow ? "yes" : "no");
      setBrowser(allow);
      if (!allow) notices.current.forEach((n) => n.close());
    } catch {
      setBrowser(false);
    }
  }
  if (locked) return null;
  const visible =
    due?.views.filter((view) => delivered.includes(deliveryId(key, view))) ??
    [];
  return (
    <div className="relative text-xs">
      <button
        aria-label="Reminders"
        aria-expanded={expanded}
        className="rounded-control p-2 hover:bg-surface-hover"
        onClick={() => {
          setExpanded(!expanded);
          setBrowser(browserEnabled());
        }}
      >
        <Bell size={16} />
      </button>
      {expanded && (
        <section
          aria-label="Reminder settings"
          className="fixed right-4 top-14 z-50 grid w-80 gap-3 rounded-control border border-border bg-surface p-4 shadow-xl"
        >
          <div className="flex justify-between">
            <strong>Reminders</strong>
            <button onClick={() => setExpanded(false)}>Close</button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={prefs.remindersEnabled}
              onChange={(e) => {
                update({ remindersEnabled: e.target.checked });
                setTest(false);
              }}
            />{" "}
            Enable reminders
          </label>
          {prefs.remindersEnabled && (
            <>
              <label className="flex justify-between">
                Daily time
                <input
                  type="time"
                  value={prefs.reminderTime}
                  className="bg-surface-subtle"
                  onChange={(e) => {
                    if (e.target.value)
                      update({ reminderTime: e.target.value });
                  }}
                />
              </label>
              <div className="flex justify-between">
                {allViews.map((view) => (
                  <label key={view}>
                    <input
                      type="checkbox"
                      checked={enabled.includes(view)}
                      onChange={(e) =>
                        update({
                          reminderViews: e.target.checked
                            ? [...enabled, view]
                            : enabled.filter((v) => v !== view),
                        })
                      }
                    />{" "}
                    {labels[view]}
                  </label>
                ))}
              </div>
              <p>
                {preview
                  ? "Next delivery · " +
                    new Date(preview.at).toLocaleString("en-GB", {
                      timeZone: config.timezone,
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) +
                    " · " +
                    config.timezone +
                    " · " +
                    preview.views.map((v) => labels[v]).join(", ")
                  : cycle
                    ? "No reminders scheduled"
                    : "Start a plan to schedule reminders."}
              </p>
              <p className="text-ink-secondary">
                {browser ? "Browser and in-app" : "In-app only"}. Keep Depth
                open. Sleeping devices, background tabs and browser settings can
                prevent delivery.
              </p>
              {typeof window !== "undefined" && window.Notification && (
                <button className="text-accent" onClick={toggleBrowser}>
                  {browser ? "Disable" : "Enable"} browser notifications
                </button>
              )}
              <button
                className="rounded-control border border-border p-2"
                onClick={() => {
                  setTest(true);
                  if (browser) {
                    const sample = notify("today", (v) => action.current(v));
                    if (sample) notices.current.set("today", sample);
                  }
                }}
              >
                Test reminder
              </button>
              {test && <p role="status">Test reminder received in Depth.</p>}
            </>
          )}
        </section>
      )}
      {!!visible.length && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex gap-3 rounded-control border border-border bg-surface p-4 shadow-xl"
        >
          {visible.map((view) => (
            <button
              className="text-accent"
              key={view}
              onClick={() => open(view)}
            >
              Open {labels[view]}
            </button>
          ))}
          <button
            onClick={() => {
              setDelivered([]);
              notices.current.forEach((n) => n.close());
            }}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
