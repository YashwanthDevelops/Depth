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
  recordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
  ) => AttemptRecord;
}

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
  const [pendingAttemptSaves, setPendingAttemptSaves] = useState(0);
  const [lastSaveFailed, setLastSaveFailed] = useState(false);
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
      })
      .catch(() => {
        // Non-fatal: fall back to empty in-memory progress if storage read fails
      })
      .finally(() => {
        if (!cancelled) {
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
      setLastSaveFailed(false);

      const repository = getDepthRepository();
      void repository
        .saveAttempt(record)
        .catch(() => {
          // Non-fatal in private browsing or storage-restricted contexts, but never report as persisted
          setLastSaveFailed(true);
        })
        .finally(() => {
          setPendingAttemptSaves((count) => Math.max(0, count - 1));
        });

      return record;
    },
    [],
  );

  return {
    attempts,
    attemptsHydrated,
    isAttemptsPersisted: pendingAttemptSaves === 0 && !lastSaveFailed,
    recordAttempt,
  };
}
