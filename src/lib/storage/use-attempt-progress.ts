"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { getDepthRepository } from "@/lib/storage/repository";

export interface AttemptProgressPersistence {
  attempts: readonly AttemptRecord[];
  feedbackByQuestion: ReadonlyMap<string, QuestionAttemptFeedback>;
  attemptsHydrated: boolean;
  isAttemptsPersisted: boolean;
  storageStatus: AttemptStorageStatus;
  recordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
  ) => AttemptRecord;
  retryAttempt: (questionId: string) => void;
  retryAllFailed: () => void;
  retryLoad: () => void;
  undoAttempt: (questionId: string) => void;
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

export function useAttemptProgressPersistence(): AttemptProgressPersistence {
  const [writeState, setWriteState] = useState<AttemptWriteState>(() =>
    createAttemptWriteState(),
  );
  const writeStateRef = useRef<AttemptWriteState>(writeState);
  const [attemptsHydrated, setAttemptsHydrated] = useState(false);
  const [durable, setDurable] = useState(false);
  const [storageStatus, setStorageStatus] =
    useState<AttemptStorageStatus>("loading");
  const [pendingCount, setPendingCount] = useState(0);

  const failedSavesRef = useRef<Map<string, AttemptRecord>>(new Map());
  const failedDeletesRef = useRef<Map<string, AttemptRecord>>(new Map());
  const inFlightCountRef = useRef(0);
  const saveQueueRef = useRef(Promise.resolve());
  const lastRecordedMsRef = useRef<number>(0);
  const sequenceRef = useRef<number>(0);
  const mountedRef = useRef(false);
  const loadGenerationRef = useRef(0);

  const commitWriteState = useCallback(
    (updater: (current: AttemptWriteState) => AttemptWriteState) => {
      const next = updater(writeStateRef.current);
      writeStateRef.current = next;
      setWriteState(next);
      return next;
    },
    [],
  );

  const syncPendingState = useCallback((isDurable: boolean) => {
    const failedTotal =
      failedSavesRef.current.size + failedDeletesRef.current.size;
    setPendingCount(inFlightCountRef.current + failedTotal);

    if (failedTotal > 0) {
      setStorageStatus((status) =>
        status === "read-failed" || status === "memory-only"
          ? status
          : "write-failed",
      );
    } else if (inFlightCountRef.current === 0 && isDurable) {
      setStorageStatus((status) =>
        status === "empty" || status === "write-failed" ? "ready" : status,
      );
    }
  }, []);

  const retryLoad = useCallback(() => {
    const generation = ++loadGenerationRef.current;
    const repository = getDepthRepository();

    void repository
      .getAttempts()
      .then((restored) => {
        if (!mountedRef.current || generation !== loadGenerationRef.current) {
          return;
        }
        if (restored.length > 0) {
          const latestRestored = restored[restored.length - 1];
          const parsedMs = latestRestored
            ? Date.parse(latestRestored.recordedAt)
            : 0;
          if (Number.isFinite(parsedMs)) {
            lastRecordedMsRef.current = Math.max(
              lastRecordedMsRef.current,
              parsedMs,
            );
          }
          commitWriteState((current) =>
            hydrateAttemptWriteState(current, restored),
          );
        }
        const hasFailedWrites =
          failedSavesRef.current.size + failedDeletesRef.current.size > 0;
        const totalAttempts = Math.max(
          restored.length,
          writeStateRef.current.attempts.length,
        );
        setStorageStatus(
          !repository.durable
            ? "memory-only"
            : hasFailedWrites
              ? "write-failed"
              : totalAttempts > 0
                ? "ready"
                : "empty",
        );
      })
      .catch(() => {
        if (mountedRef.current && generation === loadGenerationRef.current) {
          setStorageStatus(repository.durable ? "read-failed" : "memory-only");
        }
      })
      .finally(() => {
        if (mountedRef.current && generation === loadGenerationRef.current) {
          setDurable(repository.durable);
          setAttemptsHydrated(true);
        }
      });
  }, [commitWriteState]);

  useEffect(() => {
    mountedRef.current = true;
    retryLoad();

    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
    };
  }, [retryLoad]);

  const enqueueSave = useCallback(
    (recordsToFlush: AttemptRecord[]) => {
      const repository = getDepthRepository();
      inFlightCountRef.current += 1;
      syncPendingState(repository.durable);

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        try {
          const batchById = new Map<string, AttemptRecord>();
          for (const [id, failed] of failedSavesRef.current) {
            batchById.set(id, failed);
          }
          failedSavesRef.current.clear();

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
              failedSavesRef.current.set(attempt.id, attempt);
              commitWriteState((current) => failSaveAttempt(current, attempt));
            }
          }
        } finally {
          inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
          syncPendingState(repository.durable);
        }
      });
    },
    [commitWriteState, syncPendingState],
  );

  const enqueueDelete = useCallback(
    (attempt: AttemptRecord) => {
      const repository = getDepthRepository();
      failedSavesRef.current.delete(attempt.id);
      failedDeletesRef.current.delete(attempt.id);
      inFlightCountRef.current += 1;
      syncPendingState(repository.durable);

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        try {
          await repository.deleteAttempt(attempt.id);
          commitWriteState((current) =>
            completeUndoAttempt(current, attempt.id, repository.durable),
          );
        } catch {
          failedDeletesRef.current.set(attempt.id, attempt);
          commitWriteState((current) => failUndoAttempt(current, attempt));
        } finally {
          inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
          syncPendingState(repository.durable);
        }
      });
    },
    [commitWriteState, syncPendingState],
  );

  const recordAttempt = useCallback(
    (
      question: Pick<PracticeQuestion, "id" | "leetcodeId">,
      outcome: AttemptOutcome,
    ): AttemptRecord => {
      const nextTimestampMs = Math.max(
        Date.now(),
        lastRecordedMsRef.current + 1,
      );
      lastRecordedMsRef.current = nextTimestampMs;
      sequenceRef.current += 1;

      const record = createAttemptRecord(
        question,
        outcome,
        new Date(nextTimestampMs).toISOString(),
        createAttemptId(sequenceRef.current),
      );

      commitWriteState((current) => beginSaveAttempt(current, record));
      enqueueSave([record]);

      return record;
    },
    [commitWriteState, enqueueSave],
  );

  const retryAttempt = useCallback(
    (questionId: string) => {
      const { nextState, mutation } = beginRetryQuestionMutation(
        writeStateRef.current,
        questionId,
      );
      if (!mutation) {
        return;
      }
      commitWriteState(() => nextState);

      if (mutation.kind === "save") {
        failedSavesRef.current.delete(mutation.attempt.id);
        enqueueSave([mutation.attempt]);
      } else {
        enqueueDelete(mutation.attempt);
      }
    },
    [commitWriteState, enqueueDelete, enqueueSave],
  );

  const retryAllFailed = useCallback(() => {
    const retriedAttemptIds = new Set<string>();
    const failedQuestionIds: string[] = [];
    for (const [questionId, feedback] of writeStateRef.current.feedbackByQuestion) {
      if (feedback.status === "failed") {
        failedQuestionIds.push(questionId);
        retriedAttemptIds.add(feedback.attempt.id);
      }
    }
    for (const questionId of failedQuestionIds) {
      retryAttempt(questionId);
    }

    // Also flush any orphaned failed saves/deletes superseded by a newer attempt on the same question.
    const remainingSaves = Array.from(failedSavesRef.current.values()).filter(
      (attempt) => !retriedAttemptIds.has(attempt.id),
    );
    if (remainingSaves.length > 0) {
      for (const attempt of remainingSaves) {
        failedSavesRef.current.delete(attempt.id);
      }
      enqueueSave(remainingSaves);
    }

    const remainingDeletes = Array.from(failedDeletesRef.current.values()).filter(
      (attempt) => !retriedAttemptIds.has(attempt.id),
    );
    for (const attempt of remainingDeletes) {
      enqueueDelete(attempt);
    }
  }, [enqueueDelete, enqueueSave, retryAttempt]);

  const undoAttempt = useCallback(
    (questionId: string) => {
      const { nextState, attemptToDelete, requiresRepositoryDelete } =
        beginUndoAttempt(writeStateRef.current, questionId);
      if (!attemptToDelete) {
        return;
      }
      commitWriteState(() => nextState);
      failedSavesRef.current.delete(attemptToDelete.id);
      if (requiresRepositoryDelete) {
        enqueueDelete(attemptToDelete);
      } else {
        syncPendingState(getDepthRepository().durable);
      }
    },
    [commitWriteState, enqueueDelete, syncPendingState],
  );

  return {
    attempts: writeState.attempts,
    feedbackByQuestion: writeState.feedbackByQuestion,
    attemptsHydrated,
    isAttemptsPersisted:
      durable && storageStatus !== "read-failed" && pendingCount === 0,
    storageStatus,
    recordAttempt,
    retryAttempt,
    retryAllFailed,
    retryLoad,
    undoAttempt,
  };
}
