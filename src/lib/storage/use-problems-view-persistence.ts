"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createProblemsViewState,
  sanitizeProblemsViewState,
  DEFAULT_PROBLEMS_FILTER_STATE,
  DEFAULT_PROBLEMS_SORT_STATE,
  type ProblemsFilterState,
  type ProblemsSortState,
} from "@/lib/curriculum/problems-filter";
import type { TopicDetail } from "@/lib/curriculum/types";
import { getDepthRepository } from "@/lib/storage/repository";

export interface ProblemsViewPersistence {
  filters: ProblemsFilterState;
  sort: ProblemsSortState;
  hydrated: boolean;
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

export function useProblemsViewPersistence(topics: readonly TopicDetail[]): ProblemsViewPersistence {
  const [filters, setFiltersState] = useState<ProblemsFilterState>(
    DEFAULT_PROBLEMS_FILTER_STATE,
  );
  const [sort, setSortState] = useState<ProblemsSortState>(
    DEFAULT_PROBLEMS_SORT_STATE,
  );
  const [hydrated, setHydrated] = useState(false);

  const filtersRef = useRef(filters);
  const sortRef = useRef(sort);
  const userChangedFiltersRef = useRef(false);
  const userChangedSortRef = useRef(false);

  const persistCurrent = useCallback(() => {
    const repository = getDepthRepository();
    void repository
      .saveProblemsViewState(
        createProblemsViewState({
          filters: filtersRef.current,
          sort: sortRef.current,
        }),
      )
      .catch(() => {
        // Non-fatal: active session retains current filters and sort order.
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const repository = getDepthRepository();

    void repository
      .getProblemsViewState()
      .then((state) => {
        const saved = sanitizeProblemsViewState(state, topics);
        if (cancelled || !saved) {
          return;
        }
        if (!userChangedFiltersRef.current) {
          filtersRef.current = saved.filters;
          setFiltersState(saved.filters);
        }
        if (!userChangedSortRef.current) {
          sortRef.current = saved.sort;
          setSortState(saved.sort);
        }
        if (userChangedFiltersRef.current || userChangedSortRef.current) {
          persistCurrent();
        }
      })
      .catch(() => {
        // Keep defaults if saved filters cannot be read.
      })
      .finally(() => {
        if (!cancelled) {
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [persistCurrent, topics]);

  const setFilters = useCallback(
    (
      next:
        | ProblemsFilterState
        | ((previous: ProblemsFilterState) => ProblemsFilterState),
    ) => {
      userChangedFiltersRef.current = true;
      const resolved =
        typeof next === "function" ? next(filtersRef.current) : next;
      filtersRef.current = resolved;
      setFiltersState(resolved);
      persistCurrent();
    },
    [persistCurrent],
  );

  const setSort = useCallback(
    (
      next:
        | ProblemsSortState
        | ((previous: ProblemsSortState) => ProblemsSortState),
    ) => {
      userChangedSortRef.current = true;
      const resolved =
        typeof next === "function" ? next(sortRef.current) : next;
      sortRef.current = resolved;
      setSortState(resolved);
      persistCurrent();
    },
    [persistCurrent],
  );

  return {
    filters,
    sort,
    hydrated,
    setFilters,
    setSort,
  };
}
