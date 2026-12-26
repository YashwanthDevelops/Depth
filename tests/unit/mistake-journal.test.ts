import { describe, expect, it } from "vitest";
import {
  deriveMistakeJournalEntries,
  filterMistakeJournalEntries,
  getRelatedPracticeQuestionIds,
} from "@/lib/knowledge/mistake-journal";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { PracticeQuestion } from "@/lib/curriculum/types";

const questions: PracticeQuestion[] = [
  {
    id: "lc-1",
    leetcodeId: 1,
    practiceNumber: 1,
    title: "Two Sum",
    difficulty: "Easy",
    topicId: "topic-arrays",
    topicNumber: 1,
    topicTitle: "Arrays & Hashing",
    subtopicId: "sub-hash",
    subtopicTitle: "Hashing",
    url: "https://leetcode.com/problems/two-sum/",
    priorReview: false,
  },
  {
    id: "lc-15",
    leetcodeId: 15,
    practiceNumber: 12,
    title: "3Sum",
    difficulty: "Medium",
    topicId: "topic-two-pointers",
    topicNumber: 2,
    topicTitle: "Two Pointers",
    subtopicId: "sub-tp",
    subtopicTitle: "Opposite Ends",
    url: "https://leetcode.com/problems/3sum/",
    priorReview: false,
  },
];

const attempts: AttemptRecord[] = [
  {
    id: "a1",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "solved_with_help",
    recordedAt: "2026-12-25T10:00:00.000Z",
    tags: ["Edge cases", "HashMap"],
    note: "Forgot duplicate check",
    reflection: "Verify i != j",
  },
  {
    id: "a2",
    questionId: "lc-15",
    leetcodeId: 15,
    outcome: "could_not_solve",
    recordedAt: "2026-12-26T10:00:00.000Z",
    tags: ["Edge cases"],
    note: "Duplicate triplets not skipped",
  },
];

describe("mistake journal", () => {
  it("populates entries from attempt tags and observations, merges understood state, filters and extracts practice ids", () => {
    const lessonStates = new Map([
      [
        "attempt:a1:tag:Edge cases",
        {
          id: "attempt:a1:tag:Edge cases",
          understood: true,
          understoodAt: "2026-12-26T12:00:00.000Z",
          lessonNote: "Check bounds before indexing.",
          updatedAt: "2026-12-26T12:00:00.000Z",
        },
      ],
    ]);

    const entries = deriveMistakeJournalEntries(attempts, new Map(questions.map((q) => [q.id, q])), lessonStates);
    expect(entries.length).toBeGreaterThanOrEqual(3);

    const edgeEntries = filterMistakeJournalEntries(entries, {
      category: "Edge cases",
      status: "all",
      query: "",
    });
    expect(edgeEntries).toHaveLength(2);

    const understoodOnly = filterMistakeJournalEntries(entries, {
      category: "Edge cases",
      status: "understood",
      query: "",
    });
    expect(understoodOnly).toHaveLength(1);
    expect(understoodOnly[0].lessonNote).toBe("Check bounds before indexing.");

    const needsReview = filterMistakeJournalEntries(entries, {
      category: "all",
      status: "needs_review",
      query: "duplicate",
    });
    expect(needsReview.length).toBeGreaterThanOrEqual(1);

    expect(getRelatedPracticeQuestionIds(edgeEntries)).toEqual(["lc-15", "lc-1"]);
  });
});
