import { describe, expect, it } from "vitest";
import { createAttemptRecord } from "@/lib/learning/attempts";
import {
  beginRetryQuestionMutation,
  beginSaveAttempt,
  beginUndoAttempt,
  completeSaveAttempt,
  completeUndoAttempt,
  createAttemptWriteState,
  failSaveAttempt,
  failUndoAttempt,
} from "@/lib/learning/attempt-write-state";

describe("attempt write, retry, and undo state transitions", () => {
  const existingAttempt = createAttemptRecord(
    { id: "lc-485", leetcodeId: 485 },
    "could_not_solve",
    "2026-12-25T10:00:00.000Z",
    "attempt-000001-existing",
  );
  const newAttempt = createAttemptRecord(
    { id: "lc-485", leetcodeId: 485 },
    "confident_and_optimal",
    "2026-12-25T10:05:00.000Z",
    "attempt-000002-new",
  );

  it("tracks saving -> saved -> undo while preserving existing saved history", () => {
    let state = createAttemptWriteState([existingAttempt]);

    state = beginSaveAttempt(state, newAttempt);
    expect(state.attempts).toEqual([existingAttempt, newAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saving",
      operation: "save",
      attempt: newAttempt,
    });

    state = completeSaveAttempt(state, newAttempt.id, true);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: newAttempt,
      durable: true,
    });

    const undoStart = beginUndoAttempt(state, "lc-485");
    expect(undoStart.attemptToDelete).toEqual(newAttempt);
    state = undoStart.nextState;
    expect(state.attempts).toEqual([existingAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saving",
      operation: "undo",
      attempt: newAttempt,
    });

    state = completeUndoAttempt(state, newAttempt.id, true);
    expect(state.attempts).toEqual([existingAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "undone",
      attempt: newAttempt,
      durable: true,
    });
  });

  it("reuses the exact attempt identity on retry after a failed write without creating duplicates", () => {
    let state = createAttemptWriteState([existingAttempt]);

    state = beginSaveAttempt(state, newAttempt);
    state = failSaveAttempt(state, newAttempt);
    expect(state.feedbackByQuestion.get("lc-485")).toMatchObject({
      status: "failed",
      operation: "save",
      attempt: newAttempt,
    });

    const retry = beginRetryQuestionMutation(state, "lc-485");
    expect(retry.mutation).toEqual({
      kind: "save",
      attempt: newAttempt,
    });
    state = retry.nextState;
    expect(state.attempts).toEqual([existingAttempt, newAttempt]);
    expect(state.attempts.filter((a) => a.id === newAttempt.id)).toHaveLength(1);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saving",
      operation: "save",
      attempt: newAttempt,
    });

    state = completeSaveAttempt(state, newAttempt.id, true);
    expect(state.attempts).toEqual([existingAttempt, newAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: newAttempt,
      durable: true,
    });
  });

  it("recovers cleanly if an undo write fails and is retried", () => {
    let state = createAttemptWriteState([existingAttempt, newAttempt]);
    state = {
      ...state,
      feedbackByQuestion: new Map([
        ["lc-485", { status: "saved", attempt: newAttempt, durable: true }],
      ]),
    };

    const undoStart = beginUndoAttempt(state, "lc-485");
    state = undoStart.nextState;
    expect(state.attempts).toEqual([existingAttempt]);

    state = failUndoAttempt(state, newAttempt);
    expect(state.attempts).toEqual([existingAttempt, newAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toMatchObject({
      status: "failed",
      operation: "undo",
      attempt: newAttempt,
    });

    const retry = beginRetryQuestionMutation(state, "lc-485");
    expect(retry.mutation).toEqual({
      kind: "undo",
      attempt: newAttempt,
    });
    state = retry.nextState;
    expect(state.attempts).toEqual([existingAttempt]);
    state = completeUndoAttempt(state, newAttempt.id, true);
    expect(state.attempts).toEqual([existingAttempt]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "undone",
      attempt: newAttempt,
      durable: true,
    });
  });

  it("discards a failed save locally on undo without requiring a repository delete", () => {
    let state = createAttemptWriteState([existingAttempt]);
    state = beginSaveAttempt(state, newAttempt);
    state = failSaveAttempt(state, newAttempt);

    const undo = beginUndoAttempt(state, "lc-485");
    expect(undo.requiresRepositoryDelete).toBe(false);
    expect(undo.attemptToDelete).toEqual(newAttempt);
    expect(undo.nextState.attempts).toEqual([existingAttempt]);
    expect(undo.nextState.feedbackByQuestion.get("lc-485")).toEqual({
      status: "undone",
      attempt: newAttempt,
      durable: true,
    });
  });

  it("removes an orphaned failed undo attempt on retry success without disturbing a newer saved attempt's feedback", () => {
    const attemptA1 = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "solved_with_help",
      "2026-12-25T10:05:00.000Z",
      "attempt-000002-a1",
    );
    const attemptA2 = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "confident_and_optimal",
      "2026-12-25T10:10:00.000Z",
      "attempt-000003-a2",
    );

    // A1 saved -> undo A1 fails -> A1 restored into attempts
    let state = createAttemptWriteState([existingAttempt]);
    state = beginSaveAttempt(state, attemptA1);
    state = completeSaveAttempt(state, attemptA1.id, true);
    state = beginUndoAttempt(state, "lc-485").nextState;
    state = failUndoAttempt(state, attemptA1);
    expect(state.attempts).toEqual([existingAttempt, attemptA1]);

    // User records A2 which saves cleanly; feedbackByQuestion now points to A2
    state = beginSaveAttempt(state, attemptA2);
    state = completeSaveAttempt(state, attemptA2.id, true);
    expect(state.attempts).toEqual([existingAttempt, attemptA1, attemptA2]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });

    // Header "Retry save" succeeds in deleting orphaned A1
    state = completeUndoAttempt(state, attemptA1.id, true);
    expect(state.attempts).toEqual([existingAttempt, attemptA2]);
    expect(state.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });
  });

  it("preserves a newer saved attempt's feedback and avoids duplicating attempts when an orphaned undo retry fails again", () => {
    const attemptA1 = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "solved_with_help",
      "2026-12-25T10:05:00.000Z",
      "attempt-000002-a1",
    );
    const attemptA2 = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "confident_and_optimal",
      "2026-12-25T10:10:00.000Z",
      "attempt-000003-a2",
    );

    // A1 saved -> undo A1 fails -> A2 saved cleanly
    let state = createAttemptWriteState([existingAttempt]);
    state = beginSaveAttempt(state, attemptA1);
    state = completeSaveAttempt(state, attemptA1.id, true);
    state = beginUndoAttempt(state, "lc-485").nextState;
    state = failUndoAttempt(state, attemptA1);
    state = beginSaveAttempt(state, attemptA2);
    state = completeSaveAttempt(state, attemptA2.id, true);

    // Retrying orphaned A1 delete fails again while A1 is already in state.attempts
    const afterRefail = failUndoAttempt(state, attemptA1);
    expect(afterRefail.attempts).toEqual([existingAttempt, attemptA1, attemptA2]);
    expect(afterRefail.attempts.filter((record) => record.id === attemptA1.id)).toHaveLength(1);
    expect(afterRefail.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });

    // Even if A1 was optimistically removed before re-failing, failUndoAttempt restores A1 without clobbering A2 feedback
    const withoutA1 = {
      ...state,
      attempts: state.attempts.filter((record) => record.id !== attemptA1.id),
    };
    const afterRestoredRefail = failUndoAttempt(withoutA1, attemptA1);
    expect(afterRestoredRefail.attempts).toEqual([existingAttempt, attemptA1, attemptA2]);
    expect(afterRestoredRefail.feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });
  });
});
