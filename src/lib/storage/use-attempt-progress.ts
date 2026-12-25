"use client";

import { useEffect, useState } from "react";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import {
  createAttemptRecord,
  type AttemptOutcome,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  beginRetryQuestionMutation,
  beginSaveAttempt,
  beginUndoAttempt,
  completeSaveAttempt,
  completeUndoAttempt,
  createAttemptWriteState,
  failSaveAttempt,
  failUndoAttempt,
  hydrateAttemptWriteState,
  type AttemptWriteState,
  type QuestionAttemptFeedback,
} from "@/lib/learning/attempt-write-state";
import { getDepthRepository, type DepthRepository } from "@/lib/storage/repository";

export type AttemptProgressRepositoryPort = Pick<
  DepthRepository,
  "durable" | "getAttempts" | "saveAttempt" | "deleteAttempt"
>;

export interface AttemptProgressSnapshot {
  attempts: readonly AttemptRecord[];
  feedbackByQuestion: ReadonlyMap<string, QuestionAttemptFeedback>;
  attemptsHydrated: boolean;
  isAttemptsPersisted: boolean;
  storageStatus: AttemptStorageStatus;
}

export interface AttemptProgressPersistence extends AttemptProgressSnapshot {
  recordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
    details?: Partial<AttemptRecord>,
  ) => AttemptRecord;
  upsertAttempt: (attempt: AttemptRecord) => AttemptRecord;
  retryAttempt: (questionId: string) => void;
  retryAllFailed: () => void;
  retryLoad: () => void;
  undoAttempt: (questionId: string) => void;
}

export interface AttemptProgressController extends Omit<
  AttemptProgressPersistence,
  keyof AttemptProgressSnapshot
> {
  getSnapshot: () => AttemptProgressSnapshot;
  subscribe: (listener: (snapshot: AttemptProgressSnapshot) => void) => () => void;
  mount: () => void;
  unmount: () => void;
  whenIdle: () => Promise<void>;
}

export type AttemptStorageStatus =
  | "loading"
  | "empty"
  | "ready"
  | "memory-only"
  | "read-failed"
  | "write-failed";

function createAttemptId(sequence: number): string {
  const seqPrefix = String(sequence).padStart(6, "0");
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `attempt-${seqPrefix}-${crypto.randomUUID()}`;
  }
  return `attempt-${seqPrefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createAttemptProgressController(
  repository: AttemptProgressRepositoryPort,
): AttemptProgressController {
  let writeState: AttemptWriteState = createAttemptWriteState();
  let attemptsHydrated = false;
  let durable = false;
  let storageStatus: AttemptStorageStatus = "loading";
  let pendingCount = 0;

  const failedSaves = new Map<string, AttemptRecord>();
  const failedDeletes = new Map<string, AttemptRecord>();
  const listeners = new Set<(snapshot: AttemptProgressSnapshot) => void>();
  let inFlightCount = 0;
  let saveQueue: Promise<void> = Promise.resolve();
  let loadPromise: Promise<void> = Promise.resolve();
  let lastRecordedMs = 0;
  let sequence = 0;
  let mounted = false;
  let loadGeneration = 0;

  const buildSnapshot = (): AttemptProgressSnapshot => ({
    attempts: writeState.attempts,
    feedbackByQuestion: writeState.feedbackByQuestion,
    attemptsHydrated,
    isAttemptsPersisted:
      durable && storageStatus !== "read-failed" && pendingCount === 0,
    storageStatus,
  });

  let snapshot = buildSnapshot();

  const emit = () => {
    snapshot = buildSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  const commitWriteState = (
    updater: (current: AttemptWriteState) => AttemptWriteState,
  ) => {
    writeState = updater(writeState);
    emit();
    return writeState;
  };

  const syncPendingState = (isDurable: boolean) => {
    const failedTotal = failedSaves.size + failedDeletes.size;
    pendingCount = inFlightCount + failedTotal;

    if (failedTotal > 0) {
      if (storageStatus !== "read-failed" && storageStatus !== "memory-only") {
        storageStatus = "write-failed";
      }
    } else if (inFlightCount === 0 && isDurable) {
      if (storageStatus === "empty" || storageStatus === "write-failed") {
        storageStatus = "ready";
      }
    }
    emit();
  };

  const retryLoad = () => {
    const generation = ++loadGeneration;

    loadPromise = repository
      .getAttempts()
      .then((restored) => {
        if (!mounted || generation !== loadGeneration) {
          return;
        }
        if (restored.length > 0) {
          const latestRestored = restored[restored.length - 1];
          const parsedMs = latestRestored
            ? Date.parse(latestRestored.recordedAt)
            : 0;
          if (Number.isFinite(parsedMs)) {
            lastRecordedMs = Math.max(lastRecordedMs, parsedMs);
          }
          writeState = hydrateAttemptWriteState(writeState, restored);
        }
        const hasFailedWrites = failedSaves.size + failedDeletes.size > 0;
        const totalAttempts = Math.max(
          restored.length,
          writeState.attempts.length,
        );
        storageStatus = !repository.durable
          ? "memory-only"
          : hasFailedWrites
            ? "write-failed"
            : totalAttempts > 0
              ? "ready"
              : "empty";
      })
      .catch(() => {
        if (mounted && generation === loadGeneration) {
          storageStatus = repository.durable ? "read-failed" : "memory-only";
        }
      })
      .finally(() => {
        if (mounted && generation === loadGeneration) {
          durable = repository.durable;
          attemptsHydrated = true;
          emit();
        }
      });
  };

  const enqueueSave = (recordsToFlush: AttemptRecord[]) => {
    inFlightCount += 1;
    syncPendingState(repository.durable);

    saveQueue = saveQueue.then(async () => {
      try {
        const batchById = new Map<string, AttemptRecord>();
        for (const [id, failed] of failedSaves) {
          batchById.set(id, failed);
          // Undo can discard a failed save locally only until its retry starts.
          const feedback = writeState.feedbackByQuestion.get(failed.questionId);
          if (feedback?.attempt.id === id && feedback.status === "failed" && feedback.operation === "save") {
            commitWriteState((current) =>
              beginRetryQuestionMutation(current, failed.questionId).nextState,
            );
          }
        }
        failedSaves.clear();

        for (const record of recordsToFlush) {
          batchById.set(record.id, record);
        }

        for (const attempt of batchById.values()) {
          try {
            await repository.saveAttempt(attempt);
            commitWriteState((current) =>
              completeSaveAttempt(current, attempt.id, repository.durable),
            );
          } catch {
            failedSaves.set(attempt.id, attempt);
            commitWriteState((current) => failSaveAttempt(current, attempt));
          }
        }
      } finally {
        inFlightCount = Math.max(0, inFlightCount - 1);
        syncPendingState(repository.durable);
      }
    });
  };

  const enqueueDelete = (attempt: AttemptRecord) => {
    failedSaves.delete(attempt.id);
    failedDeletes.delete(attempt.id);
    inFlightCount += 1;
    syncPendingState(repository.durable);

    saveQueue = saveQueue.then(async () => {
      try {
        await repository.deleteAttempt(attempt.id);
        commitWriteState((current) =>
          completeUndoAttempt(current, attempt.id, repository.durable),
        );
      } catch {
        failedDeletes.set(attempt.id, attempt);
        commitWriteState((current) => failUndoAttempt(current, attempt));
      } finally {
        inFlightCount = Math.max(0, inFlightCount - 1);
        syncPendingState(repository.durable);
      }
    });
  };

  const recordAttempt = (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
    details?: Partial<AttemptRecord>,
  ): AttemptRecord => {
    const nextTimestampMs = Math.max(Date.now(), lastRecordedMs + 1);
    lastRecordedMs = nextTimestampMs;
    sequence += 1;

    const record: AttemptRecord = {
      ...details,
      ...createAttemptRecord(
        question,
        outcome,
        details?.recordedAt ?? new Date(nextTimestampMs).toISOString(),
        details?.id ?? createAttemptId(sequence),
      ),
    };

    commitWriteState((current) => beginSaveAttempt(current, record));
    enqueueSave([record]);

    return record;
  };

  const upsertAttempt = (attempt: AttemptRecord): AttemptRecord => {
    const parsedMs = Date.parse(attempt.recordedAt);
    if (Number.isFinite(parsedMs)) {
      lastRecordedMs = Math.max(lastRecordedMs, parsedMs);
    }
    commitWriteState((current) => beginSaveAttempt(current, attempt));
    enqueueSave([attempt]);
    return attempt;
  };

  const retryAttempt = (questionId: string) => {
    const { nextState, mutation } = beginRetryQuestionMutation(
      writeState,
      questionId,
    );
    if (!mutation) {
      return;
    }
    commitWriteState(() => nextState);

    if (mutation.kind === "save") {
      failedSaves.delete(mutation.attempt.id);
      enqueueSave([mutation.attempt]);
    } else {
      enqueueDelete(mutation.attempt);
    }
  };

  const retryAllFailed = () => {
    const retriedAttemptIds = new Set<string>();
    const failedQuestionIds: string[] = [];
    for (const [questionId, feedback] of writeState.feedbackByQuestion) {
      if (feedback.status === "failed") {
        failedQuestionIds.push(questionId);
        retriedAttemptIds.add(feedback.attempt.id);
      }
    }
    for (const questionId of failedQuestionIds) {
      retryAttempt(questionId);
    }

    // Also flush any orphaned failed saves/deletes superseded by a newer attempt on the same question.
    const remainingSaves = Array.from(failedSaves.values()).filter(
      (attempt) => !retriedAttemptIds.has(attempt.id),
    );
    if (remainingSaves.length > 0) {
      for (const attempt of remainingSaves) {
        failedSaves.delete(attempt.id);
      }
      enqueueSave(remainingSaves);
    }

    const remainingDeletes = Array.from(failedDeletes.values()).filter(
      (attempt) => !retriedAttemptIds.has(attempt.id),
    );
    for (const attempt of remainingDeletes) {
      enqueueDelete(attempt);
    }
  };

  const undoAttempt = (questionId: string) => {
    const { nextState, attemptToDelete, requiresRepositoryDelete } =
      beginUndoAttempt(writeState, questionId);
    if (!attemptToDelete) {
      return;
    }
    commitWriteState(() => nextState);
    failedSaves.delete(attemptToDelete.id);
    if (requiresRepositoryDelete) {
      enqueueDelete(attemptToDelete);
    } else {
      syncPendingState(repository.durable);
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    mount() {
      mounted = true;
      retryLoad();
    },
    unmount() {
      mounted = false;
      loadGeneration += 1;
    },
    whenIdle: async () => {
      await loadPromise;
      await saveQueue;
    },
    recordAttempt,
    upsertAttempt,
    retryAttempt,
    retryAllFailed,
    retryLoad,
    undoAttempt,
  };
}

export function useAttemptProgressPersistence(): AttemptProgressPersistence {
  const [controller] = useState(() =>
    createAttemptProgressController(getDepthRepository()),
  );
  const [snapshot, setSnapshot] = useState<AttemptProgressSnapshot>(() =>
    controller.getSnapshot(),
  );

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.mount();
    return () => {
      unsubscribe();
      controller.unmount();
    };
  }, [controller]);

  return {
    attempts: snapshot.attempts,
    feedbackByQuestion: snapshot.feedbackByQuestion,
    attemptsHydrated: snapshot.attemptsHydrated,
    isAttemptsPersisted: snapshot.isAttemptsPersisted,
    storageStatus: snapshot.storageStatus,
    recordAttempt: controller.recordAttempt,
    upsertAttempt: controller.upsertAttempt,
    retryAttempt: controller.retryAttempt,
    retryAllFailed: controller.retryAllFailed,
    retryLoad: controller.retryLoad,
    undoAttempt: controller.undoAttempt,
  };
}
