import { describe, expect, it } from "vitest";
import { loadArraysTopic } from "@/lib/curriculum/loader";
import { parsePracticeTopic } from "@/lib/curriculum/parser";
import { getPrerequisiteTopicIds, PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";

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
              title: "Max Consecutive Ones",
              url: "https://leetcode.com/problems/max-consecutive-ones/",
              difficulty: "Easy",
              priorReview: true,
            },
            {
              id: "lc-53",
              leetcodeId: 53,
              practiceNumber: 4,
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
});
