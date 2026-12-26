import { mockActivity, studyMinutes } from "@/lib/planner/weekly";
import { describe, expect, it } from "vitest";
import { SYNTHETIC_MOCK_CATALOG } from "@/lib/planner/mock-scheduler";
import { DEFAULT_MOCK_DURATION_MINUTES, type MockSlot } from "@/lib/planner/types";
import {
  getLiveMockSessionSnapshot,
  getMockCountdownMs,
  getSyntheticMockPromptPair,
  pauseMockSession,
  reconcileMockSession,
  resumeMockSession,
  sanitizeMockSession,
  setMockQuestionMarkedDone,
  startMockSession,
  submitMockSession,
  switchMockQuestion,
  updateMockQuestionWork,
  type MockSession,
} from "@/lib/mocks/mock-session";

const T0 = Date.parse("2026-03-01T09:00:00.000Z");
const MIN = 60_000;

function makeSlot(overrides?: Partial<MockSlot>): MockSlot {
  const pair = SYNTHETIC_MOCK_CATALOG[0]!;
  return {
    id: "cycle-1-mock-01",
    cycleId: "cycle-1",
    pairId: pair.pairId,
    pairOrder: pair.pairOrder,
    label: pair.label,
    phase: pair.phase,
    scheduledDate: "2026-03-01",
    generatedDate: "2026-03-01",
    originalDate: "2026-03-01",
    durationMinutes: DEFAULT_MOCK_DURATION_MINUTES,
    pinned: false,
    pinnedDate: null,
    status: "scheduled",
    ...overrides,
  };
}

function startOrThrow(
  slot: MockSlot,
  nowMs = T0,
  options?: {
    pauseAllowed?: boolean;
    existingSessions?: MockSession[];
    hasActiveSolveSession?: boolean;
  },
): MockSession {
  const res = startMockSession({
    slot,
    nowMs,
    pauseAllowed: options?.pauseAllowed,
    existingSessions: options?.existingSessions,
    hasActiveSolveSession: options?.hasActiveSolveSession,
  });
  if (!res.ok) {
    throw new Error(`Expected start to succeed, got ${res.reason}`);
  }
  return res.session;
}

describe("mock session engine", () => {
  it("starts a mock session with one shared deadline, pause disabled by default, and untouched questions", () => {
    const slot = makeSlot({ durationMinutes: 60 });
    const session = startOrThrow(slot, T0);

    expect(session.status).toBe("active");
    expect(session.pauseAllowed).toBe(false);
    expect(session.startedAtMs).toBe(T0);
    expect(session.deadlineAtMs).toBe(T0 + 60 * MIN);
    expect(session.activeQuestionId).toBe(session.questions[0].itemId);
    expect(session.questions[0].attempted).toBe(false);
    expect(session.questions[1].attempted).toBe(false);
    expect(session.questions[0].activeMs).toBe(0);
    expect(session.questions[1].activeMs).toBe(0);
    expect(session.submission).toBeNull();
    expect(session.questions[0].prompt.length).toBeGreaterThan(20);
    expect(session.questions[1].prompt.length).toBeGreaterThan(20);

    // Fictional prompts contain no real metadata fields like difficulty/pattern/hints/templates
    const pairPrompts = getSyntheticMockPromptPair(slot.pairOrder);
    expect(pairPrompts[0].itemId).toBe(session.questions[0].itemId);
    expect(pairPrompts[1].itemId).toBe(session.questions[1].itemId);
  });

  it("prevents competing mock sessions, competing solve sessions, and duplicate starts", () => {
    const slot1 = makeSlot({ id: "slot-1", pairOrder: 1, pairId: "mock-pair-01", label: "Mock 01" });
    const slot2 = makeSlot({ id: "slot-2", pairOrder: 2, pairId: "mock-pair-02", label: "Mock 02" });
    const active = startOrThrow(slot1, T0);

    const competingMock = startMockSession({
      slot: slot2,
      nowMs: T0 + 5 * MIN,
      existingSessions: [active],
      hasActiveSolveSession: false,
    });
    expect(competingMock.ok).toBe(false);
    if (!competingMock.ok) expect(competingMock.reason).toBe("competing-mock-session");

    const duplicateStart = startMockSession({
      slot: slot1,
      nowMs: T0 + 5 * MIN,
      existingSessions: [active],
      hasActiveSolveSession: false,
    });
    expect(duplicateStart.ok).toBe(false);
    if (!duplicateStart.ok) expect(duplicateStart.reason).toBe("competing-mock-session");

    const competingSolve = startMockSession({
      slot: slot2,
      nowMs: T0,
      existingSessions: [],
      hasActiveSolveSession: true,
    });
    expect(competingSolve.ok).toBe(false);
    if (!competingSolve.ok) expect(competingSolve.reason).toBe("competing-solve-session");

    const submitted = submitMockSession(active, T0 + 10 * MIN);
    const restartAfterSubmit = startMockSession({
      slot: slot1,
      nowMs: T0 + 20 * MIN,
      existingSessions: [submitted],
      hasActiveSolveSession: false,
    });
    expect(restartAfterSubmit.ok).toBe(false);
    if (!restartAfterSubmit.ok) expect(restartAfterSubmit.reason).toBe("already-completed");
  });

  it("switches between questions, records active time separately, and never treats display alone as an attempt", () => {
    let session = startOrThrow(makeSlot({ durationMinutes: 60 }), T0);
    const [q1, q2] = [session.questions[0].itemId, session.questions[1].itemId];

    // Spend 12 minutes viewing Q1 without writing work -> still untouched
    session = switchMockQuestion(session, q2, T0 + 12 * MIN);
    expect(session.activeQuestionId).toBe(q2);
    expect(session.questions[0].activeMs).toBe(12 * MIN);
    expect(session.questions[0].attempted).toBe(false);
    expect(session.questions[1].activeMs).toBe(0);
    expect(session.questions[1].attempted).toBe(false);
    expect(getMockCountdownMs(session, T0 + 12 * MIN)).toBe(48 * MIN);

    // Spend 18 minutes on Q2 and record work -> Q2 is attempted, Q1 stays untouched
    session = updateMockQuestionWork(session, q2, "Use a prefix sum map.", T0 + 20 * MIN);
    session = switchMockQuestion(session, q1, T0 + 30 * MIN);
    expect(session.questions[0].activeMs).toBe(12 * MIN);
    expect(session.questions[0].attempted).toBe(false);
    expect(session.questions[1].activeMs).toBe(18 * MIN);
    expect(session.questions[1].attempted).toBe(true);
    expect(session.questions[1].firstWorkedAtMs).toBe(T0 + 20 * MIN);
    expect(session.questions[1].lastWorkedAtMs).toBe(T0 + 20 * MIN);

    // Clearing work text does NOT erase the recorded attempt
    session = updateMockQuestionWork(session, q2, "   ", T0 + 31 * MIN);
    expect(session.questions[1].attempted).toBe(true);

    // Spend 5 more minutes on Q1 and submit early at 35m
    session = submitMockSession(session, T0 + 35 * MIN);
    expect(session.status).toBe("submitted");
    expect(session.submission).not.toBeNull();
    expect(session.submission!.outcome).toBe("submitted");
    expect(session.submission!.questions[0].activeMs).toBe(17 * MIN);
    expect(session.submission!.questions[1].activeMs).toBe(18 * MIN);
    expect(session.submission!.totalQuestionActiveMs).toBe(35 * MIN);
    expect(session.submission!.elapsedActiveMs).toBe(35 * MIN);
    expect(session.submission!.questions[0].attempted).toBe(false);
    expect(session.submission!.questions[1].attempted).toBe(true);
  });

  it("disables pause by default and honors an enabled pause policy by shifting the shared deadline", () => {
    // Default pause disabled
    const noPause = startOrThrow(makeSlot({ durationMinutes: 60 }), T0);
    const attemptPause = pauseMockSession(noPause, T0 + 10 * MIN);
    expect(attemptPause.ok).toBe(false);
    expect(attemptPause.session.status).toBe("active");
    expect(attemptPause.session.deadlineAtMs).toBe(T0 + 60 * MIN);

    // Enabled pause policy
    let withPause = startOrThrow(makeSlot({ durationMinutes: 60 }), T0, { pauseAllowed: true });
    const pausedRes = pauseMockSession(withPause, T0 + 15 * MIN);
    expect(pausedRes.ok).toBe(true);
    withPause = pausedRes.session;
    expect(withPause.status).toBe("paused");
    expect(withPause.questions[0].activeMs).toBe(15 * MIN);
    // Countdown freezes while paused
    expect(getMockCountdownMs(withPause, T0 + 25 * MIN)).toBe(45 * MIN);

    // Resume after 10 minutes paused -> deadline extends by 10 minutes
    withPause = resumeMockSession(withPause, T0 + 25 * MIN);
    expect(withPause.status).toBe("active");
    expect(withPause.totalPausedMs).toBe(10 * MIN);
    expect(withPause.deadlineAtMs).toBe(T0 + 70 * MIN);
    expect(getMockCountdownMs(withPause, T0 + 25 * MIN)).toBe(45 * MIN);

    // Submit at T0 + 40m (25m active, 10m paused, 15m Q1 + 10m Q2)
    withPause = switchMockQuestion(withPause, withPause.questions[1].itemId, T0 + 30 * MIN);
    withPause = submitMockSession(withPause, T0 + 40 * MIN);
    expect(withPause.submission!.elapsedActiveMs).toBe(30 * MIN);
    expect(withPause.submission!.totalQuestionActiveMs).toBe(30 * MIN);
    expect(withPause.submission!.totalPausedMs).toBe(10 * MIN);
    expect(withPause.submission!.questions[0].activeMs).toBe(20 * MIN);
    expect(withPause.submission!.questions[1].activeMs).toBe(10 * MIN);
  });

  it("persists deadline across reload, expires automatically when reopened past deadline, and produces one immutable result", () => {
    let session = startOrThrow(makeSlot({ durationMinutes: 60 }), T0);
    const [q1, q2] = [session.questions[0].itemId, session.questions[1].itemId];

    session = updateMockQuestionWork(session, q1, "Initial approach", T0 + 5 * MIN);
    session = setMockQuestionMarkedDone(session, q1, true, T0 + 18 * MIN);
    session = switchMockQuestion(session, q2, T0 + 20 * MIN);

    // Simulate reload at T0 + 55m (just before expiry)
    const persistedJson = JSON.stringify(session);
    const reloaded = sanitizeMockSession(JSON.parse(persistedJson));
    expect(reloaded).not.toBeNull();
    const justBeforeExpiry = reconcileMockSession(reloaded!, T0 + 55 * MIN);
    expect(justBeforeExpiry.status).toBe("active");
    expect(justBeforeExpiry.deadlineAtMs).toBe(T0 + 60 * MIN);
    expect(getMockCountdownMs(justBeforeExpiry, T0 + 55 * MIN)).toBe(5 * MIN);
    expect(justBeforeExpiry.questions[0].activeMs).toBe(20 * MIN);
    expect(justBeforeExpiry.questions[1].activeMs).toBe(35 * MIN);

    // Live snapshot helper matches without mutating
    const snap = getLiveMockSessionSnapshot(justBeforeExpiry, T0 + 58 * MIN);
    expect(snap.remainingMs).toBe(2 * MIN);
    expect(snap.questionActiveMs[q2]).toBe(38 * MIN);

    // Reopen 4 hours AFTER expiry -> time clamped to deadlineAtMs (60m total)
    const reopenedAfterExpiry = reconcileMockSession(
      justBeforeExpiry,
      T0 + 240 * MIN,
    );
    expect(reopenedAfterExpiry.status).toBe("expired");
    expect(reopenedAfterExpiry.endedAtMs).toBe(T0 + 60 * MIN);
    expect(reopenedAfterExpiry.submission).not.toBeNull();
    const firstSubmission = reopenedAfterExpiry.submission!;
    expect(firstSubmission.outcome).toBe("expired");
    expect(firstSubmission.elapsedActiveMs).toBe(60 * MIN);
    expect(firstSubmission.totalQuestionActiveMs).toBe(60 * MIN);
    expect(firstSubmission.questions[0].activeMs).toBe(20 * MIN);
    expect(firstSubmission.questions[0].attempted).toBe(true);
    expect(firstSubmission.questions[0].markedDone).toBe(true);
    expect(firstSubmission.questions[1].activeMs).toBe(40 * MIN);
    expect(firstSubmission.questions[1].attempted).toBe(false);
    expect(firstSubmission.questions[1].markedDone).toBe(false);

    // Repeated submit, switch, work update, or resume after expiry produce the EXACT same single result
    const resubmitted = submitMockSession(reopenedAfterExpiry, T0 + 300 * MIN);
    expect(resubmitted.submission).toEqual(firstSubmission);
    expect(reconcileMockSession(reopenedAfterExpiry, T0 + 500 * MIN).submission).toEqual(
      firstSubmission,
    );
    expect(resumeMockSession(reopenedAfterExpiry, T0 + 500 * MIN).status).toBe("expired");
    expect(
      switchMockQuestion(reopenedAfterExpiry, q1, T0 + 500 * MIN).activeQuestionId,
    ).toBe(reopenedAfterExpiry.activeQuestionId);
  });
});

it("preserves active mock minutes on each side of a pause across study dates", () => {
  const session = startOrThrow(makeSlot(), T0, { pauseAllowed: true });
  const paused = pauseMockSession(session, T0 + 15 * MIN).session;
  const resumed = resumeMockSession(paused, T0 + 25 * MIN);
  const finished = submitMockSession(resumed, T0 + 40 * MIN);
  const saved = sanitizeMockSession(JSON.parse(JSON.stringify(finished)))!;
  const minutes = studyMinutes(mockActivity([saved], saved.cycleId), T0 + 40 * MIN,
    { timezone: "UTC", boundaryHour: 9, boundaryMinute: 20 });
  expect(minutes.get("2026-02-28")).toBe(15);
  expect(minutes.get("2026-03-01")).toBe(15);
});

it("resumes a private sitting on its server clock and clears untouched prompts on expiry", () => {
  const result = startMockSession({
    slot: makeSlot(), nowMs: T0 + MIN, pauseAllowed: true,
    sitting: { startedAtMs: T0, durationMinutes: 15, pairOrder: 1,
      prompts: ["https://leetcode.com/problems/fiction-0/", "https://leetcode.com/problems/fiction-1/"] },
  });
  if (!result.ok) throw Error("Start rejected");
  const session = sanitizeMockSession(result.session)!;
  expect(session.deadlineAtMs).toBe(T0 + 15 * MIN);
  expect(session.pauseAllowed).toBe(false);
  expect(session.questions[0].prompt).toContain("fiction-0");
  const expired = reconcileMockSession(session, T0 + 15 * MIN);
  expect(expired.status).toBe("expired");
  expect(expired.questions.map(q => q.prompt)).toEqual(["", ""]);
});
