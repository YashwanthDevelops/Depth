import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAllowedPracticeLeetcodeId, PRACTICE_LEETCODE_ID_ALLOWLIST } from "@/lib/curriculum/allowlist";
import { loadArraysTopic, loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { parsePracticeCurriculum, parsePracticeTopic } from "@/lib/curriculum/parser";
import {
  getPrerequisiteTopicIds,
  getQuestionRecommendation,
  PREREQUISITE_EDGES,
  QUESTION_RECOMMENDATIONS,
} from "@/lib/curriculum/roadmap-graph";

describe("curriculum parser", () => {
  it("parses topic subtopics, question metadata, and prior review flags in first-appearance order", () => {
    const sampleMarkdown = [
      "# Sample Library",
      "",
      "<a id=\"topic-1\"></a>",
      "",
      "## 1. Arrays",
      "",
      "### Running state",
      "",
      "- [ ] 1. [485 · Max Consecutive Ones](https://leetcode.com/problems/max-consecutive-ones/) · Easy · **Review**",
      "- [ ] 4. [53 · Maximum Subarray](https://leetcode.com/problems/maximum-subarray/) · Medium",
      "",
      "### Index placement",
      "",
      "- [ ] 10. [41 · First Missing Positive](https://leetcode.com/problems/first-missing-positive/) · Hard",
      "",
      "<a id=\"topic-2\"></a>",
      "",
      "## 2. Strings",
      "",
      "### Scanning and parsing",
      "",
      "- [ ] 13. [14 · Longest Common Prefix](https://leetcode.com/problems/longest-common-prefix/) · Easy · **Review**",
    ].join("\n");

    const topic = parsePracticeTopic(sampleMarkdown, 1);

    expect(topic).toEqual({
      id: "topic-1",
      number: 1,
      title: "Arrays",
      region: "Foundations",
      questionCount: 3,
      priorReviewCount: 1,
      subtopics: [
        {
          id: "topic-1-running-state",
          topicId: "topic-1",
          title: "Running state",
          order: 1,
          questions: [
            {
              id: "lc-485",
              leetcodeId: 485,
              practiceNumber: 1,
              topicId: "topic-1",
              topicNumber: 1,
              topicTitle: "Arrays",
              subtopicId: "topic-1-running-state",
              subtopicTitle: "Running state",
              title: "Max Consecutive Ones",
              url: "https://leetcode.com/problems/max-consecutive-ones/",
              difficulty: "Easy",
              priorReview: true,
            },
            {
              id: "lc-53",
              leetcodeId: 53,
              practiceNumber: 4,
              topicId: "topic-1",
              topicNumber: 1,
              topicTitle: "Arrays",
              subtopicId: "topic-1-running-state",
              subtopicTitle: "Running state",
              title: "Maximum Subarray",
              url: "https://leetcode.com/problems/maximum-subarray/",
              difficulty: "Medium",
              priorReview: false,
            },
          ],
        },
        {
          id: "topic-1-index-placement",
          topicId: "topic-1",
          title: "Index placement",
          order: 2,
          questions: [
            {
              id: "lc-41",
              leetcodeId: 41,
              practiceNumber: 10,
              topicId: "topic-1",
              topicNumber: 1,
              topicTitle: "Arrays",
              subtopicId: "topic-1-index-placement",
              subtopicTitle: "Index placement",
              title: "First Missing Positive",
              url: "https://leetcode.com/problems/first-missing-positive/",
              difficulty: "Hard",
              priorReview: false,
            },
          ],
        },
      ],
    });
  });

  it("excludes everything at or after the blind assessments marker", () => {
    const markdownWithSyntheticBlindSection = [
      "<a id=\"topic-1\"></a>",
      "",
      "## 1. Arrays",
      "",
      "### Running state",
      "",
      "- [ ] 1. [485 · Max Consecutive Ones](https://leetcode.com/problems/max-consecutive-ones/) · Easy · **Review**",
      "",
      "<a id=\"mocks\"></a>",
      "",
      "## Blind assessments",
      "",
      "### Synthetic Pair 01",
      "",
      "- [ ] 999. [9999 · Synthetic Unreleased Entry](https://example.com/unreleased) · Hard",
    ].join("\n");

    const topic = parsePracticeTopic(markdownWithSyntheticBlindSection, 1);

    expect(topic.questionCount).toBe(1);
    expect(topic.subtopics).toHaveLength(1);
    expect(topic.subtopics[0].questions.map((q) => q.leetcodeId)).toEqual([485]);
  });

  it("loads the real Arrays topic from DSA-Library-V2.md with exact curriculum counts and separate prerequisite edges", () => {
    const arrays = loadArraysTopic();

    expect(arrays.id).toBe("topic-1");
    expect(arrays.number).toBe(1);
    expect(arrays.title).toBe("Arrays");
    expect(arrays.region).toBe("Foundations");
    expect(getPrerequisiteTopicIds(arrays.id, PREREQUISITE_EDGES)).toEqual([]);
    expect(arrays.questionCount).toBe(12);
    expect(arrays.priorReviewCount).toBe(5);

    expect(arrays.subtopics.map((s) => [s.title, s.questions.length])).toEqual([
      ["Running state", 7],
      ["Index placement", 3],
      ["In-place ordering", 2],
    ]);

    const allQuestions = arrays.subtopics.flatMap((s) => s.questions);
    expect(allQuestions[0]).toMatchObject({
      id: "lc-485",
      practiceNumber: 1,
      leetcodeId: 485,
      title: "Max Consecutive Ones",
      difficulty: "Easy",
      priorReview: true,
    });
    expect(allQuestions[11]).toMatchObject({
      id: "lc-31",
      practiceNumber: 12,
      leetcodeId: 31,
      title: "Next Permutation",
      difficulty: "Medium",
      priorReview: false,
    });
    expect(allQuestions.filter((q) => q.priorReview).map((q) => q.practiceNumber)).toEqual([
      1, 2, 3, 9, 11,
    ]);
  });

  it("enforces a practice-only allowlist and prunes empty non-allowlisted headings", () => {
    const markdownWithNonAllowlistedItem = [
      "<a id=\"topic-1\"></a>",
      "",
      "## 1. Arrays",
      "",
      "### Running state",
      "",
      "- [ ] 1. [485 · Max Consecutive Ones](https://leetcode.com/problems/max-consecutive-ones/) · Easy · **Review**",
      "- [ ] 998. [9998 · Synthetic Non-Allowlisted Entry](https://example.com/non-allowlisted) · Hard",
      "",
      "### Filtered subtopic",
      "",
      "- [ ] 997. [9997 · Synthetic Non-Allowlisted Subtopic Entry](https://example.com/non-allowlisted-2) · Hard",
      "",
      "<a id=\"topic-2\"></a>",
      "",
      "## 2. Strings",
      "",
      "### Filtered topic subtopic",
      "",
      "- [ ] 996. [9996 · Synthetic Non-Allowlisted Topic Entry](https://example.com/non-allowlisted-3) · Hard",
      "",
      "<a id=\"mocks\"></a>",
      "",
      "## Blind assessments",
      "",
      "### Synthetic Pair 01",
      "",
      "- [ ] 999. [9999 · Synthetic Unreleased Entry](https://example.com/unreleased) · Hard",
    ].join("\n");

    expect(PRACTICE_LEETCODE_ID_ALLOWLIST.size).toBe(288);
    expect(isAllowedPracticeLeetcodeId(485)).toBe(true);
    expect(isAllowedPracticeLeetcodeId(9998)).toBe(false);
    expect(isAllowedPracticeLeetcodeId(9999)).toBe(false);

    const curriculum = parsePracticeCurriculum(markdownWithNonAllowlistedItem);

    expect(curriculum.topicCount).toBe(1);
    expect(curriculum.subtopicCount).toBe(1);
    expect(curriculum.questionCount).toBe(1);
    expect(curriculum.priorReviewCount).toBe(1);
    expect(curriculum.orderedQuestions.map((q) => q.leetcodeId)).toEqual([485]);
  });

  it("keeps practice item 101 in Strings, stores its Binary search dependency separately, recommends it after 100, and counts it once", () => {
    const sampleMarkdown = [
      "<a id=\"topic-2\"></a>",
      "",
      "## 2. Strings",
      "",
      "### Exact matching",
      "",
      "- [ ] 26. [2223 · Sum of Scores of Built Strings](https://leetcode.com/problems/sum-of-scores-of-built-strings/) · Hard",
      "- [ ] 101. [1044 · Longest Duplicate Substring](https://leetcode.com/problems/longest-duplicate-substring/) · Hard · Return after binary search",
      "",
      "<a id=\"topic-8\"></a>",
      "",
      "## 8. Binary search",
      "",
      "### Answer search",
      "",
      "- [ ] 100. [1482 · Minimum Number of Days to Make m Bouquets](https://leetcode.com/problems/minimum-number-of-days-to-make-m-bouquets/) · Medium",
      "- [ ] 101. [1044 · Longest Duplicate Substring](https://leetcode.com/problems/longest-duplicate-substring/) · Hard · Return after binary search",
      "",
      "<a id=\"topic-9\"></a>",
      "",
      "## 9. Matrices",
      "",
      "### Geometry and markers",
      "",
      "- [ ] 102. [54 · Spiral Matrix](https://leetcode.com/problems/spiral-matrix/) · Medium",
    ].join("\n");

    const curriculum = parsePracticeCurriculum(sampleMarkdown);

    expect(curriculum.questionCount).toBe(4);
    expect(curriculum.orderedQuestions.map((q) => q.practiceNumber)).toEqual([26, 100, 101, 102]);

    const stringsTopic = curriculum.topics.find((t) => t.number === 2);
    const binarySearchTopic = curriculum.topics.find((t) => t.number === 8);
    expect(stringsTopic?.questionCount).toBe(2);
    expect(binarySearchTopic?.questionCount).toBe(1);

    const item101 = curriculum.orderedQuestions[2];
    expect(item101).toMatchObject({
      id: "lc-1044",
      leetcodeId: 1044,
      practiceNumber: 101,
      topicId: "topic-2",
      topicNumber: 2,
      topicTitle: "Strings",
      subtopicId: "topic-2-exact-matching",
      subtopicTitle: "Exact matching",
    });

    expect(getQuestionRecommendation(1044, QUESTION_RECOMMENDATIONS)).toEqual({
      leetcodeId: 1044,
      prerequisiteTopicIds: ["topic-8"],
      recommendedAfterPracticeNumber: 100,
      studyNote: "Return after binary search",
    });
  });

  it("reconciles the complete practice curriculum from DSA-Library-V2.md without exposing reserved entries", () => {
    const curriculum = loadPracticeCurriculum();

    expect(curriculum.topicCount).toBe(25);
    expect(curriculum.topics).toHaveLength(25);
    expect(curriculum.subtopicCount).toBe(46);
    expect(curriculum.questionCount).toBe(288);
    expect(curriculum.orderedQuestions).toHaveLength(288);
    expect(curriculum.priorReviewCount).toBe(30);

    // Every topic and subtopic count adds up to exactly 288 unique items
    const sumByTopics = curriculum.topics.reduce((sum, topic) => sum + topic.questionCount, 0);
    const sumBySubtopics = curriculum.topics.reduce(
      (sum, topic) =>
        sum + topic.subtopics.reduce((subSum, subtopic) => subSum + subtopic.questions.length, 0),
      0,
    );
    expect(sumByTopics).toBe(288);
    expect(sumBySubtopics).toBe(288);

    const uniqueIds = new Set(curriculum.orderedQuestions.map((q) => q.leetcodeId));
    expect(uniqueIds.size).toBe(288);

    // Practice numbers cover 1..288 in exact original sequence
    const practiceNumbers = curriculum.orderedQuestions.map((q) => q.practiceNumber);
    expect(practiceNumbers[0]).toBe(1);
    expect(practiceNumbers[287]).toBe(288);
    expect(practiceNumbers.every((num, idx) => num === idx + 1)).toBe(true);

    // Every returned question is on the practice-only allowlist
    expect(
      curriculum.orderedQuestions.every((q) => isAllowedPracticeLeetcodeId(q.leetcodeId)),
    ).toBe(true);

    // Zero overlap with reserved section after the blind marker (boolean check only to prevent leakage)
    const rawMarkdown = fs.readFileSync(
      path.join(process.cwd(), "DSA-Library-V2.md"),
      "utf8",
    );
    const boundaryMatch = /(?:<a\s+id=["']mocks["'][^>]*>|^\s*##\s+Blind assessments\b)/im.exec(
      rawMarkdown,
    );
    expect(boundaryMatch).not.toBeNull();
    const reservedSlice = rawMarkdown.slice(boundaryMatch!.index);
    const reservedLeetcodeIds = new Set<number>();
    for (const match of reservedSlice.matchAll(/\[(\d+)\s+·\s+[^\]]+\]\(https?:\/\/[^)]+\)/g)) {
      reservedLeetcodeIds.add(Number(match[1]));
    }
    const hasReservedOverlap = curriculum.orderedQuestions.some((q) =>
      reservedLeetcodeIds.has(q.leetcodeId),
    );
    const hasAllowlistReservedOverlap = [...PRACTICE_LEETCODE_ID_ALLOWLIST].some((id) =>
      reservedLeetcodeIds.has(id),
    );
    expect(hasReservedOverlap).toBe(false);
    expect(hasAllowlistReservedOverlap).toBe(false);

    // Practice #101 (LC 1044) lives in Strings -> Exact matching, is recommended right after #100, and is counted once
    const stringsTopic = curriculum.topics.find((t) => t.number === 2);
    const binarySearchTopic = curriculum.topics.find((t) => t.number === 8);
    expect(stringsTopic?.questionCount).toBe(15);
    expect(binarySearchTopic?.questionCount).toBe(15);

    const exactMatching = stringsTopic?.subtopics.find((s) => s.title === "Exact matching");
    expect(exactMatching?.questions.some((q) => q.leetcodeId === 1044)).toBe(true);
    expect(
      binarySearchTopic?.subtopics.some((s) => s.questions.some((q) => q.leetcodeId === 1044)),
    ).toBe(false);
    expect(curriculum.orderedQuestions.filter((q) => q.leetcodeId === 1044)).toHaveLength(1);

    expect(curriculum.orderedQuestions[99]).toMatchObject({
      practiceNumber: 100,
      leetcodeId: 1482,
      topicNumber: 8,
    });
    expect(curriculum.orderedQuestions[100]).toMatchObject({
      practiceNumber: 101,
      leetcodeId: 1044,
      topicNumber: 2,
      topicTitle: "Strings",
      subtopicTitle: "Exact matching",
    });
    expect(getQuestionRecommendation(1044)).toMatchObject({
      prerequisiteTopicIds: ["topic-8"],
      recommendedAfterPracticeNumber: 100,
    });
    expect(curriculum.orderedQuestions[101]).toMatchObject({
      practiceNumber: 102,
      leetcodeId: 54,
      topicNumber: 9,
    });

    // Dynamic programming has all 7 subtopics and 42 questions
    const dpTopic = curriculum.topics.find((t) => t.number === 25);
    expect(dpTopic?.subtopics).toHaveLength(7);
    expect(dpTopic?.questionCount).toBe(42);
  });
});
