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
});
