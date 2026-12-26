"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createEmptyCollectionsState,
  type CollectionsState,
  type ProblemCollection,
  type SmartCollectionRule,
} from "@/lib/collections/collections";
import { moveItemInArray } from "@/lib/curriculum/overlay-engine";
import { getDepthRepository, type DepthRepository } from "./repository";

export function useCollections(repository?: DepthRepository) {
  const repoRef = useRef<DepthRepository | null>(null);
  if (!repoRef.current) {
    repoRef.current = repository ?? getDepthRepository();
  }
  const repo = repoRef.current;

  const [state, setState] = useState<CollectionsState>(() => createEmptyCollectionsState());
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const loadCollections = useCallback(() => {
    return repo
      .getCollectionsState()
      .then((saved) => {
        setState(saved ?? createEmptyCollectionsState());
        setLoadError(null);
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : "Could not load collections.");
      })
      .finally(() => {
        setHydrated(true);
      });
  }, [repo]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  const commit = useCallback(
    (updater: (prev: CollectionsState) => CollectionsState) => {
      const nextRaw = updater(stateRef.current);
      const next: CollectionsState = {
        ...nextRaw,
        revision: stateRef.current.revision + 1,
      };
      setState(next);
      stateRef.current = next;
      repo
        .saveCollectionsState(next)
        .then(() => setSaveError(null))
        .catch((error: unknown) => {
          setSaveError(error instanceof Error ? error.message : "Could not save collections.");
        });
    },
    [repo],
  );

  const createCollection = useCallback(
    (input: {
      name: string;
      description: string;
      kind: "manual" | "smart";
      questionIds?: string[];
      smartRule?: SmartCollectionRule;
    }) => {
      const nowIso = new Date().toISOString();
      const created: ProblemCollection = {
        id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim(),
        description: input.description.trim(),
        kind: input.kind,
        questionIds: input.kind === "manual" ? [...(input.questionIds ?? [])] : [],
        ...(input.kind === "smart"
          ? { smartRule: input.smartRule ?? { conditions: [], match: "all" } }
          : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commit((prev) => ({
        ...prev,
        collections: [created, ...prev.collections],
      }));
      return created;
    },
    [commit],
  );

  const updateCollection = useCallback(
    (id: string, patch: Partial<Omit<ProblemCollection, "id" | "createdAt">>) => {
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c,
        ),
      }));
    },
    [commit],
  );

  const deleteCollection = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        collections: prev.collections.filter((c) => c.id !== id),
      }));
    },
    [commit],
  );

  const addQuestionToCollection = useCallback(
    (collectionId: string, questionId: string) => {
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === collectionId && !c.questionIds.includes(questionId)
            ? { ...c, questionIds: [...c.questionIds, questionId], updatedAt: nowIso }
            : c,
        ),
      }));
    },
    [commit],
  );

  const removeQuestionFromCollection = useCallback(
    (collectionId: string, questionId: string) => {
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === collectionId
            ? { ...c, questionIds: c.questionIds.filter((q) => q !== questionId), updatedAt: nowIso }
            : c,
        ),
      }));
    },
    [commit],
  );

  const reorderQuestionInCollection = useCallback(
    (collectionId: string, fromIndex: number, toIndex: number) => {
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === collectionId
            ? {
                ...c,
                questionIds: moveItemInArray(c.questionIds, fromIndex, toIndex),
                updatedAt: nowIso,
              }
            : c,
        ),
      }));
    },
    [commit],
  );

  const importCollection = useCallback(
    (collection: ProblemCollection) => {
      commit((prev) => ({
        ...prev,
        collections: [collection, ...prev.collections],
      }));
    },
    [commit],
  );

  return {
    state,
    hydrated,
    durable: repo.durable,
    loadError,
    saveError,
    retryLoad: loadCollections,
    createCollection,
    updateCollection,
    deleteCollection,
    addQuestionToCollection,
    removeQuestionFromCollection,
    reorderQuestionInCollection,
    importCollection,
  };
}
