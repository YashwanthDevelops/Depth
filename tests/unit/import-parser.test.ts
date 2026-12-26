import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  applyImportRowsToOverlay,
  parseBulkImport,
  reconcileImportRows,
  suggestMetadataFromUrl,
} from "@/lib/curriculum/import-parser";
import { createEmptyCurriculumOverlay } from "@/lib/curriculum/overlay-engine";

describe("curriculum import parser", () => {
  const baseCurriculum = loadPracticeCurriculum();

  it("suggests metadata from LeetCode and external URLs and rejects invalid URLs", () => {
    const lc = suggestMetadataFromUrl("https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/description/");
    expect(lc.valid).toBe(true);
    expect(lc.platform).toBe("leetcode");
    expect(lc.externalId).toBe("two-sum-ii-input-array-is-sorted");
    expect(lc.title).toBe("Two Sum Ii Input Array Is Sorted");

    const ext = suggestMetadataFromUrl("https://codeforces.com/problemset/problem/1000/A");
    expect(ext.valid).toBe(true);
    expect(ext.platform).toBe("other");
    expect(ext.title.length).toBeGreaterThan(0);

    const bad = suggestMetadataFromUrl("javascript:alert(1)");
    expect(bad.valid).toBe(false);
    expect(bad.error).toBeDefined();
  });

  it("parses bulk URLs, CSV, Depth JSON, and Markdown lists", () => {
    const urls = parseBulkImport(
      "https://leetcode.com/problems/custom-alpha/\nhttps://cses.fi/problemset/task/1068",
      "auto",
    );
    expect(urls).toHaveLength(2);
    expect(urls[0].platform).toBe("leetcode");
    expect(urls[1].platform).toBe("other");

    const csv = parseBulkImport(
      'title,url,difficulty,tags\n"Custom One",https://example.com/1,Easy,"arrays;dp"\nCustom Two,https://example.com/2,Hard,graphs',
      "csv",
    );
    expect(csv).toHaveLength(2);
    expect(csv[0].title).toBe("Custom One");
    expect(csv[0].difficulty).toBe("Easy");
    expect(csv[0].tags).toEqual(["arrays", "dp"]);
    expect(csv[1].difficulty).toBe("Hard");

    const json = parseBulkImport(
      JSON.stringify({
        questions: [
          { title: "JSON Drill", url: "https://example.com/j1", difficulty: "Medium", tags: ["math"] },
        ],
      }),
      "auto",
    );
    expect(json).toHaveLength(1);
    expect(json[0].title).toBe("JSON Drill");

    const md = parseBulkImport(
      "- [Sliding Window Drill](https://leetcode.com/problems/sliding-window-drill/) (Medium)\n* [Graph BFS](https://cses.fi/problemset/task/1193) - Hard",
      "auto",
    );
    expect(md).toHaveLength(2);
    expect(md[0].title).toBe("Sliding Window Drill");
    expect(md[0].difficulty).toBe("Medium");
    expect(md[1].difficulty).toBe("Hard");
  });

  it("detects duplicates against existing questions and within the import batch", () => {
    const existing = baseCurriculum.orderedQuestions[0];
    const rows = parseBulkImport(
      [
        existing.url,
        "https://example.com/brand-new-drill",
        "https://example.com/brand-new-drill",
      ].join("\n"),
      "urls",
    );
    const reconciled = reconcileImportRows(rows, baseCurriculum.orderedQuestions);

    expect(reconciled[0].isDuplicate).toBe(true);
    expect(reconciled[0].duplicateOfId).toBe(existing.id);
    expect(reconciled[1].isDuplicate).toBe(false);
    expect(reconciled[2].isDuplicate).toBe(true);
  });

  it("applies non-duplicate rows with bulk topic/subtopic assignment and placement", () => {
    const targetTopic = baseCurriculum.topics[0];
    const targetSubtopic = targetTopic.subtopics[0];
    const rows = reconcileImportRows(
      parseBulkImport("https://example.com/alpha-drill\nhttps://example.com/beta-drill", "urls"),
      baseCurriculum.orderedQuestions,
    );
    const nextOverlay = applyImportRowsToOverlay(createEmptyCurriculumOverlay(), rows, {
      placement: { kind: "excluded_from_plan", targetSubtopicId: targetSubtopic.id },
      bulkTopicId: targetTopic.id,
      bulkSubtopicId: targetSubtopic.id,
      skipDuplicates: true,
    });
    const added = Object.values(nextOverlay.questions);
    expect(added).toHaveLength(2);
    expect(added.every((q) => q.primaryTopicId === targetTopic.id)).toBe(true);
    expect(added.every((q) => q.excludedFromPlan === true)).toBe(true);
  });
});
