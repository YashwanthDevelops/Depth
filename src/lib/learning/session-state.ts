import { sanitizeAttemptRecord, type AttemptRecord } from "./attempts";
import {
  activities,
  changeSession,
  defaultSettings,
  destinations,
  modes,
  type Action,
  type Settings,
  type SolveSession,
} from "./solve-session";

export interface SessionState {
  revision: number;
  settings: Settings;
  active: SolveSession | null;
  history: SolveSession[];
}
export interface SessionWrite extends SessionState {
  attempt?: AttemptRecord;
  completed?: SolveSession;
}

export type Command =
  | Action
  | { type: "begin"; session: SolveSession; direct?: boolean }
  | { type: "settings"; settings: Settings };

export function emptySessions(): SessionState {
  return { revision: 0, settings: structuredClone(defaultSettings), active: null, history: [] };
}

export function nextState(state: SessionState, command: Command, now: number): SessionWrite {
  const next: SessionWrite = {
    revision: state.revision + 1,
    settings: state.settings,
    history: state.history,
    active: structuredClone(state.active),
  };
  if (command.type === "settings") {
    next.settings = command.settings;
  } else if (command.type === "begin") {
    if (next.active) throw new Error("A session is already active.");
    next.active = command.session;
    if (!command.direct) next.settings = command.session.settings;
  } else {
    if (!next.active) throw new Error("Session already ended.");
    next.attempt = changeSession(next.active, command, now);
    if (next.active.ended !== undefined) {
      next.completed = next.active;
      next.history = [...next.history, next.active];
      next.active = null;
    }
  }
  return next;
}

function validSettings(s: Settings) {
  return (
    s &&
    modes.includes(s.mode) &&
    Number.isInteger(s.minutes) &&
    s.minutes >= 0 &&
    Number.isInteger(s.budget) &&
    s.budget > 0 &&
    typeof s.breaks === "boolean" &&
    (s.source === "New" || s.source === "Custom" || s.source === "Revision" || s.source === "Mixed") &&
    Array.isArray(s.custom) &&
    [s.targets?.Easy, s.targets?.Medium, s.targets?.Hard].every((n) => Number.isInteger(n) && n > 0)
  );
}

function validSession(s: SolveSession) {
  return (
    s &&
    typeof s.id === "string" &&
    Number.isFinite(s.started) &&
    validSettings(s.settings) &&
    Array.isArray(s.queue) &&
    s.queue.every((q) => /^lc-\d+$/.test(q)) &&
    activities.includes(s.activity) &&
    Number.isFinite(s.reminderAt) &&
    Array.isArray(s.attempts) &&
    s.attempts.every((a) => sanitizeAttemptRecord(a)?.sessionId === s.id) &&
    Array.isArray(s.skips) &&
    s.skips.every((k) => destinations.includes(k.to) && Number.isFinite(k.at)) &&
    s.drafts &&
    typeof s.drafts === "object" &&
    Object.values(s.drafts).every(
      (d) =>
        d &&
        (d.note === undefined || typeof d.note === "string") &&
        (d.reflection === undefined || typeof d.reflection === "string") &&
        (d.tags === undefined ||
          (Array.isArray(d.tags) && d.tags.every((t) => typeof t === "string"))),
    ) &&
    Array.isArray(s.intervals) &&
    s.intervals.every(
      (i, index) =>
        (i.kind === "break" || activities.includes(i.kind)) &&
        Number.isFinite(i.start) &&
        (i.credit === undefined || Number.isFinite(i.credit)) &&
        (i.end === undefined ? index === s.intervals.length - 1 : Number.isFinite(i.end)),
    )
  );
}

export function restoreSessions(
  head: Omit<SessionState, "history"> | undefined,
  history: SolveSession[],
): SessionState {
  if (!head && !history.length) return emptySessions();
  if (
    !head ||
    !Number.isSafeInteger(head.revision) ||
    !validSettings(head.settings) ||
    (head.active !== null &&
      (!validSession(head.active) ||
        !head.active.queue.length ||
        head.active.ended !== undefined)) ||
    !history.every((s) => validSession(s) && Number.isFinite(s.ended))
  ) {
    throw new Error("Invalid session data");
  }
  return { ...head, history };
}
