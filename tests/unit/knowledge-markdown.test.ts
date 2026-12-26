import { describe, expect, it } from "vitest";
import {
  extractWikilinks,
  parseMarkdownBlocks,
  serializeMarkdownBlocks,
  createHistoryStack,
  pushHistory,
  undoHistory,
  redoHistory,
  SLASH_COMMANDS,
  getActiveSlashQuery,
  getActiveWikilinkQuery,
} from "@/lib/knowledge/markdown";

describe("knowledge markdown round-trip", () => {
  it("preserves headings, paragraphs, lists, tasks, quotes, callouts, details, tables, math, code, media and diagram blocks", () => {
    const sample = [
      "# Heading One",
      "",
      "Some **bold** and *italic* text with `code` and [[lc-1|Two Sum]].",
      "",
      "- Alpha",
      "- Beta",
      "",
      "1. First",
      "2. Second",
      "",
      "- [x] Checked task",
      "- [ ] Open task",
      "",
      "> A blockquote line",
      "",
      "> [!TIP]",
      "> Use a hash map for O(1) lookup.",
      "",
      "<details>",
      "<summary>Hint</summary>",
      "Store complements as you iterate.",
      "</details>",
      "",
      "| Approach | Time | Space |",
      "| --- | --- | --- |",
      "| Brute force | O(n^2) | O(1) |",
      "| Hash map | O(n) | O(n) |",
      "",
      "$$",
      "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}",
      "$$",
      "",
      "```java",
      "int x = 1;",
      "```",
      "",
      "![Array diagram](https://example.com/array.png)",
      "",
      "```mermaid",
      "graph LR; A-->B;",
      "```",
      "",
      "---",
    ].join("\n");

    const blocks = parseMarkdownBlocks(sample);
    const serialized = serializeMarkdownBlocks(blocks);
    const reparsed = parseMarkdownBlocks(serialized);

    expect(reparsed).toEqual(blocks);
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
      "taskList",
      "quote",
      "callout",
      "details",
      "table",
      "math",
      "code",
      "media",
      "diagram",
      "divider",
    ]);
  });

  it("extracts unique wikilinks with optional display labels", () => {
    const md = "See [[lc-1|Two Sum]], [[topic-arrays]], and again [[lc-1]]. Also [[My Note]].";
    expect(extractWikilinks(md)).toEqual([
      { raw: "[[lc-1|Two Sum]]", target: "lc-1", label: "Two Sum" },
      { raw: "[[topic-arrays]]", target: "topic-arrays", label: "topic-arrays" },
      { raw: "[[My Note]]", target: "My Note", label: "My Note" },
    ]);
  });

  it("supports undo and redo history without losing content", () => {
    let stack = createHistoryStack("initial");
    stack = pushHistory(stack, "second");
    stack = pushHistory(stack, "third");

    const undone1 = undoHistory(stack);
    expect(undone1.present).toBe("second");
    const undone2 = undoHistory(undone1);
    expect(undone2.present).toBe("initial");
    const redone = redoHistory(undone2);
    expect(redone.present).toBe("second");
    const branched = pushHistory(redone, "branch");
    expect(branched.future).toEqual([]);
    expect(branched.present).toBe("branch");
  });

  it("detects active slash command and wikilink queries at cursor", () => {
    expect(SLASH_COMMANDS.length).toBeGreaterThanOrEqual(10);
    expect(getActiveSlashQuery("/cod", 4)).toEqual({ query: "cod", start: 0, end: 4 });
    expect(getActiveSlashQuery("hello\n/tab", 10)).toEqual({ query: "tab", start: 6, end: 10 });
    expect(getActiveSlashQuery("path/to/file", 12)).toBeNull();

    expect(getActiveWikilinkQuery("link [[two", 10)).toEqual({ query: "two", start: 5, end: 10 });
    expect(getActiveWikilinkQuery("done [[lc-1]] ok", 16)).toBeNull();
  });
});
