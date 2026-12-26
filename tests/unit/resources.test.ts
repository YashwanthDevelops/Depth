import { describe, expect, it } from "vitest";
import {
  createLearningResource,
  filterLearningResources,
  parseTimestampLine,
} from "@/lib/knowledge/resources";

describe("learning resources", () => {
  it("supports all resource types and rejects unsafe URLs", () => {
    const bad = createLearningResource({
      id: "res-bad",
      title: "Bad link",
      url: "javascript:alert(1)",
      type: "article",
    });
    expect(bad).toBeNull();

    const good = createLearningResource({
      id: "res-1",
      title: "Sliding Window Explained",
      url: "https://example.com/video",
      type: "video",
      topicId: "topic-6",
      timestamps: [{ time: "04:30", note: "Invariant proof" }],
      annotation: "Great visual trace",
      favorite: true,
      completed: false,
      nowIso: "2026-12-26T10:00:00.000Z",
    });
    expect(good).not.toBeNull();
    expect(good!.timestamps).toEqual([{ time: "04:30", note: "Invariant proof" }]);
  });

  it("filters by query, type, favorite, completed and conceals blind-question links", () => {
    const r1 = createLearningResource({
      id: "res-1",
      title: "Binary Search Guide",
      url: "https://example.com/bs",
      type: "article",
      topicId: "topic-8",
      favorite: true,
      completed: true,
    })!;
    const r2 = createLearningResource({
      id: "res-2",
      title: "Secret Blind Notes Video",
      url: "https://example.com/blind",
      type: "video",
      questionId: "q-blind",
    })!;

    const filtered = filterLearningResources(
      [r1, r2],
      { query: "", type: "all", favoritesOnly: false, completedOnly: false },
      new Set(["q-blind"]),
    );
    expect(filtered.map((r) => r.id)).toEqual(["res-1"]);

    const favs = filterLearningResources(
      [r1, r2],
      { query: "binary", type: "article", favoritesOnly: true, completedOnly: true },
      new Set(),
    );
    expect(favs.map((r) => r.id)).toEqual(["res-1"]);
  });

  it("parses timestamp annotation lines", () => {
    expect(parseTimestampLine("04:30 - Shrinking the window")).toEqual({
      time: "04:30",
      note: "Shrinking the window",
    });
    expect(parseTimestampLine("1:02:15 Key lemma")).toEqual({
      time: "1:02:15",
      note: "Key lemma",
    });
    expect(parseTimestampLine("invalid")).toBeNull();
  });
});
