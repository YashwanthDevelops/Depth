import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveQuestionLearningState,
} from "@/lib/learning/spaced-repetition";
import {
  startMockSession,
  submitMockSession,
  updateMockQuestionWork,
  reconcileMockSession,
  type MockSession,
} from "@/lib/mocks/mock-session";
import {
  canAssessMockSession,
  canSaveAssessmentDraft,
  createOrResumeAssessmentDraft,
  deriveMockReviewState,
  recordMockFollowUpReview,
  sanitizeMockAssessmentDraft,
  sanitizeMockHistoryEntry,
  sanitizeMockReviewItem,
  saveMockAssessment,
  updateAssessmentDraftPairNote,
  updateAssessmentDraftQuestion,
} from "@/lib/mocks/mock-assessment";
import { studyDayKey } from "@/lib/learning/study-day";
import type { MockSlot } from "@/lib/planner/types";

function makeSlot(pairOrder = 1): MockSlot {
  const padded = String(pairOrder).padStart(2, "0");
  return {
    id: `mock-slot-${padded}`,
    cycleId: "cycle-test",
    pairId: `mock-pair-${padded}`,
    pairOrder,
    label: `Mock ${padded}`,
    phase: pairOrder <= 10 ? 2 : 3,
    scheduledDate: "2026-02-01",
    generatedDate: "2026-02-01",
    originalDate: "2026-02-01",
    durationMinutes: 60,
    pinned: false,
    pinnedDate: null,
    status: "scheduled",
  };
}

function makeSubmittedSession(options: {
  startMs?: number;
  workQ1?: string;
  workQ2?: string;
  q1Minutes?: number;
  q2Minutes?: number;
  expire?: boolean;
}): MockSession {
  const startMs = options.startMs ?? Date.parse("2026-02-01T10:00:00.000Z");
  const startRes = startMockSession({
    slot: makeSlot(1),
    nowMs: startMs,
    pauseAllowed: false,
  });
  if (!startRes.ok) throw new Error(startRes.message);
  let session = startRes.session;

  const q1Ms = (options.q1Minutes ?? 20) * 60_000;
  if (options.workQ1) {
    session = updateMockQuestionWork(
      session,
      session.questions[0].itemId,
      options.workQ1,
      startMs + q1Ms,
    );
  } else {
    session = reconcileMockSession(session, startMs + q1Ms);
  }

  if (options.expire) {
    return reconcileMockSession(session, startMs + 61 * 60_000);
  }

  const q2Ms = (options.q2Minutes ?? 0) * 60_000;
  if (options.workQ2) {
    session = updateMockQuestionWork(
      session,
      session.questions[1].itemId,
      options.workQ2,
      startMs + q1Ms + q2Ms,
    );
  }
  return submitMockSession(session, startMs + q1Ms + q2Ms);
}

describe("mock self-assessment eligibility and draft lifecycle", () => {
  it("offers assessment only after submission or expiry", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const active = startMockSession({ slot: makeSlot(1), nowMs: startMs });
    if (!active.ok) throw new Error("expected active");

    expect(canAssessMockSession(active.session)).toBe(false);

    const submitted = makeSubmittedSession({ startMs, workQ1: "binary search" });
    expect(canAssessMockSession(submitted)).toBe(true);

    const expired = makeSubmittedSession({ startMs, workQ1: "attempt", expire: true });
    expect(canAssessMockSession(expired)).toBe(true);
    expect(expired.status).toBe("expired");
  });

  it("resumes an interrupted assessment draft and ignores edits to untouched questions", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const session = makeSubmittedSession({ startMs, workQ1: "my solution", q1Minutes: 18 });
    const [q1, q2] = session.questions;

    const initial = createOrResumeAssessmentDraft(session, undefined, startMs + 30 * 60_000);
    expect(initial.questions[q1.itemId]?.attempted).toBe(true);
    expect(initial.questions[q2.itemId]?.attempted).toBe(false);
    expect(canSaveAssessmentDraft(session, initial)).toBe(false);

    let updated = updateAssessmentDraftQuestion(
      initial,
      session,
      q1.itemId,
      { outcome: "solved_with_help", note: "needed hint on bound" },
      startMs + 31 * 60_000,
    );
    // Attempting to record an outcome on an untouched question must be ignored.
    updated = updateAssessmentDraftQuestion(
      updated,
      session,
      q2.itemId,
      { outcome: "confident_and_optimal", note: "should not stick" },
      startMs + 32 * 60_000,
    );
    updated = updateAssessmentDraftPairNote(updated, "Good pacing on Q1.", startMs + 33 * 60_000);

    // Resuming returns the exact in-progress draft.
    const resumed = createOrResumeAssessmentDraft(session, updated, startMs + 60 * 60_000);
    expect(resumed.questions[q1.itemId]?.outcome).toBe("solved_with_help");
    expect(resumed.questions[q1.itemId]?.note).toBe("needed hint on bound");
    expect(resumed.questions[q2.itemId]?.outcome).toBeNull();
    expect(resumed.questions[q2.itemId]?.note).toBe("");
    expect(resumed.pairNote).toBe("Good pacing on Q1.");
    expect(canSaveAssessmentDraft(session, resumed)).toBe(true);
  });
});

describe("saving mock assessments and releasing to Revision", () => {
  it("saves one history entry, releases only attempted questions, preserves timing evidence, and conceals untouched prompts", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const session = makeSubmittedSession({
      startMs,
      workQ1: "binary search on days",
      q1Minutes: 25,
      q2Minutes: 0,
    });
    const [q1, q2] = session.questions;
    const savedAtMs = Date.parse("2026-02-05T14:00:00.000Z"); // 4 days after submission

    let draft = createOrResumeAssessmentDraft(session, undefined, savedAtMs - 60_000);
    draft = updateAssessmentDraftQuestion(
      draft,
      session,
      q1.itemId,
      { outcome: "could_not_solve", note: "missed overflow check" },
      savedAtMs - 30_000,
    );

    const result = saveMockAssessment({
      session,
      draft,
      existingHistory: [],
      existingReviewItems: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      nowMs: savedAtMs,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // One mock history entry with timing evidence preserved independently of save time.
    expect(result.history).toHaveLength(1);
    const entry = result.history[0]!;
    expect(entry.submissionId).toBe(session.submission!.submissionId);
    expect(entry.startedAtMs).toBe(session.submission!.startedAtMs);
    expect(entry.endedAtMs).toBe(session.submission!.endedAtMs);
    expect(entry.savedAtMs).toBe(savedAtMs);
    expect(entry.timingStudyDay).toBe(
      studyDayKey(session.submission!.endedAtMs, DEFAULT_LEARNING_SETTINGS.studyDay),
    );
    expect(entry.elapsedActiveMs).toBe(session.submission!.elapsedActiveMs);
    expect(entry.questions[0].outcome).toBe("could_not_solve");
    expect(entry.questions[0].activeMs).toBe(25 * 60_000);
    expect(entry.questions[1].attempted).toBe(false);
    expect(entry.questions[1].outcome).toBeNull();
    expect(entry.questions[1].releasedToRevision).toBe(false);
    expect(entry.summary).toEqual({
      attemptedCount: 1,
      untouchedCount: 1,
      independentCount: 0,
      assistedOrFailedCount: 1,
      pairOutcome: "partial",
    });

    // Only the attempted question is released to Revision; untouched content stays concealed.
    expect(result.reviewItems).toHaveLength(1);
    const released = result.reviewItems[0]!;
    expect(released.itemId).toBe(q1.itemId);
    expect(released.prompt).toBe(q1.prompt);
    expect(released.releasedAtMs).toBe(session.submission!.endedAtMs);
    expect(result.reviewItems.some((r) => r.itemId === q2.itemId)).toBe(false);

    // Scheduling uses existing rules anchored to submission timing day (2026-02-01 + 1d = 2026-02-02).
    const derived = deriveMockReviewState(released, DEFAULT_LEARNING_SETTINGS, "2026-02-02");
    expect(derived.dueDate).toBe("2026-02-02");
    expect(derived.intervalDays).toBe(1);
    expect(derived.isDue).toBe(true);
    expect(derived.isOverdue).toBe(false);

    // Retrying save / reopening must not duplicate history or review entries.
    const retry = saveMockAssessment({
      session,
      draft,
      existingHistory: result.history,
      existingReviewItems: result.reviewItems,
      settings: DEFAULT_LEARNING_SETTINGS,
      nowMs: savedAtMs + 5 * 60_000,
    });
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.alreadySaved).toBe(true);
    expect(retry.history).toHaveLength(1);
    expect(retry.reviewItems).toHaveLength(1);
  });

  it("releases both questions when both are attempted", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const session = makeSubmittedSession({
      startMs,
      workQ1: "solution one",
      workQ2: "solution two",
      q1Minutes: 20,
      q2Minutes: 25,
    });
    const [q1, q2] = session.questions;
    const saveMs = startMs + 50 * 60_000;

    let draft = createOrResumeAssessmentDraft(session, undefined, saveMs);
    draft = updateAssessmentDraftQuestion(
      draft,
      session,
      q1.itemId,
      { outcome: "independent_with_difficulty" },
      saveMs,
    );
    draft = updateAssessmentDraftQuestion(
      draft,
      session,
      q2.itemId,
      { outcome: "confident_and_optimal" },
      saveMs,
    );

    const saved = saveMockAssessment({
      session,
      draft,
      existingHistory: [],
      existingReviewItems: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      nowMs: saveMs,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.history).toHaveLength(1);
    expect(saved.history[0]!.summary).toEqual({
      attemptedCount: 2,
      untouchedCount: 0,
      independentCount: 2,
      assistedOrFailedCount: 0,
      pairOutcome: "completed",
    });
    expect(saved.reviewItems).toHaveLength(2);
    expect(
      deriveMockReviewState(saved.reviewItems[0]!, DEFAULT_LEARNING_SETTINGS, "2026-02-01").dueDate,
    ).toBe("2026-02-08");
    expect(
      deriveMockReviewState(saved.reviewItems[1]!, DEFAULT_LEARNING_SETTINGS, "2026-02-01").dueDate,
    ).toBe("2026-02-15");
  });

  it("keeps later ordinary reviews separate and never rewrites mock history", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const session = makeSubmittedSession({
      startMs,
      workQ1: "initial attempt",
      q1Minutes: 15,
    });
    const [q1] = session.questions;
    let draft = createOrResumeAssessmentDraft(session, undefined, startMs + 20 * 60_000);
    draft = updateAssessmentDraftQuestion(
      draft,
      session,
      q1.itemId,
      { outcome: "could_not_solve" },
      startMs + 20 * 60_000,
    );
    const saved = saveMockAssessment({
      session,
      draft,
      existingHistory: [],
      existingReviewItems: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      nowMs: startMs + 20 * 60_000,
    });
    if (!saved.ok) throw new Error("expected saved");

    const historyBefore = structuredClone(saved.history);
    const reviewItem = saved.reviewItems[0]!;

    // On due day (2026-02-02), record an independent ordinary review.
    const followUpAt = Date.parse("2026-02-02T11:00:00.000Z");
    const updatedItems = recordMockFollowUpReview({
      reviewItems: saved.reviewItems,
      reviewItemId: reviewItem.id,
      outcome: "independent_with_difficulty",
      note: "solved cleanly on retry",
      nowMs: followUpAt,
      reviewId: "follow-1",
    });

    // Original mock history is completely untouched.
    expect(saved.history).toEqual(historyBefore);
    expect(updatedItems[0]!.initialOutcome).toBe("could_not_solve");
    expect(updatedItems[0]!.reviews).toHaveLength(1);
    expect(updatedItems[0]!.reviews[0]!.source).toBe("ordinary_review");
    expect(updatedItems[0]!.reviews[0]!.outcome).toBe("independent_with_difficulty");

    // Scheduling matches existing deriveQuestionLearningState rules (reset to 7d on 2026-02-02 -> 2026-02-09).
    const derived = deriveMockReviewState(updatedItems[0]!, DEFAULT_LEARNING_SETTINGS, "2026-02-02");
    expect(derived.dueDate).toBe("2026-02-09");
    expect(derived.intervalDays).toBe(7);
    expect(derived.followUpCount).toBe(1);

    // Practice question state is unaffected (empty attempts for any curriculum question).
    const practiceState = deriveQuestionLearningState(
      { id: "lc-1", difficulty: "Easy" },
      [],
      undefined,
      DEFAULT_LEARNING_SETTINGS,
      "2026-02-02",
    );
    expect(practiceState.effectiveAttemptCount).toBe(0);
    expect(practiceState.masteryState).toBe("unseen");
  });

  it("round-trips draft, history entry, and review item sanitizers safely", () => {
    const startMs = Date.parse("2026-02-01T10:00:00.000Z");
    const session = makeSubmittedSession({ startMs, workQ1: "work", q1Minutes: 10 });
    const [q1] = session.questions;
    const draft = updateAssessmentDraftQuestion(
      createOrResumeAssessmentDraft(session, undefined, startMs + 15 * 60_000),
      session,
      q1.itemId,
      { outcome: "solved_with_help", note: "hint" },
      startMs + 15 * 60_000,
    );
    const saved = saveMockAssessment({
      session,
      draft,
      existingHistory: [],
      existingReviewItems: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      nowMs: startMs + 15 * 60_000,
    });
    if (!saved.ok) throw new Error("expected saved");

    expect(sanitizeMockAssessmentDraft(draft)).toEqual(draft);
    expect(sanitizeMockHistoryEntry(saved.history[0])).toEqual(saved.history[0]);
    expect(sanitizeMockReviewItem(saved.reviewItems[0])).toEqual(saved.reviewItems[0]);

    expect(sanitizeMockAssessmentDraft(null)).toBeNull();
    expect(sanitizeMockHistoryEntry({ bad: true })).toBeNull();
    expect(sanitizeMockReviewItem({ bad: true })).toBeNull();
  });
});
