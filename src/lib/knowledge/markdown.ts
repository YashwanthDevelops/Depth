export type CalloutKind = "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION";

export type MarkdownBlock =
  | { id: string; type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "bulletList"; items: string[] }
  | { id: string; type: "orderedList"; items: string[] }
  | { id: string; type: "taskList"; items: { checked: boolean; text: string }[] }
  | { id: string; type: "quote"; text: string }
  | { id: string; type: "callout"; kind: CalloutKind; text: string }
  | { id: string; type: "details"; summary: string; body: string }
  | { id: string; type: "table"; headers: string[]; rows: string[][] }
  | { id: string; type: "math"; content: string }
  | { id: string; type: "code"; language: string; content: string }
  | { id: string; type: "media"; alt: string; url: string }
  | { id: string; type: "diagram"; language: string; content: string }
  | { id: string; type: "divider" };

export interface ParsedWikilink {
  raw: string;
  target: string;
  label: string;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: readonly string[];
  snippet: string;
}

export const SLASH_COMMANDS: readonly SlashCommandItem[] = [
  { id: "heading", label: "Heading", description: "Section heading (##)", keywords: ["h2", "title", "heading"], snippet: "## Section title" },
  { id: "bullet", label: "Bullet list", description: "Unordered list items", keywords: ["list", "ul", "bullet"], snippet: "- First point\n- Second point" },
  { id: "ordered", label: "Numbered list", description: "Ordered step list", keywords: ["ol", "number", "steps"], snippet: "1. Step one\n2. Step two" },
  { id: "task", label: "Task list", description: "Interactive checklist", keywords: ["todo", "checkbox", "task"], snippet: "- [ ] First task\n- [ ] Second task" },
  { id: "quote", label: "Quote", description: "Blockquote", keywords: ["quote", "blockquote"], snippet: "> Key insight" },
  { id: "callout", label: "Callout", description: "Highlighted note or tip", keywords: ["note", "tip", "warning", "callout"], snippet: "> [!TIP]\n> Remember the invariant." },
  { id: "details", label: "Collapsible section", description: "Expandable hint or proof", keywords: ["details", "collapse", "toggle", "hint"], snippet: "<details>\n<summary>Hint</summary>\nWrite hidden details here.\n</details>" },
  { id: "table", label: "Table", description: "Comparison table", keywords: ["table", "grid", "compare"], snippet: "| Approach | Time | Space |\n| --- | --- | --- |\n| Brute force | O(n^2) | O(1) |\n| Optimal | O(n) | O(n) |" },
  { id: "math", label: "Math block", description: "LaTeX formula block", keywords: ["math", "latex", "formula"], snippet: "$$\nT(n) = O(n \\log n)\n$$" },
  { id: "code", label: "Java code block", description: "Fenced Java code", keywords: ["code", "java", "snippet"], snippet: "```java\nclass Solution {\n    \n}\n```" },
  { id: "media", label: "Media / Image", description: "Embedded image with alt text", keywords: ["image", "media", "picture", "img"], snippet: "![Diagram](https://example.com/image.png)" },
  { id: "diagram", label: "Diagram block", description: "Mermaid / flowchart block", keywords: ["diagram", "mermaid", "chart", "graph"], snippet: "```mermaid\ngraph LR\n  A[Start] --> B[End]\n```" },
  { id: "divider", label: "Divider", description: "Horizontal rule", keywords: ["hr", "divider", "line"], snippet: "---" },
] as const;

const DIAGRAM_LANGUAGES = new Set(["mermaid", "diagram", "flowchart"]);
const CALLOUT_HEADER_RE = /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i;
const MEDIA_RE = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/;
const WIKILINK_RE = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let seq = 0;
  const nextId = () => `b-${++seq}`;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ id: nextId(), type: "divider" });
      i += 1;
      continue;
    }

    // Fenced code or diagram block
    const fenceMatch = /^```(\w*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = (fenceMatch[1] || "text").toLowerCase();
      const contentLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        contentLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const content = contentLines.join("\n");
      if (DIAGRAM_LANGUAGES.has(lang)) {
        blocks.push({ id: nextId(), type: "diagram", language: lang, content });
      } else {
        blocks.push({ id: nextId(), type: "code", language: lang, content });
      }
      continue;
    }

    // Math block $$...$$
    if (trimmed === "$$") {
      const contentLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== "$$") {
        contentLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ id: nextId(), type: "math", content: contentLines.join("\n") });
      continue;
    }
    if (trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4) {
      blocks.push({ id: nextId(), type: "math", content: trimmed.slice(2, -2).trim() });
      i += 1;
      continue;
    }

    // Details / collapsible section
    if (/^<details>\s*$/i.test(trimmed)) {
      i += 1;
      let summary = "Details";
      if (i < lines.length) {
        const sumMatch = /^<summary>(.*)<\/summary>\s*$/i.exec(lines[i].trim());
        if (sumMatch) {
          summary = sumMatch[1];
          i += 1;
        }
      }
      const bodyLines: string[] = [];
      while (i < lines.length && !/^<\/details>\s*$/i.test(lines[i].trim())) {
        bodyLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ id: nextId(), type: "details", summary, body: bodyLines.join("\n") });
      continue;
    }

    // Media image block
    const mediaMatch = MEDIA_RE.exec(trimmed);
    if (mediaMatch) {
      blocks.push({ id: nextId(), type: "media", alt: mediaMatch[1], url: mediaMatch[2].trim() });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      blocks.push({ id: nextId(), type: "heading", level, text: headingMatch[2] });
      i += 1;
      continue;
    }

    // Callout or Quote
    const calloutMatch = CALLOUT_HEADER_RE.exec(trimmed);
    if (calloutMatch) {
      const kind = calloutMatch[1].toUpperCase() as CalloutKind;
      const bodyLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        bodyLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push({ id: nextId(), type: "callout", kind, text: bodyLines.join("\n") });
      continue;
    }
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push({ id: nextId(), type: "quote", text: quoteLines.join("\n") });
      continue;
    }

    // Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      lines[i + 1].includes("|") &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim().length > 0) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ id: nextId(), type: "table", headers, rows });
      continue;
    }

    // Task list
    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items: { checked: boolean; text: string }[] = [];
      while (i < lines.length) {
        const m = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push({ checked: m[1].toLowerCase() === "x", text: m[2] });
        i += 1;
      }
      blocks.push({ id: nextId(), type: "taskList", items });
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*[-*]\s+(.*)$/.exec(lines[i]);
        if (!m || /^\[[ xX]\]\s+/.test(m[1])) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ id: nextId(), type: "bulletList", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*\d+\.\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ id: nextId(), type: "orderedList", items });
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      const nt = next.trim();
      if (
        !nt ||
        /^#{1,4}\s+/.test(next) ||
        /^```/.test(nt) ||
        nt === "$$" ||
        /^<details>\s*$/i.test(nt) ||
        MEDIA_RE.test(nt) ||
        nt.startsWith(">") ||
        /^[-*]\s+/.test(nt) ||
        /^\d+\.\s+/.test(nt) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nt)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ id: nextId(), type: "paragraph", text: paraLines.join("\n") });
  }

  return blocks;
}

export function serializeMarkdownBlocks(blocks: readonly MarkdownBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `${"#".repeat(block.level)} ${block.text}`;
        case "paragraph":
          return block.text;
        case "bulletList":
          return block.items.map((item) => `- ${item}`).join("\n");
        case "orderedList":
          return block.items.map((item, idx) => `${idx + 1}. ${item}`).join("\n");
        case "taskList":
          return block.items.map((item) => `- [${item.checked ? "x" : " "}] ${item.text}`).join("\n");
        case "quote":
          return block.text.split("\n").map((l) => `> ${l}`).join("\n");
        case "callout":
          return [`> [!${block.kind}]`, ...block.text.split("\n").map((l) => `> ${l}`)].join("\n");
        case "details":
          return `<details>\n<summary>${block.summary}</summary>\n${block.body}\n</details>`;
        case "table": {
          const header = `| ${block.headers.join(" | ")} |`;
          const sep = `| ${block.headers.map(() => "---").join(" | ")} |`;
          const rows = block.rows.map((r) => `| ${r.join(" | ")} |`);
          return [header, sep, ...rows].join("\n");
        }
        case "math":
          return `$$\n${block.content}\n$$`;
        case "code":
          return `\`\`\`${block.language}\n${block.content}\n\`\`\``;
        case "media":
          return `![${block.alt}](${block.url})`;
        case "diagram":
          return `\`\`\`${block.language}\n${block.content}\n\`\`\``;
        case "divider":
          return "---";
      }
    })
    .join("\n\n");
}

export function extractWikilinks(text: string): ParsedWikilink[] {
  const results: ParsedWikilink[] = [];
  const seen = new Set<string>();
  WIKILINK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WIKILINK_RE.exec(text)) !== null) {
    const target = match[1].trim();
    if (!target || seen.has(target)) continue;
    seen.add(target);
    results.push({
      raw: match[0],
      target,
      label: match[2]?.trim() || target,
    });
  }
  return results;
}

export interface TextTriggerMatch {
  query: string;
  start: number;
  end: number;
}

export function getActiveSlashQuery(text: string, cursor: number): TextTriggerMatch | null {
  const before = text.slice(0, cursor);
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineBefore = before.slice(lineStart);
  const match = /^\/([a-z0-9_-]*)$/i.exec(lineBefore);
  if (!match) return null;
  return {
    query: match[1].toLowerCase(),
    start: lineStart,
    end: cursor,
  };
}

export function getActiveWikilinkQuery(text: string, cursor: number): TextTriggerMatch | null {
  const before = text.slice(0, cursor);
  const openIdx = before.lastIndexOf("[[");
  if (openIdx === -1) return null;
  const between = before.slice(openIdx + 2);
  if (between.includes("]]") || between.includes("\n")) return null;
  return {
    query: between,
    start: openIdx,
    end: cursor,
  };
}

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SLASH_COMMANDS];
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.keywords.some((k) => k.includes(q)),
  );
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistoryStack<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, limit = 100): HistoryStack<T> {
  if (Object.is(stack.present, next)) return stack;
  const past = [...stack.past, stack.present];
  return {
    past: past.length > limit ? past.slice(past.length - limit) : past,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}

export function wrapSelection(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  prefix: string,
  suffix = prefix,
  placeholder = "text",
): { text: string; start: number; end: number } {
  const selected = text.slice(selectionStart, selectionEnd) || placeholder;
  const inserted = `${prefix}${selected}${suffix}`;
  return {
    text: text.slice(0, selectionStart) + inserted + text.slice(selectionEnd),
    start: selectionStart + prefix.length,
    end: selectionStart + prefix.length + selected.length,
  };
}
