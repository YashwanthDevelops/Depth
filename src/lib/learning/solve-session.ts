import type { AttemptDetails, AttemptOutcome, AttemptRecord, RevisionMode } from "./attempts";
import { createBlindCueState, revealCue, type BlindCueKind } from "./blind-revision";

import type { Difficulty } from "@/lib/curriculum/types";

export const modes = ["Elapsed", "Stopwatch", "Countdown", "Untimed"] as const;
export type SessionSource = "New" | "Custom" | "Revision" | "Mixed";

export interface Settings {
  minutes: number;
  mode: (typeof modes)[number];
  breaks: boolean;
  targets: Record<Difficulty, number>;
  budget: number;
  source: SessionSource;
  custom: string[];
  reviewOrder?: "reviews_first" | "new_first";
  blindMode?: boolean;
  revisionMode?: RevisionMode;
}

export const defaultSettings: Settings = {
  minutes: 60,
  mode: "Elapsed",
  breaks: false,
  budget: 240,
  targets: { Easy: 15, Medium: 30, Hard: 45 },
  source: "New",
  custom: [],
};

export const destinations = ["Queue end", "Today", "Tomorrow"] as const;
type Destination = (typeof destinations)[number];
export const minute = 60_000;
export const activities = ["New work", "Revision", "Theory", "Reflection"] as const;
type Activity = (typeof activities)[number];
type Interval = {
  question: string;
  kind: Activity | "break";
  start: number;
  end?: number;
  credit?: number;
};

export interface SolveSession {
  id: string;
  started: number;
  queue: string[];
  activity: Activity;
  intervals: Interval[];
  drafts: Record<string, AttemptDetails>;
  skips: { question: string; at: number; to: Destination; duration: number }[];
  attempts: AttemptRecord[];
  ended?: number;
  settings: Settings;
  reminderAt: number;
  finish?: boolean;
  continued?: string;
  blind?: boolean;
  revisionMode?: RevisionMode;
  reviewIds?: string[];
}

export function createSession(
  id: string,
  queue: string[],
  started: number,
  settings = defaultSettings,
  options?: { blind?: boolean; revisionMode?: RevisionMode; reviewIds?: string[] },
): SolveSession {
  const isRevisionSource = settings.source === "Revision" || settings.source === "Mixed";
  return {
    id,
    started,
    settings: structuredClone(settings),
    reminderAt: 50 * minute,
    queue: [...queue],
    activity: settings.source === "Revision" ? "Revision" : "New work",
    intervals: [],
    drafts: {},
    skips: [],
    attempts: [],
    ...(options?.blind !== undefined
      ? { blind: options.blind }
      : isRevisionSource
        ? { blind: settings.blindMode ?? true }
        : {}),
    ...(options?.revisionMode
      ? { revisionMode: options.revisionMode }
      : settings.revisionMode
        ? { revisionMode: settings.revisionMode }
        : {}),
    ...(options?.reviewIds?.length ? { reviewIds: [...options.reviewIds] } : {}),
  };
}

export function running(s: SolveSession) {
  const last = s.intervals.at(-1);
  return last?.end === undefined ? last : undefined;
}

export function totals(s: SolveSession, now: number, since = -Infinity) {
  const time = {
    active: 0,
    current: 0,
    break: 0,
    "New work": 0,
    Revision: 0,
    Theory: 0,
    Reflection: 0,
  };
  for (const part of s.intervals) {
    const duration =
      part.credit !== undefined
        ? part.start >= since
          ? part.credit
          : 0
        : Math.max(0, (part.end ?? now) - Math.max(since, part.start));
    time[part.kind] += duration;
    if (part.kind !== "break") {
      time.active += duration;
      if (part.question === s.queue[0]) time.current += duration;
    }
  }
  return time;
}

export type Action =
  | { type: "start" | "pause" | "break" }
  | { type: "activity"; kind: Activity }
  | { type: "correct"; duration: number }
  | { type: "draft"; patch: AttemptDetails }
  | { type: "reveal"; cue: string }
  | { type: "blind"; enabled: boolean }
  | { type: "mode"; mode: RevisionMode }
  | { type: "skip"; to: Destination }
  | { type: "record"; outcome: AttemptOutcome; gaveUp?: boolean }
  | { type: "end" | "postpone" | "extend" | "finish" | "continue" }
  | { type: "switch"; id: string; launch?: boolean };

export function changeSession(
  s: SolveSession,
  action: Action,
  now: number,
): AttemptRecord | undefined {
  const question = s.queue[0];
  if (s.ended !== undefined || !question) return;
  if (action.type === "draft") {
    s.drafts[question] = { ...s.drafts[question], ...action.patch };
    return;
  }
  if (action.type === "blind") {
    s.blind = action.enabled;
    return;
  }
  if (action.type === "mode") {
    s.revisionMode = action.mode;
    s.drafts[question] = { ...s.drafts[question], mode: action.mode };
    return;
  }
  if (action.type === "reveal") {
    const currentDraft = s.drafts[question] ?? {};
    const nextBlind = revealCue(
      createBlindCueState(
        Boolean(s.blind),
        (currentDraft.revealedCues ?? []) as BlindCueKind[],
      ),
      action.cue as BlindCueKind,
    );
    const suggested = nextBlind.suggestedAssistance;
    const nextAssistance =
      suggested !== undefined &&
      (currentDraft.assistance === undefined || currentDraft.assistance < suggested)
        ? suggested
        : currentDraft.assistance;
    s.drafts[question] = {
      ...currentDraft,
      revealedCues: [...nextBlind.revealedCues],
      ...(nextAssistance !== undefined ? { assistance: nextAssistance } : {}),
    };
    return;
  }
  switch (action.type) {
    case "postpone":
      s.reminderAt = totals(s, now).active + 10 * minute;
      return;
    case "extend":
      s.settings.minutes = Math.max(s.settings.minutes, Math.floor(totals(s, now).active / minute)) + 15;
      return;
    case "finish":
      s.finish = true;
      return;
    case "continue":
      s.continued = question;
      return;
  }
  const open = running(s);
  if (open) open.end = Math.max(now, open.start);
  switch (action.type) {
    case "activity":
      s.activity = action.kind;
      if (open) s.intervals.push({ question, kind: s.activity, start: now });
      break;
    case "correct": {
      if (!Number.isFinite(action.duration) || action.duration < 0) break;
      let excess = totals(s, now).current - action.duration;
      if (excess < 0) {
        s.intervals.push({ question, kind: s.activity, start: now, end: now, credit: -excess });
      }
      for (let i = s.intervals.length - 1; i >= 0 && excess > 0; i--) {
        const part = s.intervals[i];
        if (part.question !== question || part.kind === "break" || part.end === undefined) continue;
        const removed = Math.min(excess, part.credit ?? part.end - part.start);
        if (part.credit !== undefined) part.credit -= removed;
        else part.end -= removed;
        excess -= removed;
      }
      break;
    }
    case "end":
      s.ended = now;
      break;
    case "record": {
      const draft = s.drafts[question] ?? {};
      const effectiveMode = draft.mode ?? s.revisionMode;
      const attempt: AttemptRecord = {
        ...draft,
        ...(effectiveMode ? { mode: effectiveMode } : {}),
        ...(s.blind !== undefined ? { blindMode: s.blind } : {}),
        ...(action.gaveUp && { gaveUp: true }),
        id: s.id + "/" + question,
        sessionId: s.id,
        questionId: question,
        leetcodeId: Number(question.slice(3)),
        outcome: action.outcome,
        recordedAt: new Date(now).toISOString(),
        durationMs: totals(s, now).current,
      };
      s.attempts.push(attempt);
      s.queue.shift();
      if (!s.queue.length || s.finish) s.ended = now;
      return attempt;
    }
    case "skip":
      s.skips.push({ question, at: now, to: action.to, duration: totals(s, now).current });
      s.queue.shift();
      if (action.to === "Queue end") s.queue.push(question);
      if (!s.queue.length || s.finish) s.ended = now;
      break;
    case "switch":
      if (s.queue.includes(action.id)) {
        s.queue = [action.id, ...s.queue.filter((id) => id !== action.id)];
        if (action.launch) s.intervals.push({ question: action.id, kind: s.activity, start: now });
      }
      break;
    case "start":
    case "break":
      if (action.type === "break") s.reminderAt = totals(s, now).active + 50 * minute;
      s.intervals.push({
        question: s.queue[0],
        kind: action.type === "break" ? "break" : s.activity,
        start: now,
      });
      break;
  }
}

export function sessionAlerts(s: SolveSession, difficulty: Difficulty, now: number) {
  const time = totals(s, now);
  const { settings } = s;
  const target = settings.targets[difficulty] * minute;
  return {
    target,
    over:
      ["Elapsed", "Countdown"].includes(settings.mode) &&
      time.current >= target &&
      s.continued !== s.queue[0],
    expired: !s.finish && settings.minutes > 0 && time.active >= settings.minutes * minute,
    reminder: settings.breaks && time.active >= s.reminderAt,
    unusual: time.current >= 120 * minute || time.active >= 360 * minute,
  };
}

export function dayQueue(
  ids: string[],
  sessions: SolveSession[],
  midnight: number,
  canonicalAttempts?: readonly AttemptRecord[],
) {
  const held = new Map<string, Destination>();
  const deletedIds = new Set(
    canonicalAttempts?.filter((a) => Boolean(a.deletedAt)).map((a) => a.id) ?? [],
  );
  for (const s of sessions) {
    for (const skip of s.skips) {
      if (skip.at >= midnight && skip.to !== "Queue end") held.set(skip.question, skip.to);
    }
    for (const a of s.attempts) {
      if (!deletedIds.has(a.id)) held.delete(a.questionId);
    }
  }
  const open = new Set(ids);
  return {
    ready: ids.filter((id) => !held.has(id)),
    unfinished: [...held.keys()].filter((id) => held.get(id) === "Today" && open.has(id)),
  };
}
