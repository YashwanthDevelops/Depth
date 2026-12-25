"use client";

import { useCallback, useEffect, useState } from "react";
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

  const load = useCallback(async () => {
    try {
      const [savedSettings, savedOverrides] = await Promise.all([
        repo.getLearningSettings(),
        repo.getQuestionOverrides(),
      ]);
      if (savedSettings) {
        setSettings(sanitizeLearningSettings(savedSettings));
      }
      setOverrides(savedOverrides);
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
      void repo.saveLearningSettings(clean).then(
        () => setError(null),
        () => setError("Could not save learning settings. Retry to persist."),
      );
    },
    [repo],
  );

  const saveOverride = useCallback(
    (raw: QuestionOverride) => {
      const clean = sanitizeQuestionOverride(raw);
      if (!clean) {
        setOverrides((prev) => prev.filter((item) => item.questionId !== raw.questionId));
        void repo.deleteQuestionOverride(raw.questionId).then(
          () => setError(null),
          () => setError("Could not clear manual override. Retry to persist."),
        );
        return;
      }
      setOverrides((prev) => [
        ...prev.filter((item) => item.questionId !== clean.questionId),
        clean,
      ]);
      void repo.saveQuestionOverride(clean).then(
        () => setError(null),
        () => setError("Could not save manual override. Retry to persist."),
      );
    },
    [repo],
  );

  const clearOverride = useCallback(
    (questionId: string) => {
      setOverrides((prev) => prev.filter((item) => item.questionId !== questionId));
      void repo.deleteQuestionOverride(questionId).then(
        () => setError(null),
        () => setError("Could not clear manual override. Retry to persist."),
      );
    },
    [repo],
  );

  const retry = useCallback(() => {
    void load();
  }, [load]);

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
