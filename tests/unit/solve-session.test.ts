import { expect, test } from "vitest";
import {
  createSession,
  changeSession,
  totals,
  sessionAlerts,
  dayQueue,
  defaultSettings,
} from "@/lib/learning/solve-session";

import { sanitizeAttemptRecord } from "@/lib/learning/attempts";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { nextState } from "@/lib/learning/session-state";

const minute = 60_000;
const start = () => createSession("one", ["lc-485", "lc-121", "lc-1"], 0);

test("switching pauses work, pauses and breaks never inflate practice time", () => {
  const s = start();
  changeSession(s, { type: "start" }, 0);
  changeSession(s, { type: "switch", id: "lc-121" }, 10 * minute);
  changeSession(s, { type: "start" }, 15 * minute);
  changeSession(s, { type: "break" }, 20 * minute);
  changeSession(s, { type: "start" }, 30 * minute);
  changeSession(s, { type: "pause" }, 32 * minute);
  expect(totals(s, 40 * minute)).toMatchObject({
    active: 17 * minute,
    break: 10 * minute,
    current: 7 * minute,
  });
});

test("skips keep time and draft, and a saved outcome round-trips without changing old attempts", () => {
  const s = start();
  changeSession(s, { type: "start" }, 0);
  changeSession(
    s,
    { type: "draft", patch: { assistance: 2, tags: ["Concept", "Bounds"], note: "Check" } },
    minute,
  );
  changeSession(s, { type: "skip", to: "Queue end" }, 3 * minute);
  expect(s.queue).toEqual(["lc-121", "lc-1", "lc-485"]);
  changeSession(s, { type: "switch", id: "lc-485" }, 5 * minute);
  changeSession(s, { type: "start" }, 6 * minute);
  const attempt = changeSession(s, { type: "record", outcome: "solved_with_help" }, 7 * minute);
  expect(sanitizeAttemptRecord(attempt)).toMatchObject({
    sessionId: "one",
    durationMs: 240000,
    assistance: 2,
    tags: ["Concept", "Bounds"],
    note: "Check",
  });
  const old = {
    id: "old",
    leetcodeId: 485,
    questionId: "lc-485",
    outcome: "could_not_solve",
    recordedAt: "2025-01-01",
  };
  expect(sanitizeAttemptRecord(old)).toEqual(old);
});

test("active totals respect study midnight, corrections, multiple activities and sessions", () => {
  const s = start();
  changeSession(s, { type: "start" }, 0);
  changeSession(s, { type: "activity", kind: "Theory" }, 10 * minute);
  changeSession(s, { type: "activity", kind: "Reflection" }, 15 * minute);
  changeSession(s, { type: "correct", duration: 17 * minute }, 20 * minute);
  expect(totals(s, 25 * minute, 5 * minute)).toMatchObject({
    active: 12 * minute,
    Theory: 5 * minute,
    Reflection: 2 * minute,
  });
  changeSession(s, { type: "correct", duration: 22 * minute }, 26 * minute);
  expect(totals(s, 27 * minute).active).toBe(22 * minute);
  changeSession(s, { type: "end" }, 30 * minute);
  const next = start();
  changeSession(next, { type: "activity", kind: "Revision" }, 31 * minute);
  changeSession(next, { type: "start" }, 31 * minute);
  expect(totals(next, 33 * minute).Revision).toBe(2 * minute);
  expect(totals(s, 33 * minute).active).toBe(22 * minute);
});

test("overruns keep counting, reminders can wait and finish-current ends on the outcome", () => {
  const s = createSession("s", ["lc-485", "lc-121"], 0, { ...defaultSettings, breaks: true });
  changeSession(s, { type: "start" }, 0);
  expect(sessionAlerts(s, "Easy", 50 * minute)).toMatchObject({
    over: true,
    reminder: true,
    expired: false,
  });
  changeSession(s, { type: "postpone" }, 50 * minute);
  expect(sessionAlerts(s, "Easy", 51 * minute).reminder).toBe(false);
  expect(sessionAlerts(s, "Easy", 61 * minute).expired).toBe(true);
  changeSession(s, { type: "finish" }, 61 * minute);
  expect(
    changeSession(s, { type: "record", outcome: "could_not_solve" }, 62 * minute)?.durationMs,
  ).toBe(62 * minute);
  expect(s.ended).toBe(62 * minute);
});

test("deferred work stays out of today's practice queue until the next local day and drops externally completed items", () => {
  const s = start();
  changeSession(s, { type: "skip", to: "Tomorrow" }, minute);
  changeSession(s, { type: "skip", to: "Today" }, 2 * minute);
  expect(dayQueue(["lc-485", "lc-121", "lc-1"], [s], 0)).toEqual({
    ready: ["lc-1"],
    unfinished: ["lc-121"],
  });
  expect(dayQueue(["lc-485", "lc-1"], [s], 0)).toEqual({
    ready: ["lc-1"],
    unfinished: [],
  });
  expect(dayQueue(["lc-485", "lc-121", "lc-1"], [s], 86400000).ready).toEqual([
    "lc-485",
    "lc-121",
    "lc-1",
  ]);
});

test("extending an expired session clears expiry even past a 15-minute overrun", () => {
  const s = createSession("ext", ["lc-485"], 0, { ...defaultSettings, minutes: 60 });
  changeSession(s, { type: "start" }, 0);
  expect(sessionAlerts(s, "Easy", 76 * minute).expired).toBe(true);
  changeSession(s, { type: "extend" }, 76 * minute);
  expect(sessionAlerts(s, "Easy", 76 * minute).expired).toBe(false);
  expect(s.settings.minutes).toBe(91);
});

test("stale session starts and duplicate submissions cannot overwrite the winner", async () => {
  const repo = new MemoryDepthRepository();
  const initial = await repo.getSessions();
  const started = nextState(initial, { type: "begin", session: start() }, 0);
  expect(await repo.commitSession(started)).toBe(true);
  expect(await repo.commitSession(started)).toBe(false);
  const result = nextState(started, { type: "record", outcome: "confident_and_optimal" }, minute);
  expect(await repo.commitSession(result)).toBe(true);
  expect(await repo.commitSession(result)).toBe(false);
  expect(await repo.getAttempts()).toHaveLength(1);
  expect((await repo.getSessions()).active?.queue[0]).toBe("lc-121");
});
