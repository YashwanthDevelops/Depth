"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createEmptyCurriculumOverlay,
  type CurriculumOverlay,
  type QuestionOverlayItem,
} from "@/lib/curriculum/overlay-engine";
import { getDepthRepository, type DepthRepository } from "./repository";

export function useCurriculumOverlay(repository?: DepthRepository, cloud = false) {
  const repoRef = useRef<DepthRepository | null>(null);
  if (!repoRef.current) {
    repoRef.current = repository ?? getDepthRepository();
  }
  const repo = repoRef.current;

  const [state, setState] = useState<CurriculumOverlay>(() => createEmptyCurriculumOverlay());
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const loadOverlay = useCallback(() => {
    return repo
      .getCurriculumOverlay()
      .then((saved) => {
        setState(saved ?? createEmptyCurriculumOverlay());
        setLoadError(null);
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : "Could not load curriculum edits.");
      })
      .finally(() => {
        setHydrated(true);
      });
  }, [repo]);

  useEffect(() => {
    void loadOverlay();
  }, [loadOverlay]);

  const commit = useCallback(
    async (nextOverlay: CurriculumOverlay): Promise<boolean> => {
      const next: CurriculumOverlay = {
        ...nextOverlay,
        revision: stateRef.current.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      setState(next);
      stateRef.current = next;
      try {
        await repo.saveCurriculumOverlay(next);
        setSaveError(null);
        return true;
      } catch (error: unknown) {
        setSaveError(error instanceof Error ? error.message : "Could not save curriculum edits.");
        return false;
      }
    },
    [repo],
  );

  const retrySave = useCallback(() => {
    return repo
      .saveCurriculumOverlay(stateRef.current)
      .then(() => {
        setSaveError(null);
        return true;
      })
      .catch((error: unknown) => {
        setSaveError(error instanceof Error ? error.message : "Could not save curriculum edits.");
        return false;
      });
  }, [repo]);

  const saveOverlay = useCallback(
    async (next: CurriculumOverlay): Promise<boolean> => {
      const catalog = Object.values(next.questions);
      if (cloud && catalog.length) {
        try {
          const response = await fetch("/api/workspace/catalog", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ catalog }),
          });
          if (!response.ok) {
            let reason =
              "This edit was rejected because it conflicts with restricted content or failed validation.";
            try {
              const payload = (await response.json()) as { error?: string };
              if (payload?.error) reason = payload.error;
            } catch {
              // keep default message
            }
            setSaveError(reason);
            return false;
          }
        } catch {
          setSaveError("Could not verify catalog edits against the workspace server.");
          return false;
        }
      }
      return commit(next);
    },
    [cloud, commit],
  );

  const restoreDefaults = useCallback(() => {
    return commit(createEmptyCurriculumOverlay());
  }, [commit]);

  const updateQuestion = useCallback(
    (questionId: string, patch: Partial<QuestionOverlayItem>) => {
      const current = stateRef.current;
      const existing = current.questions[questionId] ?? { id: questionId };
      return saveOverlay({
        ...current,
        questions: {
          ...current.questions,
          [questionId]: {
            ...existing,
            ...patch,
            id: questionId,
          },
        },
      });
    },
    [saveOverlay],
  );

  const archiveQuestion = useCallback(
    (questionId: string) => {
      return updateQuestion(questionId, { archived: true });
    },
    [updateQuestion],
  );

  const restoreQuestion = useCallback(
    (questionId: string) => {
      return updateQuestion(questionId, { archived: false });
    },
    [updateQuestion],
  );

  return {
    state,
    hydrated,
    durable: repo.durable,
    loadError,
    saveError,
    retryLoad: loadOverlay,
    retrySave,
    saveOverlay,
    restoreDefaults,
    updateQuestion,
    archiveQuestion,
    restoreQuestion,
  };
}
