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
    (nextOverlay: CurriculumOverlay) => {
      const next: CurriculumOverlay = {
        ...nextOverlay,
        revision: stateRef.current.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      setState(next);
      stateRef.current = next;
      repo
        .saveCurriculumOverlay(next)
        .then(() => setSaveError(null))
        .catch((error: unknown) => {
          setSaveError(error instanceof Error ? error.message : "Could not save curriculum edits.");
        });
    },
    [repo],
  );

  const retrySave = useCallback(() => {
    return repo
      .saveCurriculumOverlay(stateRef.current)
      .then(() => setSaveError(null))
      .catch((error: unknown) => {
        setSaveError(error instanceof Error ? error.message : "Could not save curriculum edits.");
      });
  }, [repo]);

  const restoreDefaults = useCallback(() => {
    commit(createEmptyCurriculumOverlay());
  }, [commit]);

  const updateQuestion = useCallback(
    (questionId: string, patch: Partial<QuestionOverlayItem>) => {
      const current = stateRef.current;
      const existing = current.questions[questionId] ?? { id: questionId };
      commit({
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
    [commit],
  );

  const archiveQuestion = useCallback(
    (questionId: string) => {
      updateQuestion(questionId, { archived: true });
    },
    [updateQuestion],
  );

  const restoreQuestion = useCallback(
    (questionId: string) => {
      updateQuestion(questionId, { archived: false });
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
    saveOverlay: async (next: CurriculumOverlay) => {
      const catalog = Object.values(next.questions);
      if (cloud && catalog.some(q => q.isCustom || q.leetcodeId || q.externalId || q.url)) {
        try {
          const response = await fetch("/api/workspace/mock", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ catalog }),
          });
          if (!response.ok) throw Error();
        } catch {
          setSaveError("Catalog could not be validated. Check your entries and connection.");
          return false;
        }
      }
      commit(next);
      return true;
    },
    restoreDefaults,
    updateQuestion,
    archiveQuestion,
    restoreQuestion,
  };
}
