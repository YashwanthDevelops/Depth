"use client";

import { Bell } from "lucide-react";

import { useEffect, useRef, useState } from "react";

import type { StudyDayConfig } from "@/lib/learning/study-day";

import {
  allViews,
  labels,
  nextReminder,
  type ReminderView,
} from "@/lib/planner/reminders";

import type { PlannerState, PreparationPreferences } from "@/lib/planner/types";

import { getDepthRepository } from "@/lib/storage/repository";

import { useCloudLocked } from "./cloud-controls";

const browserKey = "depth:browser-reminders";

const ledger = "depth:delivered-reminders";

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

  now: number;

  config: StudyDayConfig;

  todayComplete: boolean;
  earliestReview: string | null;

  update: (patch: Partial<PreparationPreferences>) => void;

  onOpen: (view: ReminderView) => void;
}

export function Reminders({
  state,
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

  const next = nextReminder(
    now,
    config,
    prefs,
    cycle,
    earliestReview,
    todayComplete,
  );

  const due = next && next.at <= now ? next : null;

  const key = due ? cycle?.id + "/" + due.day : "";

  const pending = due?.views.join(",") ?? "";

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
      if (locked || !allowed || !pending.split(",").includes(view)) {
        notice.close();

        notices.current.delete(view);
      }
    }

    if (locked || !key) return;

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

      const previous: string[] = JSON.parse(
        localStorage.getItem(ledger) ?? "[]",
      );

      const fresh = allViews.filter(
        (view) =>
          pending.split(",").includes(view) &&
          !previous.includes(key + "/" + view),
      );

      if (!fresh.length) return;

      const ids = fresh.map((view) => key + "/" + view);

      localStorage.setItem(
        ledger,
        JSON.stringify([...previous, ...ids].slice(-90)),
      );

      setDelivered((old) => [
        ...old.filter((item) => item.startsWith(key + "/")),
        ...ids,
      ]);

      for (const view of fresh) {
        const notice = notify(view, (v) => action.current(v));

        if (notice) notices.current.set(view, notice);
      }
    }

    const at = due?.at ?? 0;

    const attempt = navigator.locks
      ? navigator.locks.request(ledger, deliver)
      : deliver();

    void attempt.catch(() => {
      if (!cancelled)
        setDelivered(pending.split(",").map((view) => key + "/" + view));
    });

    return () => {
      cancelled = true;
    };
  }, [now, locked, key, pending, revision, due?.at, cycle?.id, config]);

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
    due?.views.filter((view) => delivered.includes(key + "/" + view)) ?? [];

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
                {next
                  ? "Next delivery · " +
                    new Date(next.at).toLocaleString("en-GB", {
                      timeZone: config.timezone,
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) +
                    " · " +
                    config.timezone +
                    " · " +
                    next.views.map((v) => labels[v]).join(", ")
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
