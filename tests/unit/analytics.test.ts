import { createSession } from "@/lib/learning/solve-session";
import { describe, expect, it } from "vitest";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import type { QuestionMetadata } from "@/lib/curriculum/overlay-types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { DEFAULT_LEARNING_SETTINGS } from "@/lib/learning/spaced-repetition";
import { createEmptyPlannerState, type PreparationCycle } from "@/lib/planner/types";
import {
  deriveAnalyticsSnapshot,
  resolveAnalyticsCycles,
} from "@/lib/analytics/analytics";

function makeCurriculum(): PracticeCurriculum {
  return {
    topicCount: 2,
    subtopicCount: 2,
    questionCount: 4,
    priorReviewCount: 0,
    topics: [
      {
        id: "t-arrays",
        number: 1,
        title: "Arrays",
        region: "Foundations",
        questionCount: 2,
        priorReviewCount: 0,
        subtopics: [
          {
            id: "s-arrays-1",
            topicId: "t-arrays",
            title: "Basics",
            order: 1,
            questions: [
              {
                id: "lc-1",
                leetcodeId: 1,
                practiceNumber: 1,
                topicId: "t-arrays",
                topicNumber: 1,
                topicTitle: "Arrays",
                subtopicId: "s-arrays-1",
                subtopicTitle: "Basics",
                title: "Two Sum",
                url: "https://leetcode.com/problems/two-sum/",
                difficulty: "Easy",
                priorReview: false,
              },
              {
                id: "lc-2",
                leetcodeId: 2,
                practiceNumber: 2,
                topicId: "t-arrays",
                topicNumber: 1,
                topicTitle: "Arrays",
                subtopicId: "s-arrays-1",
                subtopicTitle: "Basics",
                title: "Contains Duplicate",
                url: "https://leetcode.com/problems/contains-duplicate/",
                difficulty: "Medium",
                priorReview: false,
              },
            ],
          },
        ],
      },
      {
        id: "t-graphs",
        number: 2,
        title: "Graphs",
        region: "Foundations",
        questionCount: 2,
        priorReviewCount: 0,
        subtopics: [
          {
            id: "s-graphs-1",
            topicId: "t-graphs",
            title: "Traversal",
            order: 1,
            questions: [
              {
                id: "lc-3",
                leetcodeId: 3,
                practiceNumber: 3,
                topicId: "t-graphs",
                topicNumber: 2,
                topicTitle: "Graphs",
                subtopicId: "s-graphs-1",
                subtopicTitle: "Traversal",
                title: "Number of Islands",
                url: "https://leetcode.com/problems/number-of-islands/",
                difficulty: "Medium",
                priorReview: false,
              },
              {
                id: "lc-4",
                leetcodeId: 4,
                practiceNumber: 4,
                topicId: "t-graphs",
                topicNumber: 2,
                topicTitle: "Graphs",
                subtopicId: "s-graphs-1",
                subtopicTitle: "Traversal",
                title: "Word Ladder",
                url: "https://leetcode.com/problems/word-ladder/",
                difficulty: "Hard",
                priorReview: false,
              },
            ],
          },
        ],
      },
    ],
    orderedQuestions: [],
  };
}

function makeArchivedQuestion() {
  return {
    id: "lc-99",
    leetcodeId: 99,
    practiceNumber: 99,
    topicId: "t-arrays",
    topicNumber: 1,
    topicTitle: "Arrays",
    subtopicId: "s-arrays-1",
    subtopicTitle: "Basics",
    title: "Archived Array Item",
    url: "https://leetcode.com/problems/archived/",
    difficulty: "Easy" as const,
    priorReview: false,
  };
}

function makeMetadataMap(): Map<string, QuestionMetadata> {
  const map = new Map<string, QuestionMetadata>();
  // lc-1 has secondary tag pointing to t-graphs (must NOT double count overall)
  map.set("lc-1", {
    id: "lc-1",
    isCustom: false,
    platform: "leetcode",
    externalId: "1",
    originalPracticeNumber: 1,
    primaryTopicId: "t-arrays",
    primarySubtopicId: "s-arrays-1",
    secondaryTopicIds: ["t-graphs"],
    patternIds: [],
    tags: ["hash-map"],
    bookmarked: false,
    extraPracticePriority: "none",
    archived: false,
    excludedFromPlan: false,
  });
  return map;
}

describe("analytics snapshot", () => {
  const nowMs = Date.parse("2026-04-01T12:00:00.000Z");

  function fictionalMocks(): NonNullable<ReturnType<typeof createEmptyPlannerState>["mockHistory"]> {
    return [
      {
        id: "mh-1",
        submissionId: "sub-1",
        sessionId: "ms-1",
        slotId: "slot-1",
        pairId: "pair-1",
        pairOrder: 1,
        label: "Mock 01",
        deadlineOutcome: "submitted",
        startedAtMs: nowMs - 3600_000,
        deadlineAtMs: nowMs,
        endedAtMs: nowMs - 600_000,
        durationMinutes: 60,
        elapsedActiveMs: 3000_000,
        totalQuestionActiveMs: 3000_000,
        totalPausedMs: 0,
        timingStudyDay: "2026-04-01",
        savedAtMs: nowMs,
        pairNote: "",
        questions: [
          {
            itemId: "pair-1-a",
            label: "Fictional A",
            attempted: true,
            markedDone: true,
            activeMs: 1500_000,
            firstWorkedAtMs: nowMs - 3600_000,
            lastWorkedAtMs: nowMs - 2100_000,
            outcome: "confident_and_optimal",
            note: "",
            releasedToRevision: true,
          },
          {
            itemId: "pair-1-b",
            label: "Fictional B",
            attempted: true,
            markedDone: false,
            activeMs: 1500_000,
            firstWorkedAtMs: nowMs - 2100_000,
            lastWorkedAtMs: nowMs - 600_000,
            outcome: "solved_with_help",
            note: "",
            releasedToRevision: true,
          },
        ],
        summary: {
          attemptedCount: 2,
          untouchedCount: 0,
          independentCount: 1,
          assistedOrFailedCount: 1,
          pairOutcome: "completed",
        },
      },
    ];
  }

  it("withholds incomplete readiness and reconciles a corrected due review", () => {
    const plannerState = createEmptyPlannerState("2026-04-01");
    const success = "confident_and_optimal";
    const attempts: AttemptRecord[] = [
      { id: "a", questionId: "lc-1", leetcodeId: 1, recordedAt: "2026-03-01T10:00:00Z", outcome: success, durationMs: 600000 },
      { id: "b", questionId: "lc-2", leetcodeId: 2, recordedAt: "2026-03-01T10:00:00Z", outcome: "solved_with_help", durationMs: 600000 },
      { id: "c", questionId: "lc-3", leetcodeId: 3, recordedAt: "2026-03-01T10:00:00Z", outcome: success, mode: "recall" },
      { id: "d", questionId: "lc-1", leetcodeId: 1, recordedAt: "2026-03-15T10:00:00Z", outcome: "could_not_solve", durationMs: 3600000 },
      { id: "e", questionId: "lc-2", leetcodeId: 2, recordedAt: "2026-03-15T10:00:00Z", outcome: "could_not_solve", durationMs: 3600000 },
    ];
    const read = () => deriveAnalyticsSnapshot({
      curriculum: makeCurriculum(), archivedQuestions: [], questionMetadataById: new Map(),
      attempts, overrides: [], settings: DEFAULT_LEARNING_SETTINGS, plannerState,
      cycleScopeId: "all_history", topicScopeId: "all", nowMs,
    }).readiness;
    expect(read().score).toBeNull();
    plannerState.mockHistory = fictionalMocks();
    plannerState.mockHistory[0].questions[1].outcome = success;
    expect(read()).toMatchObject({
      coverage: { numerator: 3, denominator: 4 },
      first: { numerator: 1, denominator: 2 },
      reviews: { numerator: 0, denominator: 2 },
      timed: { numerator: 1, denominator: 4 },
      mocks: { numerator: 2, denominator: 2 },
      score: 50,
    });
    attempts[4].outcome = success;
    expect(read().score).toBe(60);
  });

  it("uses saved targets, preserves first failures and excludes untouched and untimed evidence", () => {
    const session = createSession("s", ["lc-1"], nowMs);
    session.settings.targets.Easy = 5;
    const plannerState = createEmptyPlannerState("2026-04-01");
    plannerState.mockHistory = fictionalMocks();
    const mock = plannerState.mockHistory[0];
    mock.endedAtMs = mock.deadlineAtMs + 1;
    mock.questions[1].attempted = false;
    const base = { questionId: "lc-1", leetcodeId: 1, outcome: "confident_and_optimal" as const };
    const { readiness } = deriveAnalyticsSnapshot({
      curriculum: makeCurriculum(), archivedQuestions: [], questionMetadataById: new Map(),
      attempts: [
        { ...base, id: "retry", recordedAt: "2026-03-01T11:00:00Z", sessionId: "s", durationMs: 360000 },
        { ...base, id: "first", recordedAt: "2026-03-01T10:00:00Z", outcome: "could_not_solve" },
      ],
      sessions: [session], overrides: [], settings: DEFAULT_LEARNING_SETTINGS, plannerState,
      cycleScopeId: "all_history", topicScopeId: "all", nowMs,
    });
    expect(readiness).toMatchObject({
      first: { numerator: 0, denominator: 1 },
      timed: { numerator: 0, denominator: 1 },
      mocks: { numerator: 0, denominator: 1 },
      missingTime: 1, untouched: 1, score: null,
    });
  });

  it("honors a manual review date and keeps legacy targets stable across settings changes", () => {
    const base = { questionId: "lc-1", leetcodeId: 1, outcome: "confident_and_optimal" as const };
    const { readiness } = deriveAnalyticsSnapshot({
      curriculum: makeCurriculum(), archivedQuestions: [], questionMetadataById: new Map(),
      attempts: [
        { ...base, id: "first", recordedAt: "2026-03-01T10:00:00Z", durationMs: 600000 },
        { ...base, id: "review", recordedAt: "2026-03-04T10:00:00Z" },
      ],
      overrides: [{ questionId: "lc-1", updatedAt: "2026-03-02T10:00:00Z", manualDueDate: "2026-03-04" }],
      settings: { ...DEFAULT_LEARNING_SETTINGS, targets: { Easy: 5, Medium: 30, Hard: 45 } },
      plannerState: createEmptyPlannerState("2026-04-01"),
      cycleScopeId: "all_history", topicScopeId: "all", nowMs,
    });
    expect(readiness).toMatchObject({
      reviews: { numerator: 1, denominator: 1 },
      timed: { numerator: 1, denominator: 1 },
    });
  });

  it("computes unique coverage, ever-independent, and mastery without inflating retries, multiple tags, or archived items", () => {
    const curriculum = makeCurriculum();
    const archivedQuestions = [makeArchivedQuestion()];
    const metadata = makeMetadataMap();

    const attempts: AttemptRecord[] = [
      // lc-1: baseline independent on Mar 1, 3 scheduled independent reviews on distinct due dates -> mastered
      {
        id: "a1",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "independent_with_difficulty",
        recordedAt: "2026-03-01T10:00:00.000Z",
        durationMs: 12 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Same-day retry on lc-1 must NOT inflate counts
      {
        id: "a1-retry",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-01T14:00:00.000Z",
        durationMs: 8 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Due Mar 8 (+7d)
      {
        id: "a2",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-08T10:00:00.000Z",
        durationMs: 10 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Due Mar 22 (+14d)
      {
        id: "a3",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-22T10:00:00.000Z",
        durationMs: 0, // measured ZERO ms (distinct from missing)
        assistance: 0,
        mode: "full_solve",
      },
      // lc-2: assisted attempt (no independent)
      {
        id: "a4",
        questionId: "lc-2",
        leetcodeId: 2,
        outcome: "solved_with_help",
        recordedAt: "2026-03-10T10:00:00.000Z",
        assistance: 2,
        tags: ["edge cases", "edge cases"],
        mode: "full_solve",
      },
      // Attempt on archived question lc-99 must NOT inflate active counts
      {
        id: "a-arch",
        questionId: "lc-99",
        leetcodeId: 99,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-12T10:00:00.000Z",
        durationMs: 5 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Soft-deleted attempt on lc-3 must NOT count
      {
        id: "a-del",
        questionId: "lc-3",
        leetcodeId: 3,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-15T10:00:00.000Z",
        durationMs: 20 * 60_000,
        assistance: 0,
        mode: "full_solve",
        deletedAt: "2026-03-16T10:00:00.000Z",
      },
    ];

    const snap = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions,
      questionMetadataById: metadata,
      attempts,
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-01"),
      cycleScopeId: "all_history",
      topicScopeId: "all",
      nowMs,
    });

    // Overall denominator = 4 active questions (archived lc-99 excluded, secondary tag not double counted)
    expect(snap.overall.activeCount).toBe(4);
    expect(snap.overall.archivedCount).toBe(1);
    expect(snap.overall.coveredCount).toBe(2); // lc-1, lc-2 only
    expect(snap.overall.everIndependentCount).toBe(1); // lc-1 only
    expect(snap.overall.masteredCount).toBe(0); // lc-1 has 2/3 scheduled reviews (Mar 8, Mar 22)
    expect(snap.overall.coveragePct).toBe(50);
    expect(snap.overall.independentPct).toBe(25);

    // Solve times: Easy has a1 (12m), a1-retry (8m), a2 (10m), a3 (0m -> measured zero!)
    const easy = snap.solveTimesByDifficulty.Easy;
    expect(easy.sampleSize).toBe(4);
    expect(easy.zeroTimingCount).toBe(1);
    expect(easy.missingTimingCount).toBe(0);
    expect(easy.meanMinutes).toBeCloseTo(7.5, 2);
    expect(easy.medianMinutes).toBeCloseTo(9, 2);

    // Medium: lc-2 has missing timing (a4), lc-3 is soft-deleted
    const medium = snap.solveTimesByDifficulty.Medium;
    expect(medium.sampleSize).toBe(0);
    expect(medium.missingTimingCount).toBe(1);
    expect(medium.zeroTimingCount).toBe(0);
    expect(medium.meanMinutes).toBeNull();
    expect(medium.medianMinutes).toBeNull();

    // Mistake tags deduplicated per attempt
    expect(snap.mistakeTags.items).toEqual([
      { tag: "edge cases", attemptCount: 1, questionCount: 1 },
    ]);

    // Scheduled review retention: Mar 8 (retained), Mar 22 (retained) => 2/2 = 100%
    expect(snap.retention.eligibleReviews).toBe(2);
    expect(snap.retention.retainedCount).toBe(2);
    expect(snap.retention.lapsedCount).toBe(0);
    expect(snap.retention.retentionPct).toBe(100);

    // Graphs topic shows secondaryTaggedCount = 1 (lc-1) without inflating activeCount
    const graphsRow = snap.byTopic.find((t) => t.topicId === "t-graphs");
    expect(graphsRow?.activeCount).toBe(2);
    expect(graphsRow?.secondaryTaggedCount).toBe(1);
    expect(graphsRow?.coveredCount).toBe(0);
  });

  it("distinguishes recall from full solves and tracks failed scheduled reviews", () => {
    const curriculum = makeCurriculum();
    const attempts: AttemptRecord[] = [
      // lc-1 baseline independent on Mar 1
      {
        id: "r1",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "independent_with_difficulty",
        recordedAt: "2026-03-01T10:00:00.000Z",
        durationMs: 14 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Recall attempt on Mar 5 (early, non-full-solve)
      {
        id: "r2",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        recordedAt: "2026-03-05T10:00:00.000Z",
        durationMs: 2 * 60_000,
        assistance: 0,
        mode: "recall",
      },
      // Scheduled review on Mar 8 (+7d) -> FAILED
      {
        id: "r3",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "could_not_solve",
        recordedAt: "2026-03-08T10:00:00.000Z",
        durationMs: 25 * 60_000,
        tags: ["recognition", "edge cases"],
        mode: "full_solve",
      },
      // Early extra practice on Mar 10? No, reset interval is 1d so due Mar 9! Mar 10 is a scheduled review -> retained
      {
        id: "r4",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "independent_with_difficulty",
        recordedAt: "2026-03-10T10:00:00.000Z",
        durationMs: 11 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
    ];

    const snap = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts,
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: createEmptyPlannerState("2026-04-01"),
      cycleScopeId: "all_history",
      topicScopeId: "t-arrays",
      nowMs,
    });

    // Recall must NOT be included in Easy full-solve timing
    expect(snap.solveTimesByDifficulty.Easy.sampleSize).toBe(3); // r1, r3, r4
    expect(snap.solveTimesByDifficulty.Easy.nonFullSolveExcludedCount).toBe(1); // r2

    // Retention: r3 (failed) + r4 (retained) = 1/2 = 50%
    expect(snap.retention.eligibleReviews).toBe(2);
    expect(snap.retention.retainedCount).toBe(1);
    expect(snap.retention.lapsedCount).toBe(1);
    expect(snap.retention.retentionPct).toBe(50);
    expect(snap.retention.nonFullSolveCount).toBe(1);
    expect(snap.retention.byMode.recall).toBe(1);

    // Drill-down for topic t-arrays includes effective attempts for lc-1
    const lc1Row = snap.drillDown.questions.find((q) => q.question.id === "lc-1");
    expect(lc1Row?.effectiveAttempts).toHaveLength(4);
  });

  it("scopes metrics to the active cycle and excludes prior cycle attempts when archive_clean is set", () => {
    const curriculum = makeCurriculum();
    const planner = createEmptyPlannerState("2026-04-01");
    const activeCycle: PreparationCycle = {
      id: "cycle-2",
      type: "second_pass",
      status: "active",
      startDate: "2026-03-20",
      targetEndDate: "2026-06-18",
      originalEndDate: "2026-06-18",
      legacyChoice: "archive_clean",
      archivedBeforeIso: "2026-03-20T00:00:00.000Z",
      createdAt: "2026-03-20T00:00:00.000Z",
      updatedAt: "2026-03-20T00:00:00.000Z",
      budget: planner.preferences.budget,
      weekdayMinutes: planner.preferences.weekdayMinutes,
      dayOverrides: {},
      pauses: [],
      tasks: [],
      mockDurationMinutes: 60,
      mockSlots: [],
      customMilestones: [],
      extraWorkOptInDays: [],
    };
    planner.activeCycle = activeCycle;
    planner.mockHistory = fictionalMocks();

    const attempts: AttemptRecord[] = [
      // Prior cycle attempt (before Mar 20)
      {
        id: "old-1",
        questionId: "lc-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        recordedAt: "2026-02-01T10:00:00.000Z",
        durationMs: 10 * 60_000,
        assistance: 0,
        mode: "full_solve",
      },
      // Current cycle attempt (on Mar 25)
      {
        id: "new-1",
        questionId: "lc-2",
        leetcodeId: 2,
        outcome: "solved_with_help",
        recordedAt: "2026-03-25T10:00:00.000Z",
        durationMs: 28 * 60_000,
        assistance: 1,
        mode: "full_solve",
      },
    ];

    const cycles = resolveAnalyticsCycles(planner);
    expect(cycles.some((c) => c.id === "active")).toBe(true);
    expect(cycles.some((c) => c.id === "all_history")).toBe(true);

    const activeSnap = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts,
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: planner,
      cycleScopeId: "active",
      topicScopeId: "all",
      nowMs,
    });

    // Only lc-2 from current cycle counts; mock results stay separate
    const laterPlanner = { ...planner, mockHistory: fictionalMocks() };
    laterPlanner.mockHistory[0].timingStudyDay = "2026-02-01";
    expect(deriveAnalyticsSnapshot({
      curriculum, archivedQuestions: [], questionMetadataById: new Map(), attempts,
      overrides: [], settings: DEFAULT_LEARNING_SETTINGS, plannerState: laterPlanner,
      cycleScopeId: "active", topicScopeId: "all", nowMs,
    }).readiness.mocks.denominator).toBe(0);
    expect(activeSnap.overall.coveredCount).toBe(1);
    expect(activeSnap.overall.everIndependentCount).toBe(0);
    expect(activeSnap.mockSummary.savedMockCount).toBe(1);
    expect(activeSnap.mockSummary.attemptedQuestions).toBe(2);
    expect(activeSnap.mockSummary.independentCount).toBe(1);
    expect(activeSnap.mockSummary.assistedOrFailedCount).toBe(1);

    // All history includes both
    const allSnap = deriveAnalyticsSnapshot({
      curriculum,
      archivedQuestions: [],
      questionMetadataById: new Map(),
      attempts,
      overrides: [],
      settings: DEFAULT_LEARNING_SETTINGS,
      plannerState: planner,
      cycleScopeId: "all_history",
      topicScopeId: "all",
      nowMs,
    });
    expect(allSnap.overall.coveredCount).toBe(2);
    expect(allSnap.overall.everIndependentCount).toBe(1);
  });
});
