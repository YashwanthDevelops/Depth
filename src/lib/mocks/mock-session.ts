import {
  DEFAULT_MOCK_DURATION_MINUTES,
  clampMockDuration,
  type MockSlot,
} from "@/lib/planner/types";

export type MockSessionStatus = "active" | "paused" | "submitted" | "expired";
export type MockSubmissionOutcome = "submitted" | "expired";

export interface SyntheticMockPrompt {
  itemId: string;
  label: string;
  prompt: string;
}

export interface MockQuestionState {
  itemId: string;
  label: string;
  prompt: string;
  activeMs: number;
  attempted: boolean;
  workText: string;
  firstWorkedAtMs: number | null;
  lastWorkedAtMs: number | null;
  markedDone: boolean;
}

export interface MockSubmissionQuestionEvidence {
  itemId: string;
  label: string;
  activeMs: number;
  attempted: boolean;
  workText: string;
  markedDone: boolean;
  firstWorkedAtMs: number | null;
  lastWorkedAtMs: number | null;
}

export interface MockSubmission {
  submissionId: string;
  sessionId: string;
  slotId: string;
  pairId: string;
  pairOrder: number;
  label: string;
  outcome: MockSubmissionOutcome;
  startedAtMs: number;
  deadlineAtMs: number;
  endedAtMs: number;
  durationMinutes: number;
  pauseAllowed: boolean;
  totalPausedMs: number;
  elapsedActiveMs: number;
  totalQuestionActiveMs: number;
  questions: [MockSubmissionQuestionEvidence, MockSubmissionQuestionEvidence];
}

export interface PrivateSitting {
  startedAtMs: number;
  pairOrder: number;
  durationMinutes: number;
  prompts: [string, string];
}

export interface MockSession {
  privateSitting?: true;
  id: string;
  slotId: string;
  cycleId: string;
  pairId: string;
  pairOrder: number;
  label: string;
  durationMinutes: number;
  pauseAllowed: boolean;
  status: MockSessionStatus;
  startedAtMs: number;
  deadlineAtMs: number;
  pausedAtMs: number | null;
  pauses?: { start: number; end: number }[];
  totalPausedMs: number;
  endedAtMs: number | null;
  activeQuestionId: string;
  lastTickAtMs: number;
  questions: [MockQuestionState, MockQuestionState];
  submission: MockSubmission | null;
}

export type MockStartFailureReason =
  | "competing-mock-session"
  | "competing-solve-session"
  | "already-completed"
  | "slot-unavailable";

export type MockStartResult =
  | { ok: true; session: MockSession }
  | { ok: false; reason: MockStartFailureReason; message: string };

export interface MockPauseResult {
  ok: boolean;
  session: MockSession;
  message?: string;
}

export interface LiveMockSessionSnapshot {
  remainingMs: number;
  elapsedActiveMs: number;
  isExpired: boolean;
  questionActiveMs: Record<string, number>;
}

const FICTIONAL_PROMPT_TEMPLATES: readonly [string, string][] = [
  [
    "Given a sequence of fictional parcel weights and a daily crate limit, return the minimum number of days needed to ship all parcels in order.",
    "Given a grid of fictional sensor readings with blocked cells, determine the shortest safe route length from the top-left corner to the bottom-right corner.",
  ],
  [
    "Given a log of fictional badge scans with timestamps, find the earliest window where every team member appears at least once.",
    "Given a list of fictional task durations and dependency pairs, compute the earliest completion order or report that a cycle exists.",
  ],
  [
    "Given a string of fictional signal tokens, return the length of the longest contiguous segment containing at most two distinct token types.",
    "Given a sorted list of fictional station positions and a step limit, return the minimum number of relay towers required to cover every station.",
  ],
];

/**
 * Generates fictional assessment prompts for a given pair order.
 * Revealed only after a mock session has been started.
 * Never exposes real questions, difficulty, patterns, hints, notes or templates.
 */
export function getSyntheticMockPromptPair(
  pairOrder: number,
): readonly [SyntheticMockPrompt, SyntheticMockPrompt] {
  const padded = String(pairOrder).padStart(2, "0");
  const templatePair =
    FICTIONAL_PROMPT_TEMPLATES[(pairOrder - 1) % FICTIONAL_PROMPT_TEMPLATES.length] ??
    FICTIONAL_PROMPT_TEMPLATES[0]!;
  return [
    {
      itemId: `mock-${padded}-a`,
      label: `Fictional Problem ${padded}-A`,
      prompt: templatePair[0],
    },
    {
      itemId: `mock-${padded}-b`,
      label: `Fictional Problem ${padded}-B`,
      prompt: templatePair[1],
    },
  ] as const;
}

export function isMockSessionRunning(session: MockSession): boolean {
  return session.status === "active" || session.status === "paused";
}

export function getActiveMockSession(
  sessions: readonly MockSession[],
): MockSession | null {
  return sessions.find((s) => isMockSessionRunning(s)) ?? null;
}

export function getMockSessionForSlot(
  sessions: readonly MockSession[],
  slotId: string,
): MockSession | null {
  return sessions.find((s) => s.slotId === slotId) ?? null;
}

function buildSubmission(
  session: MockSession,
  outcome: MockSubmissionOutcome,
  endedAtMs: number,
): MockSubmission {
  const elapsedActiveMs = Math.max(
    0,
    endedAtMs - session.startedAtMs - session.totalPausedMs,
  );
  const q0 = session.questions[0];
  const q1 = session.questions[1];
  const evidence: [MockSubmissionQuestionEvidence, MockSubmissionQuestionEvidence] = [
    {
      itemId: q0.itemId,
      label: q0.label,
      activeMs: q0.activeMs,
      attempted: q0.attempted,
      workText: q0.workText,
      markedDone: q0.markedDone,
      firstWorkedAtMs: q0.firstWorkedAtMs,
      lastWorkedAtMs: q0.lastWorkedAtMs,
    },
    {
      itemId: q1.itemId,
      label: q1.label,
      activeMs: q1.activeMs,
      attempted: q1.attempted,
      workText: q1.workText,
      markedDone: q1.markedDone,
      firstWorkedAtMs: q1.firstWorkedAtMs,
      lastWorkedAtMs: q1.lastWorkedAtMs,
    },
  ];
  return {
    submissionId: `sub-${session.id}`,
    sessionId: session.id,
    slotId: session.slotId,
    pairId: session.pairId,
    pairOrder: session.pairOrder,
    label: session.label,
    outcome,
    startedAtMs: session.startedAtMs,
    deadlineAtMs: session.deadlineAtMs,
    endedAtMs,
    durationMinutes: session.durationMinutes,
    pauseAllowed: session.pauseAllowed,
    totalPausedMs: session.totalPausedMs,
    elapsedActiveMs,
    totalQuestionActiveMs: q0.activeMs + q1.activeMs,
    questions: evidence,
  };
}

function creditActiveTime(
  questions: [MockQuestionState, MockQuestionState],
  activeQuestionId: string,
  deltaMs: number,
): [MockQuestionState, MockQuestionState] {
  if (deltaMs <= 0) return questions;
  return [
    questions[0].itemId === activeQuestionId
      ? { ...questions[0], activeMs: questions[0].activeMs + deltaMs }
      : questions[0],
    questions[1].itemId === activeQuestionId
      ? { ...questions[1], activeMs: questions[1].activeMs + deltaMs }
      : questions[1],
  ];
}

function finalizeSession(
  session: MockSession,
  outcome: MockSubmissionOutcome,
  endedAtMs: number,
): MockSession {
  if (session.status === "submitted" || session.status === "expired") {
    return session;
  }
  const effectiveEnd = Math.min(endedAtMs, session.deadlineAtMs);
  const delta =
    session.status === "active"
      ? Math.max(0, effectiveEnd - session.lastTickAtMs)
      : 0;
  const totalPausedMs =
    session.status === "paused" && session.pausedAtMs !== null
      ? session.totalPausedMs + Math.max(0, effectiveEnd - session.pausedAtMs)
      : session.totalPausedMs;
  const nextQuestions = creditActiveTime(
    session.questions,
    session.activeQuestionId,
    delta,
  );
  if (session.privateSitting) {
    for (const [i, q] of nextQuestions.entries()) {
      if (!q.attempted) nextQuestions[i] = { ...q, prompt: "" };
    }
  }
  const base: MockSession = {
    ...session,
    status: outcome,
    ...(session.pausedAtMs === null ? {} : {
      pauses: [...(session.pauses ?? []), { start: session.pausedAtMs, end: effectiveEnd }],
    }),
    pausedAtMs: null,
    totalPausedMs,
    endedAtMs: effectiveEnd,
    lastTickAtMs: effectiveEnd,
    questions: nextQuestions,
  };
  return {
    ...base,
    submission: buildSubmission(base, outcome, effectiveEnd),
  };
}

export function startMockSession(input: {
  sitting?: PrivateSitting;
  slot: MockSlot | null | undefined;
  nowMs: number;
  pauseAllowed?: boolean;
  existingSessions?: readonly MockSession[];
  hasActiveSolveSession?: boolean;
}): MockStartResult {
  const { slot, sitting } = input;
  const nowMs = sitting?.startedAtMs ?? input.nowMs;
  const existing = input.existingSessions ?? [];

  if (!slot || slot.status === "skipped" || (sitting && sitting.pairOrder !== slot.pairOrder)) {
    return {
      ok: false,
      reason: "slot-unavailable",
      message: "This mock slot is not available to start.",
    };
  }

  if (existing.some((s) => isMockSessionRunning(s))) {
    return {
      ok: false,
      reason: "competing-mock-session",
      message: "Finish or submit your active mock session before starting another.",
    };
  }

  if (input.hasActiveSolveSession) {
    return {
      ok: false,
      reason: "competing-solve-session",
      message: "Finish your active practice session before starting a timed mock.",
    };
  }

  const priorForSlot = existing.find((s) => s.slotId === slot.id);
  if (
    priorForSlot &&
    (priorForSlot.status === "submitted" || priorForSlot.status === "expired")
  ) {
    return {
      ok: false,
      reason: "already-completed",
      message: "This mock has already been submitted and cannot be restarted.",
    };
  }

  if (slot.status === "completed") {
    return {
      ok: false,
      reason: "already-completed",
      message: "This mock slot is already marked completed.",
    };
  }

  const durationMinutes = clampMockDuration(
    sitting?.durationMinutes ?? slot.durationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );
  const pauseAllowed = !sitting && Boolean(input.pauseAllowed);
  const prompts = sitting
    ? sitting.prompts.map((prompt, index) => ({
        itemId: "mock-" + String(slot.pairOrder).padStart(2, "0") + (index ? "-b" : "-a"),
        label: "Question " + (index + 1),
        prompt,
      }))
    : getSyntheticMockPromptPair(slot.pairOrder);
  const sessionId = `mock-session-${slot.id}-${nowMs}`;

  const session: MockSession = {
    ...(sitting && { privateSitting: true as const }),
    id: sessionId,
    slotId: slot.id,
    cycleId: slot.cycleId,
    pairId: slot.pairId,
    pairOrder: slot.pairOrder,
    label: slot.label,
    durationMinutes,
    pauseAllowed,
    status: "active",
    startedAtMs: nowMs,
    deadlineAtMs: nowMs + durationMinutes * 60_000,
    pausedAtMs: null,
    totalPausedMs: 0,
    endedAtMs: null,
    activeQuestionId: prompts[0].itemId,
    lastTickAtMs: nowMs,
    questions: [
      {
        itemId: prompts[0].itemId,
        label: prompts[0].label,
        prompt: prompts[0].prompt,
        activeMs: 0,
        attempted: false,
        workText: "",
        firstWorkedAtMs: null,
        lastWorkedAtMs: null,
        markedDone: false,
      },
      {
        itemId: prompts[1].itemId,
        label: prompts[1].label,
        prompt: prompts[1].prompt,
        activeMs: 0,
        attempted: false,
        workText: "",
        firstWorkedAtMs: null,
        lastWorkedAtMs: null,
        markedDone: false,
      },
    ],
    submission: null,
  };

  return { ok: true, session };
}

export function reconcileMockSession(
  session: MockSession,
  nowMs: number,
): MockSession {
  if (session.status === "submitted" || session.status === "expired") {
    return session;
  }
  if (session.status === "paused") {
    return session;
  }
  if (nowMs >= session.deadlineAtMs) {
    return finalizeSession(session, "expired", session.deadlineAtMs);
  }
  const delta = Math.max(0, nowMs - session.lastTickAtMs);
  if (delta === 0) return session;
  return {
    ...session,
    lastTickAtMs: Math.max(session.lastTickAtMs, nowMs),
    questions: creditActiveTime(session.questions, session.activeQuestionId, delta),
  };
}

export function getMockCountdownMs(session: MockSession, nowMs: number): number {
  if (session.status === "submitted" || session.status === "expired") {
    const end = session.endedAtMs ?? session.deadlineAtMs;
    return Math.max(0, session.deadlineAtMs - end);
  }
  if (session.status === "paused" && session.pausedAtMs !== null) {
    return Math.max(0, session.deadlineAtMs - session.pausedAtMs);
  }
  return Math.max(0, session.deadlineAtMs - nowMs);
}

export function getLiveMockSessionSnapshot(
  session: MockSession,
  nowMs: number,
): LiveMockSessionSnapshot {
  const remainingMs = getMockCountdownMs(session, nowMs);
  const isExpired =
    session.status === "expired" ||
    (session.status === "active" && nowMs >= session.deadlineAtMs);

  const pendingDelta =
    session.status === "active"
      ? Math.max(0, Math.min(nowMs, session.deadlineAtMs) - session.lastTickAtMs)
      : 0;

  const q0Active =
    session.questions[0].activeMs +
    (session.questions[0].itemId === session.activeQuestionId ? pendingDelta : 0);
  const q1Active =
    session.questions[1].activeMs +
    (session.questions[1].itemId === session.activeQuestionId ? pendingDelta : 0);

  return {
    remainingMs,
    elapsedActiveMs: q0Active + q1Active,
    isExpired,
    questionActiveMs: {
      [session.questions[0].itemId]: q0Active,
      [session.questions[1].itemId]: q1Active,
    },
  };
}

export function switchMockQuestion(
  session: MockSession,
  targetItemId: string,
  nowMs: number,
): MockSession {
  const reconciled = reconcileMockSession(session, nowMs);
  if (reconciled.status === "submitted" || reconciled.status === "expired") {
    return reconciled;
  }
  const hasTarget =
    reconciled.questions[0].itemId === targetItemId ||
    reconciled.questions[1].itemId === targetItemId;
  if (!hasTarget || reconciled.activeQuestionId === targetItemId) {
    return reconciled;
  }
  return {
    ...reconciled,
    activeQuestionId: targetItemId,
  };
}

export function updateMockQuestionWork(
  session: MockSession,
  itemId: string,
  workText: string,
  nowMs: number,
): MockSession {
  const reconciled = reconcileMockSession(session, nowMs);
  if (reconciled.status === "submitted" || reconciled.status === "expired") {
    return reconciled;
  }
  const hasMeaningfulWork = workText.trim().length > 0;
  const updateQuestion = (q: MockQuestionState): MockQuestionState => {
    if (q.itemId !== itemId) return q;
    const nextAttempted = q.attempted || hasMeaningfulWork;
    return {
      ...q,
      workText,
      attempted: nextAttempted,
      firstWorkedAtMs:
        q.firstWorkedAtMs !== null
          ? q.firstWorkedAtMs
          : hasMeaningfulWork
            ? nowMs
            : null,
      lastWorkedAtMs: hasMeaningfulWork ? nowMs : q.lastWorkedAtMs,
    };
  };
  return {
    ...reconciled,
    questions: [
      updateQuestion(reconciled.questions[0]),
      updateQuestion(reconciled.questions[1]),
    ],
  };
}

export function setMockQuestionAttempted(
  session: MockSession,
  itemId: string,
  attempted: boolean,
  nowMs: number,
): MockSession {
  const reconciled = reconcileMockSession(session, nowMs);
  if (reconciled.status === "submitted" || reconciled.status === "expired") {
    return reconciled;
  }
  const updateQuestion = (q: MockQuestionState): MockQuestionState => {
    if (q.itemId !== itemId) return q;
    return {
      ...q,
      attempted,
      firstWorkedAtMs:
        attempted && q.firstWorkedAtMs === null ? nowMs : q.firstWorkedAtMs,
      lastWorkedAtMs: attempted ? nowMs : q.lastWorkedAtMs,
    };
  };
  return {
    ...reconciled,
    questions: [
      updateQuestion(reconciled.questions[0]),
      updateQuestion(reconciled.questions[1]),
    ],
  };
}

export function setMockQuestionMarkedDone(
  session: MockSession,
  itemId: string,
  markedDone: boolean,
  nowMs: number,
): MockSession {
  const reconciled = reconcileMockSession(session, nowMs);
  if (reconciled.status === "submitted" || reconciled.status === "expired") {
    return reconciled;
  }
  const updateQuestion = (q: MockQuestionState): MockQuestionState => {
    if (q.itemId !== itemId) return q;
    const nextAttempted = q.attempted || markedDone;
    return {
      ...q,
      markedDone,
      attempted: nextAttempted,
      firstWorkedAtMs:
        nextAttempted && q.firstWorkedAtMs === null ? nowMs : q.firstWorkedAtMs,
      lastWorkedAtMs: nextAttempted ? nowMs : q.lastWorkedAtMs,
    };
  };
  return {
    ...reconciled,
    questions: [
      updateQuestion(reconciled.questions[0]),
      updateQuestion(reconciled.questions[1]),
    ],
  };
}

export function pauseMockSession(
  session: MockSession,
  nowMs: number,
): MockPauseResult {
  const reconciled = reconcileMockSession(session, nowMs);
  if (reconciled.status === "submitted" || reconciled.status === "expired") {
    return {
      ok: false,
      session: reconciled,
      message: "Completed mocks cannot be paused.",
    };
  }
  if (!reconciled.pauseAllowed) {
    return {
      ok: false,
      session: reconciled,
      message: "Pause is disabled for this mock.",
    };
  }
  if (reconciled.status === "paused") {
    return { ok: true, session: reconciled };
  }
  return {
    ok: true,
    session: {
      ...reconciled,
      status: "paused",
      pausedAtMs: nowMs,
      lastTickAtMs: nowMs,
    },
  };
}

export function resumeMockSession(
  session: MockSession,
  nowMs: number,
): MockSession {
  if (session.status !== "paused" || session.pausedAtMs === null) {
    return reconcileMockSession(session, nowMs);
  }
  const pauseDelta = Math.max(0, nowMs - session.pausedAtMs);
  return {
    ...session,
    status: "active",
    pausedAtMs: null,
    pauses: [...(session.pauses ?? []), { start: session.pausedAtMs, end: nowMs }],
    totalPausedMs: session.totalPausedMs + pauseDelta,
    deadlineAtMs: session.deadlineAtMs + pauseDelta,
    lastTickAtMs: nowMs,
  };
}

export function submitMockSession(
  session: MockSession,
  nowMs: number,
): MockSession {
  if (session.status === "submitted" || session.status === "expired") {
    return session;
  }
  if (session.status === "active" && nowMs >= session.deadlineAtMs) {
    return finalizeSession(session, "expired", session.deadlineAtMs);
  }
  return finalizeSession(session, "submitted", nowMs);
}

export function formatMockDurationMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  if (hours > 0) {
    return `${String(hours)}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function finiteNonNeg(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
}

function sanitizeQuestion(raw: unknown): MockQuestionState | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.itemId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.prompt !== "string"
  ) {
    return null;
  }
  return {
    itemId: raw.itemId,
    label: raw.label.slice(0, 120),
    prompt: raw.prompt.slice(0, 2000),
    activeMs: finiteNonNeg(raw.activeMs, 0),
    attempted: Boolean(raw.attempted),
    workText: typeof raw.workText === "string" ? raw.workText.slice(0, 50_000) : "",
    firstWorkedAtMs:
      typeof raw.firstWorkedAtMs === "number" && Number.isFinite(raw.firstWorkedAtMs)
        ? raw.firstWorkedAtMs
        : null,
    lastWorkedAtMs:
      typeof raw.lastWorkedAtMs === "number" && Number.isFinite(raw.lastWorkedAtMs)
        ? raw.lastWorkedAtMs
        : null,
    markedDone: Boolean(raw.markedDone),
  };
}

function sanitizeEvidence(raw: unknown): MockSubmissionQuestionEvidence | null {
  if (!isObj(raw)) return null;
  if (typeof raw.itemId !== "string" || typeof raw.label !== "string") return null;
  return {
    itemId: raw.itemId,
    label: raw.label.slice(0, 120),
    activeMs: finiteNonNeg(raw.activeMs, 0),
    attempted: Boolean(raw.attempted),
    workText: typeof raw.workText === "string" ? raw.workText.slice(0, 50_000) : "",
    markedDone: Boolean(raw.markedDone),
    firstWorkedAtMs:
      typeof raw.firstWorkedAtMs === "number" && Number.isFinite(raw.firstWorkedAtMs)
        ? raw.firstWorkedAtMs
        : null,
    lastWorkedAtMs:
      typeof raw.lastWorkedAtMs === "number" && Number.isFinite(raw.lastWorkedAtMs)
        ? raw.lastWorkedAtMs
        : null,
  };
}

function sanitizeSubmission(raw: unknown): MockSubmission | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.submissionId !== "string" ||
    typeof raw.sessionId !== "string" ||
    typeof raw.slotId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    !Array.isArray(raw.questions) ||
    raw.questions.length !== 2
  ) {
    return null;
  }
  const e0 = sanitizeEvidence(raw.questions[0]);
  const e1 = sanitizeEvidence(raw.questions[1]);
  if (!e0 || !e1) return null;
  const outcome: MockSubmissionOutcome =
    raw.outcome === "expired" ? "expired" : "submitted";
  return {
    submissionId: raw.submissionId,
    sessionId: raw.sessionId,
    slotId: raw.slotId,
    pairId: raw.pairId,
    pairOrder: Math.round(raw.pairOrder),
    label: raw.label.slice(0, 60),
    outcome,
    startedAtMs: finiteNonNeg(raw.startedAtMs, 0),
    deadlineAtMs: finiteNonNeg(raw.deadlineAtMs, 0),
    endedAtMs: finiteNonNeg(raw.endedAtMs, 0),
    durationMinutes: clampMockDuration(
      raw.durationMinutes,
      DEFAULT_MOCK_DURATION_MINUTES,
    ),
    pauseAllowed: Boolean(raw.pauseAllowed),
    totalPausedMs: finiteNonNeg(raw.totalPausedMs, 0),
    elapsedActiveMs: finiteNonNeg(raw.elapsedActiveMs, 0),
    totalQuestionActiveMs: finiteNonNeg(raw.totalQuestionActiveMs, 0),
    questions: [e0, e1],
  };
}

export function sanitizeMockSession(raw: unknown): MockSession | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.slotId !== "string" ||
    typeof raw.cycleId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    typeof raw.activeQuestionId !== "string" ||
    !Array.isArray(raw.questions) ||
    raw.questions.length !== 2
  ) {
    return null;
  }
  const q0 = sanitizeQuestion(raw.questions[0]);
  const q1 = sanitizeQuestion(raw.questions[1]);
  if (!q0 || !q1) return null;

  const validStatuses: readonly MockSessionStatus[] = [
    "active",
    "paused",
    "submitted",
    "expired",
  ];
  const status: MockSessionStatus = validStatuses.includes(
    raw.status as MockSessionStatus,
  )
    ? (raw.status as MockSessionStatus)
    : "active";

  const startedAtMs = finiteNonNeg(raw.startedAtMs, 0);
  const durationMinutes = clampMockDuration(
    raw.durationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );
  const deadlineAtMs = finiteNonNeg(
    raw.deadlineAtMs,
    startedAtMs + durationMinutes * 60_000,
  );
  const submission = raw.submission ? sanitizeSubmission(raw.submission) : null;

  return {
    ...(raw.privateSitting === true && { privateSitting: true as const }),
    id: raw.id,
    slotId: raw.slotId,
    cycleId: raw.cycleId,
    pairId: raw.pairId,
    pairOrder: Math.round(raw.pairOrder),
    label: raw.label.slice(0, 60),
    durationMinutes,
    pauseAllowed: Boolean(raw.pauseAllowed),
    status,
    startedAtMs,
    deadlineAtMs,
    ...(Array.isArray(raw.pauses) ? {
      pauses: raw.pauses.flatMap(p =>
        p && typeof p.start === "number" && typeof p.end === "number" &&
        p.start >= startedAtMs && p.end > p.start && Number.isFinite(p.end)
          ? [{ start: p.start, end: p.end }] : []),
    } : {}),
    pausedAtMs:
      typeof raw.pausedAtMs === "number" && Number.isFinite(raw.pausedAtMs)
        ? raw.pausedAtMs
        : null,
    totalPausedMs: finiteNonNeg(raw.totalPausedMs, 0),
    endedAtMs:
      typeof raw.endedAtMs === "number" && Number.isFinite(raw.endedAtMs)
        ? raw.endedAtMs
        : null,
    activeQuestionId:
      raw.activeQuestionId === q1.itemId ? q1.itemId : q0.itemId,
    lastTickAtMs: finiteNonNeg(raw.lastTickAtMs, startedAtMs),
    questions: [q0, q1],
    submission,
  };
}
