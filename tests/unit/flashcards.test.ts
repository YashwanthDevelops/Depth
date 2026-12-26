import { describe, expect, it } from "vitest";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";
import {
  buildFlashcardDeck,
  rateFlashcard,
  summarizeFlashcardDeck,
} from "@/lib/knowledge/flashcards";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
} from "@/lib/learning/spaced-repetition";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { PracticeCurriculum } from "@/lib/curriculum/types";

describe("flashcards", () => {
  it("generates approach, complexity and edge-case cards from personal notes and conceals blind questions", () => {
    const note = createBlankNote({
      id: "n-1",
      title: "Two Sum Notes",
      questionId: "q-1",
      sections: {
        approach: "Store seen values in a HashMap and check complement.",
        complexity: "Time O(n), Space O(n)",
        edge_cases: "Duplicate values and negative numbers.",
      },
      nowIso: "2026-12-26T08:00:00.000Z",
    });
    const blindNote = createBlankNote({
      id: "n-blind",
      title: "Hidden Mock Note",
      questionId: "q-blind",
      sections: {
        approach: "Should never leak.",
      },
      nowIso: "2026-12-26T08:00:00.000Z",
    });

    const deck = buildFlashcardDeck([note, blindNote], [], new Set(["q-blind"]), "2026-12-26T10:00:00.000Z");
    expect(deck.map((c) => c.kind)).toEqual(["approach", "complexity", "edge_cases"]);
    expect(deck.every((c) => c.noteId === "n-1")).toBe(true);
    expect(deck.every((c) => c.isDue)).toBe(true);
  });

  it("schedules Forgot, Partial and Remembered separately from full-solve mastery", () => {
    const note = createBlankNote({
      id: "n-1",
      title: "Sliding Window",
      questionId: "q-1",
      sections: { approach: "Expand right, shrink left." },
      nowIso: "2026-12-26T08:00:00.000Z",
    });
    const attempts: AttemptRecord[] = [
      {
        id: "a-1",
        questionId: "q-1",
        leetcodeId: 1,
        outcome: "confident_and_optimal",
        durationMs: 15 * 60_000,
        assistance: 0,
        tags: [],
        recordedAt: "2026-12-26T08:00:00.000Z",
      },
    ];
    const miniCurriculum = {
      topics: [
        {
          id: "topic-1",
          title: "Arrays",
          region: "Foundations",
          subtopics: [
            {
              id: "sub-1",
              title: "Basics",
              questions: [
                {
                  id: "q-1",
                  leetcodeId: 1,
                  practiceNumber: 1,
                  title: "Sliding Window Sample",
                  difficulty: "Medium",
                  topicId: "topic-1",
                  topicTitle: "Arrays",
                  subtopicId: "sub-1",
                  subtopicTitle: "Basics",
                  leetcodeUrl: "https://leetcode.com/problems/two-sum/",
                },
              ],
            },
          ],
        },
      ],
      questions: [
        {
          id: "q-1",
          leetcodeId: 1,
          practiceNumber: 1,
          title: "Sliding Window Sample",
          difficulty: "Medium",
          topicId: "topic-1",
          topicTitle: "Arrays",
          subtopicId: "sub-1",
          subtopicTitle: "Basics",
          leetcodeUrl: "https://leetcode.com/problems/two-sum/",
        },
      ],
      prerequisiteEdges: [],
      metadata: { totalQuestions: 1, totalTopics: 1 },
    } as unknown as PracticeCurriculum;
    const nowMs = Date.parse("2026-12-26T10:00:00.000Z");
    const masteryBefore = deriveLearningState(
      miniCurriculum,
      attempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      nowMs,
    );

    const deck = buildFlashcardDeck([note], [], new Set(), "2026-12-26T10:00:00.000Z");
    const card = deck[0];

    const remembered = rateFlashcard(card, "remembered", "rev-1", "2026-12-26T10:00:00.000Z");
    expect(remembered.schedule.intervalDays).toBe(4);
    expect(remembered.schedule.streak).toBe(1);
    expect(remembered.event.rating).toBe("remembered");

    const partial = rateFlashcard(
      { ...card, schedule: remembered.schedule },
      "partial",
      "rev-2",
      "2026-12-30T10:00:00.000Z",
    );
    expect(partial.schedule.intervalDays).toBe(2);

    const forgot = rateFlashcard(
      { ...card, schedule: partial.schedule },
      "forgot",
      "rev-3",
      "2026-12-31T10:00:00.000Z",
    );
    expect(forgot.schedule.intervalDays).toBe(1);
    expect(forgot.schedule.streak).toBe(0);
    expect(forgot.schedule.lapses).toBe(1);

    // Full-solve mastery state is completely untouched.
    const masteryAfter = deriveLearningState(
      miniCurriculum,
      attempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      nowMs,
    );
    expect(masteryAfter.byQuestion.get("q-1")).toEqual(masteryBefore.byQuestion.get("q-1"));

    const summary = summarizeFlashcardDeck(
      buildFlashcardDeck([note], [remembered.schedule], new Set(), "2026-12-26T12:00:00.000Z"),
    );
    expect(summary.total).toBe(1);
    expect(summary.due).toBe(0);
  });
});
