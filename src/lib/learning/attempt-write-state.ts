import {
  sanitizeAttemptRecords,
  type AttemptRecord,
} from "@/lib/learning/attempts";

export type QuestionAttemptFeedback =
  | {
      status: "saving";
      operation: "save" | "undo";
      attempt: AttemptRecord;
    }
  | {
      status: "saved";
      attempt: AttemptRecord;
      durable: boolean;
    }
  | {
      status: "undone";
      attempt: AttemptRecord;
      durable: boolean;
    }
  | {
      status: "failed";
      operation: "save" | "undo";
      attempt: AttemptRecord;
      message: string;
    };

export type RetryableAttemptMutation =
  | { kind: "save"; attempt: AttemptRecord }
  | { kind: "undo"; attempt: AttemptRecord };

export interface AttemptWriteState {
  attempts: AttemptRecord[];
  feedbackByQuestion: ReadonlyMap<string, QuestionAttemptFeedback>;
}

export const DEFAULT_SAVE_FAILURE_MESSAGE =
  "Could not save attempt. Retry to save without duplicating.";
export const DEFAULT_UNDO_FAILURE_MESSAGE =
  "Could not undo attempt. Retry to restore previous history.";

export function createAttemptWriteState(
  initialAttempts: readonly AttemptRecord[] = [],
): AttemptWriteState {
  return {
    attempts: sanitizeAttemptRecords(initialAttempts),
    feedbackByQuestion: new Map(),
  };
}

export function hydrateAttemptWriteState(
  state: AttemptWriteState,
  restored: readonly AttemptRecord[],
): AttemptWriteState {
  if (restored.length === 0) {
    return state;
  }
  return {
    ...state,
    attempts: sanitizeAttemptRecords([...restored, ...state.attempts]),
  };
}

export function beginSaveAttempt(
  state: AttemptWriteState,
  attempt: AttemptRecord,
): AttemptWriteState {
  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  feedbackByQuestion.set(attempt.questionId, {
    status: "saving",
    operation: "save",
    attempt,
  });

  return {
    attempts: sanitizeAttemptRecords([...state.attempts, attempt]),
    feedbackByQuestion,
  };
}

export function canUndoQuestionFeedback(
  feedback: QuestionAttemptFeedback | null | undefined,
): boolean {
  if (!feedback) {
    return false;
  }
  return (
    feedback.status === "saved" ||
    (feedback.status === "failed" && feedback.operation === "save")
  );
}

function completeOperation(
  state: AttemptWriteState,
  attemptId: string,
  operation: "save" | "undo",
  nextStatus: "saved" | "undone",
  durable: boolean,
): AttemptWriteState {
  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  let changed = false;

  for (const [questionId, feedback] of feedbackByQuestion) {
    if (
      feedback.attempt.id === attemptId &&
      ((feedback.status === "saving" && feedback.operation === operation) ||
        (feedback.status === "failed" && feedback.operation === operation))
    ) {
      feedbackByQuestion.set(questionId, {
        status: nextStatus,
        attempt: feedback.attempt,
        durable,
      });
      changed = true;
    }
  }

  return changed ? { ...state, feedbackByQuestion } : state;
}

export function completeSaveAttempt(
  state: AttemptWriteState,
  attemptId: string,
  durable: boolean,
): AttemptWriteState {
  return completeOperation(state, attemptId, "save", "saved", durable);
}

export function failSaveAttempt(
  state: AttemptWriteState,
  attempt: AttemptRecord,
  message: string = DEFAULT_SAVE_FAILURE_MESSAGE,
): AttemptWriteState {
  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  const current = feedbackByQuestion.get(attempt.questionId);
  if (current && current.attempt.id !== attempt.id) {
    return state;
  }

  feedbackByQuestion.set(attempt.questionId, {
    status: "failed",
    operation: "save",
    attempt,
    message,
  });

  return {
    ...state,
    feedbackByQuestion,
  };
}

export function beginUndoAttempt(
  state: AttemptWriteState,
  questionId: string,
): {
  nextState: AttemptWriteState;
  attemptToDelete: AttemptRecord | null;
  requiresRepositoryDelete: boolean;
} {
  const current = state.feedbackByQuestion.get(questionId);
  if (!current || !canUndoQuestionFeedback(current)) {
    return {
      nextState: state,
      attemptToDelete: null,
      requiresRepositoryDelete: false,
    };
  }

  const targetAttempt = current.attempt;
  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  const wasNeverPersisted =
    current.status === "failed" && current.operation === "save";

  feedbackByQuestion.set(
    questionId,
    wasNeverPersisted
      ? {
          status: "undone",
          attempt: targetAttempt,
          durable: true,
        }
      : {
          status: "saving",
          operation: "undo",
          attempt: targetAttempt,
        },
  );

  return {
    nextState: {
      attempts: state.attempts.filter((record) => record.id !== targetAttempt.id),
      feedbackByQuestion,
    },
    attemptToDelete: targetAttempt,
    requiresRepositoryDelete: !wasNeverPersisted,
  };
}

export function completeUndoAttempt(
  state: AttemptWriteState,
  attemptId: string,
  durable: boolean,
): AttemptWriteState {
  const nextState = completeOperation(state, attemptId, "undo", "undone", durable);
  const attempts = nextState.attempts.filter((record) => record.id !== attemptId);
  if (attempts.length === nextState.attempts.length) {
    return nextState;
  }
  return {
    ...nextState,
    attempts,
  };
}

export function failUndoAttempt(
  state: AttemptWriteState,
  attempt: AttemptRecord,
  message: string = DEFAULT_UNDO_FAILURE_MESSAGE,
): AttemptWriteState {
  const attempts = sanitizeAttemptRecords([...state.attempts, attempt]);
  const current = state.feedbackByQuestion.get(attempt.questionId);
  if (current && current.attempt.id !== attempt.id) {
    return {
      ...state,
      attempts,
    };
  }

  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  feedbackByQuestion.set(attempt.questionId, {
    status: "failed",
    operation: "undo",
    attempt,
    message,
  });

  return {
    attempts,
    feedbackByQuestion,
  };
}

export function beginRetryQuestionMutation(
  state: AttemptWriteState,
  questionId: string,
): { nextState: AttemptWriteState; mutation: RetryableAttemptMutation | null } {
  const current = state.feedbackByQuestion.get(questionId);
  if (!current || current.status !== "failed") {
    return { nextState: state, mutation: null };
  }

  const feedbackByQuestion = new Map(state.feedbackByQuestion);
  if (current.operation === "save") {
    feedbackByQuestion.set(questionId, {
      status: "saving",
      operation: "save",
      attempt: current.attempt,
    });

    return {
      nextState: {
        attempts: sanitizeAttemptRecords([...state.attempts, current.attempt]),
        feedbackByQuestion,
      },
      mutation: { kind: "save", attempt: current.attempt },
    };
  }

  feedbackByQuestion.set(questionId, {
    status: "saving",
    operation: "undo",
    attempt: current.attempt,
  });

  return {
    nextState: {
      attempts: state.attempts.filter((record) => record.id !== current.attempt.id),
      feedbackByQuestion,
    },
    mutation: { kind: "undo", attempt: current.attempt },
  };
}
