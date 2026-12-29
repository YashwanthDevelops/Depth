import { describe, expect, it } from "vitest";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { createSession, type SolveSession } from "@/lib/learning/solve-session";
import {
  COVERAGE_MILESTONE_DURATION_MS,
  detectSessionCoverageMilestones,
  shouldPlayMilestoneAnimation,
} from "@/lib/learning/session-summary";

function makeCurriculum(): PracticeCurriculum {
  return {
    orderedQuestions: [],
    topicCount: 1,
    subtopicCount: 2,
    questionCount: 3,
    priorReviewCount: 0,
    topics: [
      {
        id: "topic-arrays",
        title: "Arrays",
        region: "Foundations",
        number: 1,
        questionCount: 3,
        priorReviewCount: 0,
        subtopics: [
          {
            id: "sub-basics",
            topicId: "topic-arrays",
            title: "Array Basics",
            order: 1,
            questions: [
              {
                id: "lc-1",
                leetcodeId: 1,
                title: "Synthetic Array One",
                difficulty: "Easy",
                url: "https://example.com/q1",
                topicId: "topic-arrays",
                topicTitle: "Arrays",
                subtopicId: "sub-basics",
                subtopicTitle: "Array Basics",
                practiceNumber: 1,
                topicNumber: 1,
                priorReview: false,
              },
              {
                id: "lc-2",
                leetcodeId: 2,
                title: "Synthetic Array Two",
                difficulty: "Easy",
                url: "https://example.com/q2",
                topicId: "topic-arrays",
                topicTitle: "Arrays",
                subtopicId: "sub-basics",
                subtopicTitle: "Array Basics",
                practiceNumber: 2,
                topicNumber: 1,
                priorReview: false,
              },
            ],
          },
          {
            id: "sub-prefix",
            topicId: "topic-arrays",
            title: "Prefix Sums",
            order: 2,
            questions: [
              {
                id: "lc-3",
                leetcodeId: 3,
                title: "Synthetic Prefix One",
                difficulty: "Medium",
                url: "https://example.com/q3",
                topicId: "topic-arrays",
                topicTitle: "Arrays",
                subtopicId: "sub-prefix",
                subtopicTitle: "Prefix Sums",
                practiceNumber: 3,
                topicNumber: 1,
                priorReview: false,
              },
            ],
          },
        ],
      },
    ],
  } as unknown as PracticeCurriculum;
}

function makeAttempt(
  id: string,
  questionId: string,
  outcome: AttemptRecord["outcome"] = "confident_and_optimal",
  leetcodeId = 1,
): AttemptRecord {
  return {
    id,
    questionId,
    leetcodeId,
    outcome,
    recordedAt: "2026-11-07T10:00:00.000Z",
    durationMs: 300_000,
  };
}

function makeEndedSession(id: string, attempts: AttemptRecord[]): SolveSession {
  const s = createSession(id, [], 1_700_000_000_000);
  s.attempts = attempts;
  s.ended = 1_700_000_600_000;
  return s;
}

describe("session summary coverage milestones", () => {
  it("uses 460 ms as the canonical coverage milestone duration", () => {
    expect(COVERAGE_MILESTONE_DURATION_MS).toBe(460);
  });

  it("detects a subtopic coverage milestone without claiming mastery", () => {
    const curriculum = makeCurriculum();
    const prior = makeAttempt("a-1", "lc-1", "solved_with_help", 1);
    const current = makeAttempt("a-2", "lc-2", "solved_with_help", 2);
    const session = makeEndedSession("sess-1", [current]);

    const milestones = detectSessionCoverageMilestones({
      session,
      curriculum,
      canonicalAttempts: [prior, current],
      masteredByTopic: new Map([["topic-arrays", 0]]),
      masteredBySubtopic: new Map([["sub-basics", 0]]),
      nextRecommendation: { title: "Prefix Sums", topicTitle: "Arrays" },
    });

    expect(milestones).toHaveLength(1);
    expect(milestones[0]).toMatchObject({
      kind: "subtopic",
      id: "sub-basics",
      title: "Array Basics",
      topicTitle: "Arrays",
      coveredCount: 2,
      totalCount: 2,
      masteredCount: 0,
      nextLabel: "Prefix Sums",
    });
  });

  it("detects a topic coverage milestone when the final question in the topic is covered", () => {
    const curriculum = makeCurriculum();
    const a1 = makeAttempt("a-1", "lc-1", "confident_and_optimal", 1);
    const a2 = makeAttempt("a-2", "lc-2", "confident_and_optimal", 2);
    const a3 = makeAttempt("a-3", "lc-3", "confident_and_optimal", 3);
    const session = makeEndedSession("sess-2", [a3]);

    const milestones = detectSessionCoverageMilestones({
      session,
      curriculum,
      canonicalAttempts: [a1, a2, a3],
      masteredByTopic: new Map([["topic-arrays", 1]]),
      masteredBySubtopic: new Map([["sub-prefix", 0]]),
      nextRecommendation: { title: "Two Pointers", topicTitle: "Two Pointers" },
    });

    // Topic completion supersedes redundant subtopic completion for the same topic.
    expect(milestones).toHaveLength(1);
    expect(milestones[0]).toMatchObject({
      kind: "topic",
      id: "topic-arrays",
      title: "Arrays",
      coveredCount: 3,
      totalCount: 3,
      masteredCount: 1,
      nextLabel: "Two Pointers",
    });
  });

  it("returns no milestones for routine solves that do not complete a topic or subtopic", () => {
    const curriculum = makeCurriculum();
    const a1 = makeAttempt("a-1", "lc-1", "confident_and_optimal", 1);
    const session = makeEndedSession("sess-routine", [a1]);

    const milestones = detectSessionCoverageMilestones({
      session,
      curriculum,
      canonicalAttempts: [a1],
      masteredByTopic: new Map(),
      masteredBySubtopic: new Map(),
      nextRecommendation: null,
    });

    expect(milestones).toEqual([]);
  });

  it("does not trigger a milestone when re-solving an already covered question", () => {
    const curriculum = makeCurriculum();
    const a1 = makeAttempt("a-1", "lc-1", "confident_and_optimal", 1);
    const a2 = makeAttempt("a-2", "lc-2", "confident_and_optimal", 2);
    const repeat = makeAttempt("a-3", "lc-2", "confident_and_optimal", 2);
    const session = makeEndedSession("sess-repeat", [repeat]);

    const milestones = detectSessionCoverageMilestones({
      session,
      curriculum,
      canonicalAttempts: [a1, a2, repeat],
      masteredByTopic: new Map(),
      masteredBySubtopic: new Map([["sub-basics", 2]]),
      nextRecommendation: null,
    });

    expect(milestones).toEqual([]);
  });

  it("does not replay milestone animation on reload, sync, repeat view, or reduced motion", () => {
    const played = new Set<string>();

    expect(
      shouldPlayMilestoneAnimation({
        sessionId: "sess-1",
        liveEndedSessionId: "sess-1",
        playedSessionIds: played,
        prefersReducedMotion: false,
        hasMilestones: true,
      }),
    ).toBe(true);

    // Reload or cross-tab sync: liveEndedSessionId is null or different.
    expect(
      shouldPlayMilestoneAnimation({
        sessionId: "sess-1",
        liveEndedSessionId: null,
        playedSessionIds: played,
        prefersReducedMotion: false,
        hasMilestones: true,
      }),
    ).toBe(false);

    // Already played in this tab (remount / theme switch).
    played.add("sess-1");
    expect(
      shouldPlayMilestoneAnimation({
        sessionId: "sess-1",
        liveEndedSessionId: "sess-1",
        playedSessionIds: played,
        prefersReducedMotion: false,
        hasMilestones: true,
      }),
    ).toBe(false);

    // Reduced motion active.
    expect(
      shouldPlayMilestoneAnimation({
        sessionId: "sess-2",
        liveEndedSessionId: "sess-2",
        playedSessionIds: played,
        prefersReducedMotion: true,
        hasMilestones: true,
      }),
    ).toBe(false);
  });
});
