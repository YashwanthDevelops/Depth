"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import {
  createAttemptRecord,
  sanitizeAttemptRecords,
  type AttemptOutcome,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import { getDepthRepository } from "@/lib/storage/repository";

export interface AttemptProgressPersistence {
  attempts: readonly AttemptRecord[];
  attemptsHydrated: boolean;
  isAttemptsPersisted: boolean;
  storageStatus: AttemptStorageStatus;
  recordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
  ) => AttemptRecord;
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
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [attemptsHydrated, setAttemptsHydrated] = useState(false);
  const [durable, setDurable] = useState(false);
  const [storageStatus, setStorageStatus] = useState<AttemptStorageStatus>("loading");
  const [pendingAttemptSaves, setPendingAttemptSaves] = useState(0);
  const failedAttempts = useRef<AttemptRecord[]>([]);
  const saveQueue = useRef(Promise.resolve());
  const lastRecordedMsRef = useRef<number>(0);
  const sequenceRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    const repository = getDepthRepository();

    void repository
      .getAttempts()
      .then((restored) => {
        if (cancelled) {
          return;
        }
        if (restored.length > 0) {
          const latestRestored = restored[restored.length - 1];
          const parsedMs = latestRestored ? Date.parse(latestRestored.recordedAt) : 0;
          if (Number.isFinite(parsedMs)) {
            lastRecordedMsRef.current = Math.max(lastRecordedMsRef.current, parsedMs);
          }
          setAttempts((current) => sanitizeAttemptRecords([...restored, ...current]));
        }
        setStorageStatus(
          repository.durable
            ? restored.length > 0 ? "ready" : "empty"
            : "memory-only",
        );
      })
      .catch(() => {
        if (!cancelled) {
          setStorageStatus(repository.durable ? "read-failed" : "memory-only");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDurable(repository.durable);
          setAttemptsHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const recordAttempt = useCallback(
    (
      question: Pick<PracticeQuestion, "id" | "leetcodeId">,
      outcome: AttemptOutcome,
    ): AttemptRecord => {
      // Ensure strictly monotonic timestamps even across same-millisecond consecutive clicks
      const nextTimestampMs = Math.max(Date.now(), lastRecordedMsRef.current + 1);
      lastRecordedMsRef.current = nextTimestampMs;
      sequenceRef.current += 1;

      const record = createAttemptRecord(
        question,
        outcome,
        new Date(nextTimestampMs).toISOString(),
        createAttemptId(sequenceRef.current),
      );

      setAttempts((current) => sanitizeAttemptRecords([...current, record]));
      setPendingAttemptSaves((count) => count + 1);
      const repository = getDepthRepository();
      // Serialize retries so rapid clicks also pick up failures from the preceding write.
      saveQueue.current = saveQueue.current.then(async () => {
        for (const attempt of [...failedAttempts.current.splice(0), record]) {
          try {
            await repository.saveAttempt(attempt);
            setPendingAttemptSaves((count) => count - 1);
            setStorageStatus((status) =>
              status === "empty" || status === "write-failed" ? "ready" : status,
            );
          } catch {
            failedAttempts.current.push(attempt);
            setStorageStatus((status) =>
              status === "read-failed" || status === "memory-only" ? status : "write-failed",
            );
          }
        }
      });

      return record;
    },
    [],
  );

  return {
    attempts,
    attemptsHydrated,
    isAttemptsPersisted:
      durable && storageStatus !== "read-failed" && pendingAttemptSaves === 0,
    storageStatus,
    recordAttempt,
  };
}
