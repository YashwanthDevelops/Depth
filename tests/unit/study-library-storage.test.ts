import { describe, expect, it } from "vitest";
import { MemoryDepthRepository } from "@/lib/storage/repository";

describe("study library storage", () => {
  it("persists and sanitizes theory overrides, time records, templates, patterns, resources and flashcards", async () => {
    const repo = new MemoryDepthRepository();
    const now = "2026-12-26T10:00:00.000Z";

    await repo.saveTheoryOverride({
      topicId: "topic-1",
      baseVersion: 1,
      personalNotes: "Keep invariants explicit",
      personalPitfalls: "Empty array",
      personalJavaNotes: "Use primitive int[]",
      updatedAt: now,
    });
    expect(await repo.getTheoryOverrides()).toHaveLength(1);

    await repo.saveTheoryTimeRecord({
      topicId: "topic-1",
      totalActiveSeconds: 120,
      intervals: [{ startMs: 1000, endMs: 121000 }],
      updatedAt: now,
    });
    expect((await repo.getTheoryTimeRecords())[0].totalActiveSeconds).toBe(120);

    await repo.saveTemplateOverride({
      id: "tpl-binary-search-lower",
      code: "class BS {}",
      revision: 2,
      updatedAt: now,
    });
    await repo.saveTemplateVersion({
      id: "tv-1",
      templateId: "tpl-binary-search-lower",
      revision: 1,
      code: "class BSOld {}",
      createdAt: now,
    });
    expect(await repo.getTemplateOverrides()).toHaveLength(1);
    expect(await repo.getTemplateVersions("tpl-binary-search-lower")).toHaveLength(1);
    await repo.deleteTemplateOverride("tpl-binary-search-lower");
    expect(await repo.getTemplateOverrides()).toHaveLength(0);

    await repo.savePattern({
      id: "pat-1",
      name: "Two Pointers",
      summary: "Converging scan",
      recognitionCues: ["sorted pair"],
      topicIds: ["topic-5"],
      questionIds: ["q-1", "q-2"],
      templateIds: ["tpl-two-pointers-converge"],
      mistakeTags: ["edge cases"],
      createdAt: now,
      updatedAt: now,
    });
    expect(await repo.getPatterns()).toHaveLength(1);
    await repo.deletePattern("pat-1");
    expect(await repo.getPatterns()).toHaveLength(0);

    await repo.saveLearningResource({
      id: "res-1",
      title: "Valid Doc",
      url: "https://docs.oracle.com",
      type: "documentation",
      timestamps: [],
      annotation: "API reference",
      favorite: true,
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
    await repo.saveLearningResource({
      id: "res-bad",
      title: "Unsafe",
      url: "javascript:alert(1)",
      type: "article",
      timestamps: [],
      annotation: "",
      favorite: false,
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
    expect((await repo.getLearningResources()).map((r) => r.id)).toEqual(["res-1"]);

    await repo.saveFlashcardSchedule({
      id: "fc:n-1:approach",
      noteId: "n-1",
      kind: "approach",
      intervalDays: 4,
      streak: 1,
      lapses: 0,
      lastRating: "remembered",
      lastReviewedAt: now,
      dueAt: "2026-12-30T10:00:00.000Z",
      updatedAt: now,
    });
    await repo.saveFlashcardReview({
      id: "rev-1",
      cardId: "fc:n-1:approach",
      noteId: "n-1",
      rating: "remembered",
      previousIntervalDays: 0,
      nextIntervalDays: 4,
      reviewedAt: now,
    });
    expect(await repo.getFlashcardSchedules()).toHaveLength(1);
    expect(await repo.getFlashcardReviews()).toHaveLength(1);
  });
});
