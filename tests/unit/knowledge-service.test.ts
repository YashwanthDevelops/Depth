import { describe, expect, it } from "vitest";
import {
  createNoteFromAttempt,
  createVersionSnapshot,
  restoreNoteFromVersion,
  detectCrossTabConflict,
  computeBacklinks,
  searchKnowledgeBase,
  compareApproaches,
  shouldAutoSnapshot,
  buildNoteMarkdownWithSections,
} from "@/lib/knowledge/knowledge-service";
import { importMarkdownFile, importJavaFile, exportKnowledgeZip, readZipEntries } from "@/lib/knowledge/io";
import type { KnowledgeNote, NoteFolder } from "@/lib/knowledge/types";
import type { PracticeQuestion } from "@/lib/curriculum/types";

const sampleQuestion: PracticeQuestion = {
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
};

describe("knowledge service", () => {
  it("expands a quick session note into a full note without losing attempt context", () => {
    const note = createNoteFromAttempt({
      id: "note-1",
      question: sampleQuestion,
      note: "Store seen values in a HashMap.",
      tags: ["Edge cases", "HashMap"],
      reflection: "Missed duplicate index check at first.",
      sessionId: "sess-1",
      attemptId: "sess-1/lc-1",
      outcome: "independent_with_difficulty",
      nowIso: "2026-12-26T10:00:00.000Z",
    });

    expect(note.scope).toBe("question");
    expect(note.questionId).toBe("lc-1");
    expect(note.topicId).toBe("topic-arrays");
    expect(note.tags).toEqual(["Edge cases", "HashMap"]);
    expect(note.markdown).toContain("Store seen values in a HashMap.");
    expect(note.sections.mistakes).toContain("Missed duplicate index check at first.");
    expect(note.attemptContext).toEqual({
      attemptId: "sess-1/lc-1",
      sessionId: "sess-1",
      outcome: "independent_with_difficulty",
      recordedAt: "2026-12-26T10:00:00.000Z",
      tags: ["Edge cases", "HashMap"],
      reflection: "Missed duplicate index check at first.",
    });
  });

  it("creates snapshots, previews/restores versions as a new revision, and detects cross-tab conflicts", () => {
    const base = createNoteFromAttempt({
      id: "note-2",
      question: sampleQuestion,
      note: "v1 body",
      nowIso: "2026-12-26T10:00:00.000Z",
    });
    const snap1 = createVersionSnapshot(base, {
      id: "ver-1",
      label: "Initial idea",
      automatic: false,
      nowIso: "2026-12-26T10:05:00.000Z",
    });

    const edited: KnowledgeNote = {
      ...base,
      markdown: "v2 body",
      revision: 2,
      updatedAt: "2026-12-26T10:10:00.000Z",
    };

    expect(detectCrossTabConflict(1, edited)).toBe(true);
    expect(detectCrossTabConflict(2, edited)).toBe(false);

    const restored = restoreNoteFromVersion(edited, snap1, "2026-12-26T10:15:00.000Z");
    expect(restored.markdown).toBe("v1 body");
    expect(restored.revision).toBe(3);
    expect(restored.updatedAt).toBe("2026-12-26T10:15:00.000Z");

    expect(shouldAutoSnapshot(base, "2026-12-26T10:05:00.000Z", 120_000)).toBe(true);
  });

  it("computes backlinks and filters concealed blind questions from search", () => {
    const noteA: KnowledgeNote = {
      id: "n-a",
      title: "Two Sum Notes",
      scope: "question",
      questionId: "lc-1",
      topicId: "topic-arrays",
      folderId: null,
      tags: ["hashmap"],
      favorite: true,
      markdown: "Relates to [[lc-217|Contains Duplicate]] and [[n-b]].",
      enabledSections: ["java", "intuition"],
      sections: { java: "Map<Integer, Integer> seen = new HashMap<>();" },
      approaches: [],
      revision: 1,
      createdAt: "2026-12-26T10:00:00.000Z",
      updatedAt: "2026-12-26T10:00:00.000Z",
    };
    const noteB: KnowledgeNote = {
      id: "n-b",
      title: "Hashing Pattern",
      scope: "topic",
      topicId: "topic-arrays",
      folderId: null,
      tags: ["pattern"],
      favorite: false,
      markdown: "See [[lc-1]] and [[n-a]].",
      enabledSections: ["pattern"],
      sections: {},
      approaches: [],
      revision: 1,
      createdAt: "2026-12-26T10:00:00.000Z",
      updatedAt: "2026-12-26T10:00:00.000Z",
    };

    const backlinksToA = computeBacklinks([noteA, noteB], noteA);
    expect(backlinksToA.map((b) => b.sourceNoteId)).toEqual(["n-b"]);

    const visibleSearch = searchKnowledgeBase([noteA, noteB], "hashmap", new Set());
    expect(visibleSearch.notes.map((n) => n.id)).toEqual(["n-a"]);

    const blindSearch = searchKnowledgeBase([noteA, noteB], "hashmap", new Set(["lc-1"]));
    expect(blindSearch.notes).toEqual([]);
  });

  it("compares two approaches including unsuccessful ones", () => {
    const comp = compareApproaches(
      {
        id: "a1",
        title: "Two pointers (unsorted)",
        status: "unsuccessful",
        explanation: "Sorting loses original indices.",
        code: "Arrays.sort(nums);",
        timeComplexity: "O(n log n)",
        spaceComplexity: "O(1)",
        notes: "Would need index pairs.",
        createdAt: "2026-12-26T10:00:00.000Z",
        updatedAt: "2026-12-26T10:00:00.000Z",
      },
      {
        id: "a2",
        title: "HashMap one pass",
        status: "optimal",
        explanation: "Check complement while inserting.",
        code: "map.containsKey(target - x)",
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        notes: "Clean and exact.",
        preferred: true,
        createdAt: "2026-12-26T10:01:00.000Z",
        updatedAt: "2026-12-26T10:01:00.000Z",
      },
    );

    expect(comp.timeDiff).toBe(true);
    expect(comp.spaceDiff).toBe(true);
    expect(comp.codeDiffLines).toBeGreaterThan(0);
  });

  it("imports markdown and java files and exports a folder-preserving ZIP with resolved links", () => {
    const importedMd = importMarkdownFile(
      "two-sum.md",
      "---\ntitle: Two Sum\ntags: [hashmap, easy]\n---\n\nCheck [[lc-1]] for details.\n\n```java\nclass Solution {}\n```",
      "n-md",
      "2026-12-26T10:00:00.000Z",
    );
    expect(importedMd.title).toBe("Two Sum");
    expect(importedMd.tags).toEqual(["hashmap", "easy"]);
    expect(importedMd.sections.java).toContain("class Solution {}");

    const importedJava = importJavaFile(
      "TwoSum.java",
      "class TwoSum { int[] solve(int[] a) { return a; } }",
      "n-java",
      "2026-12-26T10:00:00.000Z",
    );
    expect(importedJava.title).toBe("TwoSum");
    expect(importedJava.sections.java).toContain("class TwoSum");

    const folder: NoteFolder = {
      id: "f-arrays",
      name: "Arrays",
      parentId: null,
      createdAt: "2026-12-26T10:00:00.000Z",
      updatedAt: "2026-12-26T10:00:00.000Z",
    };
    const noteInFolder: KnowledgeNote = {
      ...importedMd,
      id: "n-1",
      folderId: "f-arrays",
      markdown: "See [[n-2|Hashing]].",
    };
    const rootNote: KnowledgeNote = {
      id: "n-2",
      title: "Hashing",
      scope: "topic",
      folderId: null,
      tags: [],
      favorite: false,
      markdown: "Core idea.",
      enabledSections: [],
      sections: {},
      approaches: [],
      revision: 1,
      createdAt: "2026-12-26T10:00:00.000Z",
      updatedAt: "2026-12-26T10:00:00.000Z",
    };

    const zipBytes = exportKnowledgeZip([noteInFolder, rootNote], [folder]);
    const entries = readZipEntries(zipBytes);
    const names = entries.map((e) => e.name);
    expect(names).toContain("Arrays/two-sum.md");
    expect(names).toContain("hashing.md");

    const twoSumContent = entries.find((e) => e.name === "Arrays/two-sum.md")!.content;
    expect(twoSumContent).toContain("[Hashing](../hashing.md)");
    expect(buildNoteMarkdownWithSections(importedMd)).toContain("## Java");
  });
});
