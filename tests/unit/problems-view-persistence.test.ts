import { describe, expect, it } from "vitest";
import {
  createProblemsViewState,
  DEFAULT_PROBLEMS_FILTER_STATE,
  DEFAULT_PROBLEMS_SORT_STATE,
  type ProblemsViewState,
} from "@/lib/curriculum/problems-filter";
import type { TopicDetail } from "@/lib/curriculum/types";
import {
  createProblemsViewPersistenceController,
  type ProblemsViewRepositoryPort,
} from "@/lib/storage/use-problems-view-persistence";

const SAMPLE_TOPICS: TopicDetail[] = [
  {
    id: "arrays-hashing",
    number: 1,
    title: "Arrays & Hashing",
    region: "Foundations",
    questionCount: 1,
    priorReviewCount: 0,
    subtopics: [
      {
        id: "arrays-hashing--prefix-sums",
        topicId: "arrays-hashing",
        title: "Prefix Sums",
        order: 1,
        questions: [],
      },
    ],
  },
];

describe("problems view persistence", () => {
  it("defers pre-hydration filter edits, merges with saved sort, and avoids unmerged writes before load settles", async () => {
    let resolveLoad!: (value: ProblemsViewState | null) => void;
    let resolveSave!: () => void;
    const savedWrites: ProblemsViewState[] = [];
    const repository: ProblemsViewRepositoryPort = {
      getProblemsViewState: () =>
        new Promise<ProblemsViewState | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveProblemsViewState: (state) => {
        savedWrites.push(state);
        return new Promise<void>((resolve) => {
          resolveSave = resolve;
        });
      },
    };

    const controller = createProblemsViewPersistenceController(
      repository,
      SAMPLE_TOPICS,
    );
    const hydrationPromise = controller.hydrate();

    // User changes filters BEFORE hydration resolves
    const preHydrationSnapshot = controller.setFilters((previous) => ({
      ...previous,
      difficulty: "Medium",
    }));
    expect(preHydrationSnapshot).toEqual({
      filters: { ...DEFAULT_PROBLEMS_FILTER_STATE, difficulty: "Medium" },
      sort: DEFAULT_PROBLEMS_SORT_STATE,
      hydrated: false,
    });
    // Must NOT fire an unmerged write with default sort before load settles
    expect(savedWrites).toEqual([]);

    // Hydration read resolves with previously saved topic filter + custom sort
    resolveLoad(
      createProblemsViewState(
        {
          filters: {
            ...DEFAULT_PROBLEMS_FILTER_STATE,
            topicId: "arrays-hashing",
          },
          sort: { field: "difficulty", direction: "desc" },
        },
        "2026-12-25T10:00:00.000Z",
      ),
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      filters: { ...DEFAULT_PROBLEMS_FILTER_STATE, difficulty: "Medium" },
      sort: { field: "difficulty", direction: "desc" },
    });
    expect(controller.getSnapshot().hydrated).toBe(false);

    resolveSave();
    const hydratedSnapshot = await hydrationPromise;
    expect(hydratedSnapshot).toEqual({
      filters: { ...DEFAULT_PROBLEMS_FILTER_STATE, difficulty: "Medium" },
      sort: { field: "difficulty", direction: "desc" },
      hydrated: true,
    });
  });

  it("defers pre-hydration sort edits and preserves previously saved filters on merge", async () => {
    let resolveLoad!: (value: ProblemsViewState | null) => void;
    const savedWrites: ProblemsViewState[] = [];
    const repository: ProblemsViewRepositoryPort = {
      getProblemsViewState: () =>
        new Promise<ProblemsViewState | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveProblemsViewState: async (state) => {
        savedWrites.push(state);
      },
    };

    const controller = createProblemsViewPersistenceController(
      repository,
      SAMPLE_TOPICS,
    );
    const hydrationPromise = controller.hydrate();

    controller.setSort({ field: "title", direction: "desc" });
    expect(savedWrites).toEqual([]);

    resolveLoad(
      createProblemsViewState(
        {
          filters: {
            ...DEFAULT_PROBLEMS_FILTER_STATE,
            topicId: "arrays-hashing",
          },
          sort: DEFAULT_PROBLEMS_SORT_STATE,
        },
        "2026-12-25T10:00:00.000Z",
      ),
    );

    const snapshot = await hydrationPromise;
    expect(snapshot).toEqual({
      filters: {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        topicId: "arrays-hashing",
      },
      sort: { field: "title", direction: "desc" },
      hydrated: true,
    });
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      filters: {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        topicId: "arrays-hashing",
      },
      sort: { field: "title", direction: "desc" },
    });
  });

  it("persists dirty pre-hydration edits safely when getProblemsViewState fails", async () => {
    let rejectLoad!: (error: Error) => void;
    const savedWrites: ProblemsViewState[] = [];
    const repository: ProblemsViewRepositoryPort = {
      getProblemsViewState: () =>
        new Promise<ProblemsViewState | null>((_, reject) => {
          rejectLoad = reject;
        }),
      saveProblemsViewState: async (state) => {
        savedWrites.push(state);
      },
    };

    const controller = createProblemsViewPersistenceController(
      repository,
      SAMPLE_TOPICS,
    );
    const hydrationPromise = controller.hydrate();

    controller.setFilters({
      ...DEFAULT_PROBLEMS_FILTER_STATE,
      attemptStatus: "unattempted",
    });
    // Still no write while load is pending
    expect(savedWrites).toEqual([]);

    rejectLoad(new Error("IndexedDB read failed"));
    const snapshot = await hydrationPromise;
    expect(snapshot).toEqual({
      filters: {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        attemptStatus: "unattempted",
      },
      sort: DEFAULT_PROBLEMS_SORT_STATE,
      hydrated: true,
    });
    expect(savedWrites).toHaveLength(1);
    expect(savedWrites[0]).toMatchObject({
      filters: {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        attemptStatus: "unattempted",
      },
      sort: DEFAULT_PROBLEMS_SORT_STATE,
    });
  });

  it("flushes a second edit made while the pre-hydration flush write is in flight and persists post-hydration edits immediately", async () => {
    let resolveLoad!: (value: ProblemsViewState | null) => void;
    const resolveSaves: Array<() => void> = [];
    const savedWrites: ProblemsViewState[] = [];
    const repository: ProblemsViewRepositoryPort = {
      getProblemsViewState: () =>
        new Promise<ProblemsViewState | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveProblemsViewState: (state) => {
        savedWrites.push(state);
        return new Promise<void>((resolve) => {
          resolveSaves.push(resolve);
        });
      },
    };

    const controller = createProblemsViewPersistenceController(
      repository,
      SAMPLE_TOPICS,
    );
    const hydrationPromise = controller.hydrate();

    controller.setFilters({
      ...DEFAULT_PROBLEMS_FILTER_STATE,
      difficulty: "Hard",
    });
    resolveLoad(null);
    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(1);

    // Second edit arrives while flush #1 is in flight
    controller.setSort({ field: "status", direction: "asc" });
    resolveSaves[0]!();
    await Promise.resolve();
    await Promise.resolve();
    expect(savedWrites).toHaveLength(2);
    expect(savedWrites[1]).toMatchObject({
      filters: { ...DEFAULT_PROBLEMS_FILTER_STATE, difficulty: "Hard" },
      sort: { field: "status", direction: "asc" },
    });

    resolveSaves[1]!();
    const snapshot = await hydrationPromise;
    expect(snapshot.hydrated).toBe(true);

    // Post-hydration edit persists immediately
    controller.setFilters({
      ...DEFAULT_PROBLEMS_FILTER_STATE,
      difficulty: "Easy",
    });
    expect(savedWrites).toHaveLength(3);
    expect(savedWrites[2]).toMatchObject({
      filters: { ...DEFAULT_PROBLEMS_FILTER_STATE, difficulty: "Easy" },
      sort: { field: "status", direction: "asc" },
    });
  });
});
