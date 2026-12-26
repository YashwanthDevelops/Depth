"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_LEARNING_SETTINGS,
  sanitizeLearningSettings,
  sanitizeQuestionOverride,
  type LearningSettings,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";
import { getDepthRepository } from "./repository";

export interface LearningStatePersistence {
  settings: LearningSettings;
  overrides: readonly QuestionOverride[];
  hydrated: boolean;
  error: string | null;
  saveSettings: (next: LearningSettings) => void;
  saveOverride: (override: QuestionOverride) => void;
  clearOverride: (questionId: string) => void;
  retry: () => void;
}

export function useLearningStatePersistence(): LearningStatePersistence {
  const [repo] = useState(getDepthRepository);
  const [settings, setSettings] = useState<LearningSettings>(() =>
    structuredClone(DEFAULT_LEARNING_SETTINGS),
  );
  const [overrides, setOverrides] = useState<QuestionOverride[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingSettings = useRef<LearningSettings | null>(null);
  const pendingOverrides = useRef<Map<string, QuestionOverride>>(new Map());
  const pendingDeletes = useRef<Set<string>>(new Set());
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  const hasPendingWrites = () =>
    pendingSettings.current !== null ||
    pendingOverrides.current.size > 0 ||
    pendingDeletes.current.size > 0;

  const flushWrites = useCallback(() => {
    writeQueue.current = writeQueue.current.then(async () => {
      let failed = false;

      if (pendingSettings.current !== null) {
        const snapshot = pendingSettings.current;
        try {
          await repo.saveLearningSettings(snapshot);
          if (pendingSettings.current === snapshot) {
            pendingSettings.current = null;
          }
        } catch {
          failed = true;
        }
      }

      for (const [questionId, override] of Array.from(pendingOverrides.current.entries())) {
        try {
          await repo.saveQuestionOverride(override);
          if (pendingOverrides.current.get(questionId) === override) {
            pendingOverrides.current.delete(questionId);
          }
        } catch {
          failed = true;
        }
      }

      for (const questionId of Array.from(pendingDeletes.current.values())) {
        try {
          await repo.deleteQuestionOverride(questionId);
          pendingDeletes.current.delete(questionId);
        } catch {
          failed = true;
        }
      }

      if (failed) {
        setError("Could not save learning settings or overrides. Retry to persist.");
      } else if (!hasPendingWrites()) {
        setError(null);
      }
    });
  }, [repo]);

  const load = useCallback(async () => {
    try {
      const [savedSettings, savedOverrides] = await Promise.all([
        repo.getLearningSettings(),
        repo.getQuestionOverrides(),
      ]);
      if (savedSettings && pendingSettings.current === null) {
        setSettings(sanitizeLearningSettings(savedSettings));
      }
      if (pendingOverrides.current.size === 0 && pendingDeletes.current.size === 0) {
        setOverrides(savedOverrides);
      }
      setError(null);
    } catch {
      setError("Could not load learning settings or schedule overrides.");
    } finally {
      setHydrated(true);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveSettings = useCallback(
    (next: LearningSettings) => {
      const clean = sanitizeLearningSettings(next);
      setSettings(clean);
      pendingSettings.current = clean;
      flushWrites();
    },
    [flushWrites],
  );

  const saveOverride = useCallback(
    (raw: QuestionOverride) => {
      const clean = sanitizeQuestionOverride(raw);
      if (!clean) {
        setOverrides((prev) => prev.filter((item) => item.questionId !== raw.questionId));
        pendingOverrides.current.delete(raw.questionId);
        pendingDeletes.current.add(raw.questionId);
        flushWrites();
        return;
      }
      setOverrides((prev) => [
        ...prev.filter((item) => item.questionId !== clean.questionId),
        clean,
      ]);
      pendingDeletes.current.delete(clean.questionId);
      pendingOverrides.current.set(clean.questionId, clean);
      flushWrites();
    },
    [flushWrites],
  );

  const clearOverride = useCallback(
    (questionId: string) => {
      setOverrides((prev) => prev.filter((item) => item.questionId !== questionId));
      pendingOverrides.current.delete(questionId);
      pendingDeletes.current.add(questionId);
      flushWrites();
    },
    [flushWrites],
  );

  const retry = useCallback(() => {
    if (hasPendingWrites()) {
      flushWrites();
    } else {
      void load();
    }
  }, [flushWrites, load]);

  return {
    settings,
    overrides,
    hydrated,
    error,
    saveSettings,
    saveOverride,
    clearOverride,
    retry,
  };
}
