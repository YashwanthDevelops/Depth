import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  clearAllProblemsFilters,
  createProblemsViewState,
  DEFAULT_PROBLEMS_FILTER_STATE,
  DEFAULT_PROBLEMS_SORT_STATE,
  deriveActiveFilterChips,
  filterAndSortProblems,
  hasActiveProblemsFilters,
  removeProblemsFilter,
  sanitizeProblemsViewState,
  setTopicFilter,
  toggleProblemsSort,
} from "@/lib/curriculum/problems-filter";
import {
  createAttemptRecord,
  deriveCurriculumProgress,
} from "@/lib/learning/attempts";
import { MemoryDepthRepository } from "@/lib/storage/repository";

const curriculum = loadPracticeCurriculum();
const topicById = new Map(curriculum.topics.map((topic) => [topic.id, topic]));
const subtopicById = new Map(
  curriculum.topics.flatMap((topic) =>
    topic.subtopics.map((subtopic) => [subtopic.id, subtopic] as const),
  ),
);

describe("All Problems filtering, sorting, chips, and persistence sanitization", () => {
  it("returns all 288 questions in practice sequence by default", () => {
    const progress = deriveCurriculumProgress(curriculum, []);
    const result = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      DEFAULT_PROBLEMS_FILTER_STATE,
      DEFAULT_PROBLEMS_SORT_STATE,
    );

    expect(result).toHaveLength(288);
    expect(result[0]!.practiceNumber).toBe(1);
    expect(result[287]!.practiceNumber).toBe(288);
    expect(hasActiveProblemsFilters(DEFAULT_PROBLEMS_FILTER_STATE)).toBe(false);
  });

  it("combines topic, subtopic, difficulty, attempt status, latest outcome, and previous experience while keeping prior experience distinct from current attempts", () => {
    const arraysTopic = curriculum.topics[0]!;
    const runningState = arraysTopic.subtopics[0]!;
    // #1 LC 485 (Easy, priorReview: true), #2 LC 121 (Easy, priorReview: true),
    // #3 LC 169 (Easy, priorReview: true), #4 LC 53 (Medium, priorReview: false)
    const q1 = runningState.questions[0]!;
    const q3 = runningState.questions[2]!;
    const q4 = runningState.questions[3]!;

    const attempts = [
      createAttemptRecord(q1, "solved_with_help", "2026-12-25T10:00:00.000Z", "a1"),
      createAttemptRecord(q3, "confident_and_optimal", "2026-12-25T10:01:00.000Z", "a2"),
      createAttemptRecord(q4, "could_not_solve", "2026-12-25T10:02:00.000Z", "a3"),
    ];
    const progress = deriveCurriculumProgress(curriculum, attempts);

    // Prior review alone is NOT attempted
    const priorUnattempted = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        topicId: arraysTopic.id,
        subtopicId: runningState.id,
        attemptStatus: "unattempted",
        previousExperience: "prior_review",
      },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(priorUnattempted.map((q) => q.leetcodeId)).toEqual([121]);

    // Recording a new result on a prior-review question keeps prior experience AND current attempt state distinct
    const priorAndAttempted = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        topicId: arraysTopic.id,
        subtopicId: runningState.id,
        difficulty: "Easy",
        attemptStatus: "independent",
        latestOutcome: "confident_and_optimal",
        previousExperience: "prior_review",
      },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(priorAndAttempted.map((q) => q.leetcodeId)).toEqual([169]);

    // New (no prior experience) + attempted + could_not_solve
    const newAndCouldNotSolve = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        topicId: arraysTopic.id,
        subtopicId: runningState.id,
        attemptStatus: "attempted",
        latestOutcome: "could_not_solve",
        previousExperience: "new",
      },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(newAndCouldNotSolve.map((q) => q.leetcodeId)).toEqual([q4.leetcodeId]);

    // Impossible combination yields empty array cleanly
    const impossible = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      {
        ...DEFAULT_PROBLEMS_FILTER_STATE,
        attemptStatus: "unattempted",
        latestOutcome: "confident_and_optimal",
      },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(impossible).toEqual([]);
  });

  it("sorts deterministically by sequence, title, topic, difficulty, and status and toggles sort direction", () => {
    const sample = curriculum.topics[0]!.subtopics[0]!.questions.slice(0, 4);
    const attempts = [
      createAttemptRecord(sample[0]!, "confident_and_optimal", "2026-12-25T10:00:00.000Z", "s1"),
      createAttemptRecord(sample[2]!, "could_not_solve", "2026-12-25T10:01:00.000Z", "s2"),
    ];
    const progress = deriveCurriculumProgress(curriculum, attempts);

    const byDifficultyDesc = filterAndSortProblems(
      sample,
      progress.byQuestion,
      DEFAULT_PROBLEMS_FILTER_STATE,
      { field: "difficulty", direction: "desc" },
    );
    expect(byDifficultyDesc.map((q) => q.difficulty)).toEqual([
      "Medium",
      "Easy",
      "Easy",
      "Easy",
    ]);

    const byStatusDesc = filterAndSortProblems(
      sample,
      progress.byQuestion,
      DEFAULT_PROBLEMS_FILTER_STATE,
      { field: "status", direction: "desc" },
    );
    expect(byStatusDesc[0]!.id).toBe(sample[0]!.id); // confident_and_optimal
    expect(byStatusDesc[1]!.id).toBe(sample[2]!.id); // could_not_solve

    const byTitleAsc = filterAndSortProblems(
      sample,
      progress.byQuestion,
      DEFAULT_PROBLEMS_FILTER_STATE,
      { field: "title", direction: "asc" },
    );
    const titles = byTitleAsc.map((q) => q.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));

    expect(toggleProblemsSort({ field: "sequence", direction: "asc" }, "sequence")).toEqual({
      field: "sequence",
      direction: "desc",
    });
    expect(toggleProblemsSort({ field: "sequence", direction: "desc" }, "difficulty")).toEqual({
      field: "difficulty",
      direction: "asc",
    });
  });

  it("derives removable chips, clears mismatched subtopic on topic change, and clears all filters", () => {
    const arraysTopic = curriculum.topics[0]!;
    const stringsTopic = curriculum.topics[1]!;
    const runningState = arraysTopic.subtopics[0]!;

    const filters = {
      topicId: arraysTopic.id,
      subtopicId: runningState.id,
      difficulty: "Hard" as const,
      attemptStatus: "attempted" as const,
      latestOutcome: "solved_with_help" as const,
      previousExperience: "prior_review" as const,
    };

    const chips = deriveActiveFilterChips(filters, topicById, subtopicById);
    expect(chips.map((c) => c.facet)).toEqual([
      "topic",
      "subtopic",
      "difficulty",
      "attemptStatus",
      "latestOutcome",
      "previousExperience",
    ]);

    const afterRemoveDifficulty = removeProblemsFilter(filters, "difficulty");
    expect(afterRemoveDifficulty.difficulty).toBeNull();
    expect(afterRemoveDifficulty.topicId).toBe(arraysTopic.id);

    // Changing topic clears subtopic that belongs to the previous topic
    const stringsSubtopicIds = new Set(stringsTopic.subtopics.map((s) => s.id));
    const afterTopicChange = setTopicFilter(filters, stringsTopic.id, stringsSubtopicIds);
    expect(afterTopicChange.topicId).toBe(stringsTopic.id);
    expect(afterTopicChange.subtopicId).toBeNull();

    expect(clearAllProblemsFilters()).toEqual(DEFAULT_PROBLEMS_FILTER_STATE);
  });

  it("sanitizes valid and malformed persisted ProblemsViewState payloads", () => {
    const valid = createProblemsViewState(
      {
        filters: {
          topicId: "topic-1",
          subtopicId: "topic-1-running-state",
          difficulty: "Medium",
          attemptStatus: "independent",
          latestOutcome: "confident_and_optimal",
          previousExperience: "prior_review",
        },
        sort: { field: "difficulty", direction: "desc" },
      },
      "2026-12-25T12:00:00.000Z",
    );

    expect(sanitizeProblemsViewState(valid)).toEqual(valid);

    // Malformed nested fields fall back safely to defaults
    expect(
      sanitizeProblemsViewState({
        filters: {
          topicId: 123,
          subtopicId: "",
          difficulty: "Extreme",
          attemptStatus: "bogus",
          latestOutcome: "unknown",
          previousExperience: "maybe",
        },
        sort: { field: "random", direction: "sideways" },
      }),
    ).toEqual({
      filters: DEFAULT_PROBLEMS_FILTER_STATE,
      sort: DEFAULT_PROBLEMS_SORT_STATE,
      updatedAt: new Date(0).toISOString(),
    });

    expect(sanitizeProblemsViewState(null)).toBeNull();
  });

  it("persists and restores All Problems filter and sort state through the DepthRepository seam", async () => {
    const repository = new MemoryDepthRepository();
    expect(await repository.getProblemsViewState()).toBeNull();

    const saved = createProblemsViewState(
      {
        filters: {
          topicId: "topic-2",
          subtopicId: "topic-2-exact-matching",
          difficulty: "Hard",
          attemptStatus: "unattempted",
          latestOutcome: null,
          previousExperience: "new",
        },
        sort: { field: "title", direction: "desc" },
      },
      "2026-12-25T12:15:00.000Z",
    );

    await repository.saveProblemsViewState(saved);
    expect(await repository.getProblemsViewState()).toEqual(saved);
  });
});

it("drops obsolete curriculum filters while retaining difficulty", () => {
  const saved = { filters: { topicId: "removed", subtopicId: "gone", difficulty: "Easy" } };
  expect(sanitizeProblemsViewState(saved, loadPracticeCurriculum().topics)?.filters)
    .toMatchObject({ topicId: null, subtopicId: null, difficulty: "Easy" });
});

describe("Problems text search and keyboard navigation", () => {
  it("filters problems by title, LeetCode id, practice number, topic, and subtopic query", () => {
    const progress = deriveCurriculumProgress(curriculum, []);

    const byTitle = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      { ...DEFAULT_PROBLEMS_FILTER_STATE, query: "majority element" },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(byTitle.some((q) => q.leetcodeId === 169)).toBe(true);
    expect(byTitle.length).toBeLessThan(10);

    const byLeetcodeId = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      { ...DEFAULT_PROBLEMS_FILTER_STATE, query: "LC 485" },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(byLeetcodeId.map((q) => q.leetcodeId)).toEqual([485]);

    const byPracticeNumber = filterAndSortProblems(
      curriculum.orderedQuestions,
      progress.byQuestion,
      { ...DEFAULT_PROBLEMS_FILTER_STATE, query: "#1" },
      DEFAULT_PROBLEMS_SORT_STATE,
    );
    expect(byPracticeNumber[0]!.practiceNumber).toBe(1);

    expect(
      hasActiveProblemsFilters({ ...DEFAULT_PROBLEMS_FILTER_STATE, query: "  " }),
    ).toBe(false);
    expect(
      hasActiveProblemsFilters({ ...DEFAULT_PROBLEMS_FILTER_STATE, query: "stock" }),
    ).toBe(true);

    const chips = deriveActiveFilterChips(
      { ...DEFAULT_PROBLEMS_FILTER_STATE, query: "stock" },
      topicById,
      subtopicById,
    );
    expect(chips).toEqual([
      {
        id: "chip-query",
        facet: "query",
        label: "Search",
        valueLabel: "stock",
      },
    ]);

    const clearedQuery = removeProblemsFilter(
      { ...DEFAULT_PROBLEMS_FILTER_STATE, query: "stock" },
      "query",
    );
    expect(clearedQuery.query).toBe("");

    const sanitized = sanitizeProblemsViewState({
      filters: { query: "  sliding window  " },
      sort: DEFAULT_PROBLEMS_SORT_STATE,
    });
    expect(sanitized?.filters.query).toBe("sliding window");
  });
});
