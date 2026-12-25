"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createProblemsViewState,
  sanitizeProblemsViewState,
  DEFAULT_PROBLEMS_FILTER_STATE,
  DEFAULT_PROBLEMS_SORT_STATE,
  type ProblemsFilterState,
  type ProblemsSortState,
} from "@/lib/curriculum/problems-filter";
import type { TopicDetail } from "@/lib/curriculum/types";
import { getDepthRepository, type DepthRepository } from "@/lib/storage/repository";

export type ProblemsViewRepositoryPort = Pick<
  DepthRepository,
  "getProblemsViewState" | "saveProblemsViewState"
>;

export interface ProblemsViewPersistenceSnapshot {
  filters: ProblemsFilterState;
  sort: ProblemsSortState;
  hydrated: boolean;
}

export interface ProblemsViewPersistence
  extends ProblemsViewPersistenceSnapshot {
  setFilters: (
    next:
      | ProblemsFilterState
      | ((previous: ProblemsFilterState) => ProblemsFilterState),
  ) => void;
  setSort: (
    next:
      | ProblemsSortState
      | ((previous: ProblemsSortState) => ProblemsSortState),
  ) => void;
}

export interface ProblemsViewPersistenceController {
  getSnapshot(): ProblemsViewPersistenceSnapshot;
  hydrate(): Promise<ProblemsViewPersistenceSnapshot>;
  setFilters(
    next:
      | ProblemsFilterState
      | ((previous: ProblemsFilterState) => ProblemsFilterState),
  ): ProblemsViewPersistenceSnapshot;
  setSort(
    next:
      | ProblemsSortState
      | ((previous: ProblemsSortState) => ProblemsSortState),
  ): ProblemsViewPersistenceSnapshot;
}

export function createProblemsViewPersistenceController(
  repository: ProblemsViewRepositoryPort,
  topics: readonly TopicDetail[],
): ProblemsViewPersistenceController {
  let state: ProblemsViewPersistenceSnapshot = {
    filters: DEFAULT_PROBLEMS_FILTER_STATE,
    sort: DEFAULT_PROBLEMS_SORT_STATE,
    hydrated: false,
  };

  let dirtyFilters = false;
  let dirtySort = false;
  let pendingPersist = false;
  let hydratePromise: Promise<ProblemsViewPersistenceSnapshot> | null = null;

  const getSnapshot = (): ProblemsViewPersistenceSnapshot => ({
    filters: state.filters,
    sort: state.sort,
    hydrated: state.hydrated,
  });

  const persistCurrent = (): Promise<void> =>
    repository
      .saveProblemsViewState(
        createProblemsViewState({
          filters: state.filters,
          sort: state.sort,
        }),
      )
      .catch(() => {
        // Non-fatal: active session retains current filters and sort order.
      });

  const schedulePersist = () => {
    if (state.hydrated) {
      void persistCurrent();
    } else {
      pendingPersist = true;
    }
  };

  return {
    getSnapshot,

    hydrate() {
      if (!hydratePromise) {
        hydratePromise = (async () => {
          try {
            const loaded = await repository.getProblemsViewState();
            const saved = sanitizeProblemsViewState(loaded, topics);
            if (saved) {
              state = {
                ...state,
                filters: dirtyFilters ? state.filters : saved.filters,
                sort: dirtySort ? state.sort : saved.sort,
              };
            }
          } catch {
            // Keep defaults and any dirty user edits if saved filters cannot be read.
          }

          while (pendingPersist) {
            pendingPersist = false;
            await persistCurrent();
          }
          state = { ...state, hydrated: true };
          return getSnapshot();
        })();
      }
      return hydratePromise;
    },

    setFilters(next) {
      dirtyFilters = true;
      const resolved =
        typeof next === "function" ? next(state.filters) : next;
      state = { ...state, filters: resolved };
      schedulePersist();
      return getSnapshot();
    },

    setSort(next) {
      dirtySort = true;
      const resolved = typeof next === "function" ? next(state.sort) : next;
      state = { ...state, sort: resolved };
      schedulePersist();
      return getSnapshot();
    },
  };
}

export function useProblemsViewPersistence(
  topics: readonly TopicDetail[],
): ProblemsViewPersistence {
  const [controller] = useState(() =>
    createProblemsViewPersistenceController(getDepthRepository(), topics),
  );
  const [snapshot, setSnapshot] = useState<ProblemsViewPersistenceSnapshot>(
    () => controller.getSnapshot(),
  );

  useEffect(() => {
    let cancelled = false;
    void controller.hydrate().then((nextSnapshot) => {
      if (!cancelled) {
        setSnapshot(nextSnapshot);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [controller]);

  const setFilters = useCallback(
    (
      next:
        | ProblemsFilterState
        | ((previous: ProblemsFilterState) => ProblemsFilterState),
    ) => {
      setSnapshot(controller.setFilters(next));
    },
    [controller],
  );

  const setSort = useCallback(
    (
      next:
        | ProblemsSortState
        | ((previous: ProblemsSortState) => ProblemsSortState),
    ) => {
      setSnapshot(controller.setSort(next));
    },
    [controller],
  );

  return {
    filters: snapshot.filters,
    sort: snapshot.sort,
    hydrated: snapshot.hydrated,
    setFilters,
    setSort,
  };
}
