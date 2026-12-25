"use client";

import { useCallback, useEffect, useState } from "react";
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

export function useAttemptProgressPersistence(): AttemptProgressPersistence {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [attemptsHydrated, setAttemptsHydrated] = useState(false);
  const [pendingAttemptSaves, setPendingAttemptSaves] = useState(0);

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
      const record = createAttemptRecord(question, outcome);

      setAttempts((current) => sanitizeAttemptRecords([...current, record]));
      setPendingAttemptSaves((count) => count + 1);

      const repository = getDepthRepository();
      void repository
        .saveAttempt(record)
        .catch(() => {
          // Non-fatal: retain in-memory attempt if storage write fails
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
    isAttemptsPersisted: pendingAttemptSaves === 0,
    recordAttempt,
  };
}
