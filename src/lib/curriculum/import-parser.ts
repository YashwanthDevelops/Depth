import type { Difficulty, PracticeQuestion } from "@/lib/curriculum/types";
import type {
  CurriculumOverlay,
  PlacementOption,
  QuestionPlatform,
} from "./overlay-types";

export type ImportFormat = "auto" | "urls" | "csv" | "json" | "markdown";

export interface UrlSuggestion {
  valid: boolean;
  platform: QuestionPlatform;
  externalId: string;
  leetcodeId?: number;
  title: string;
  url: string;
  error?: string;
}

export interface ImportPreviewRow {
  rowId: string;
  url: string;
  title: string;
  platform: QuestionPlatform;
  externalId: string;
  leetcodeId?: number;
  difficulty: Difficulty | "";
  topicId?: string;
  subtopicId?: string;
  tags: string[];
  isDuplicate: boolean;
  duplicateOfId?: string;
  missingFields: string[];
  validationErrors: string[];
  include: boolean;
}

function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function normalizeUrlForComparison(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const pathname = parsed.pathname.replace(/\/description\/?$/i, "").replace(/\/+$/, "");
    return `${parsed.hostname.replace(/^www\./, "").toLowerCase()}${pathname.toLowerCase()}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function suggestMetadataFromUrl(rawUrl: string): UrlSuggestion {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      platform: "other",
      externalId: "",
      title: "",
      url: "",
      error: "URL is required.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      platform: "other",
      externalId: "",
      title: "",
      url: trimmed,
      error: "Enter a valid http:// or https:// URL.",
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      valid: false,
      platform: "other",
      externalId: "",
      title: "",
      url: trimmed,
      error: "Only http:// and https:// URLs are allowed.",
    };
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const segments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.toLowerCase() !== "description");

  if (host === "leetcode.com" || host.endsWith(".leetcode.com")) {
    const problemsIdx = segments.findIndex((s) => s.toLowerCase() === "problems");
    const slug = problemsIdx >= 0 ? segments[problemsIdx + 1] : segments[segments.length - 1];
    const cleanSlug = (slug || "custom-problem").toLowerCase();
    return {
      valid: true,
      platform: "leetcode",
      externalId: cleanSlug,
      title: titleCaseSlug(cleanSlug),
      url: parsed.toString(),
    };
  }

  const rawId = segments.slice(-2).join("-") || host;
  const lastSeg = segments[segments.length - 1] || host;
  return {
    valid: true,
    platform: "other",
    externalId: rawId.toLowerCase().replace(/[^a-z0-9-_]+/g, "-"),
    title: titleCaseSlug(lastSeg),
    url: parsed.toString(),
  };
}

function normalizeDifficulty(raw: string | undefined): Difficulty | "" {
  if (!raw) return "";
  const lower = raw.trim().toLowerCase();
  if (lower === "easy") return "Easy";
  if (lower === "medium" || lower === "med") return "Medium";
  if (lower === "hard") return "Hard";
  return "";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function detectFormat(raw: string): Exclude<ImportFormat, "auto"> {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (/^\s*[-*]\s+\[.+?\]\(https?:\/\//m.test(trimmed)) return "markdown";
  const firstLine = trimmed.split(/\r?\n/)[0] ?? "";
  if (firstLine.includes(",") && /url|title|difficulty/i.test(firstLine)) return "csv";
  if (firstLine.split(",").length >= 2 && /https?:\/\//i.test(trimmed)) return "csv";
  return "urls";
}

function makeRow(
  idx: number,
  partial: {
    url: string;
    title?: string;
    difficulty?: Difficulty | "";
    topicId?: string;
    subtopicId?: string;
    tags?: string[];
  },
): ImportPreviewRow {
  const suggestion = suggestMetadataFromUrl(partial.url);
  const title = partial.title?.trim() || suggestion.title;
  const difficulty = partial.difficulty ?? "";
  const missingFields: string[] = [];
  const validationErrors: string[] = [];
  if (!suggestion.valid && suggestion.error) validationErrors.push(suggestion.error);
  if (!title) missingFields.push("title");
  if (!difficulty) missingFields.push("difficulty");

  return {
    rowId: `import-row-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    url: partial.url.trim(),
    title,
    platform: suggestion.platform,
    externalId: suggestion.externalId,
    ...(suggestion.leetcodeId !== undefined ? { leetcodeId: suggestion.leetcodeId } : {}),
    difficulty,
    ...(partial.topicId ? { topicId: partial.topicId } : {}),
    ...(partial.subtopicId ? { subtopicId: partial.subtopicId } : {}),
    tags: partial.tags ?? [],
    isDuplicate: false,
    missingFields,
    validationErrors,
    include: validationErrors.length === 0,
  };
}

export function parseBulkImport(raw: string, format: ImportFormat = "auto"): ImportPreviewRow[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const resolved = format === "auto" ? detectFormat(trimmed) : format;
  const rows: ImportPreviewRow[] = [];

  if (resolved === "json") {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { questions?: unknown }).questions)
          ? (parsed as { questions: unknown[] }).questions
          : [];
      list.forEach((item, idx) => {
        if (!item || typeof item !== "object") return;
        const obj = item as Record<string, unknown>;
        const url = typeof obj.url === "string" ? obj.url : "";
        const tags = Array.isArray(obj.tags)
          ? obj.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0).map((t) => t.trim())
          : [];
        rows.push(
          makeRow(idx, {
            url,
            title: typeof obj.title === "string" ? obj.title : undefined,
            difficulty: normalizeDifficulty(typeof obj.difficulty === "string" ? obj.difficulty : undefined),
            topicId: typeof obj.topicId === "string" ? obj.topicId : undefined,
            subtopicId: typeof obj.subtopicId === "string" ? obj.subtopicId : undefined,
            tags,
          }),
        );
      });
    } catch {
      return [
        {
          rowId: "import-json-error",
          url: "",
          title: "",
          platform: "other",
          externalId: "",
          difficulty: "",
          tags: [],
          isDuplicate: false,
          missingFields: [],
          validationErrors: ["Invalid JSON syntax."],
          include: false,
        },
      ];
    }
    return rows;
  }

  if (resolved === "csv") {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];
    const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
    const hasHeader = firstCols.some((c) => c === "url" || c === "title" || c === "difficulty");
    const header = hasHeader ? firstCols : ["title", "url", "difficulty", "tags"];
    const startIdx = hasHeader ? 1 : 0;

    const colIdx = (name: string) => header.indexOf(name);
    for (let i = startIdx; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      const url = cols[colIdx("url")] ?? "";
      const title = colIdx("title") >= 0 ? cols[colIdx("title")] : undefined;
      const diff = colIdx("difficulty") >= 0 ? cols[colIdx("difficulty")] : undefined;
      const topicId = colIdx("topic") >= 0 ? cols[colIdx("topic")] : undefined;
      const subtopicId = colIdx("subtopic") >= 0 ? cols[colIdx("subtopic")] : undefined;
      const rawTags = colIdx("tags") >= 0 ? cols[colIdx("tags")] : "";
      const tags = rawTags
        ? rawTags.split(/[;|]/).map((t) => t.trim()).filter(Boolean)
        : [];
      rows.push(
        makeRow(i - startIdx, {
          url,
          title,
          difficulty: normalizeDifficulty(diff),
          topicId: topicId || undefined,
          subtopicId: subtopicId || undefined,
          tags,
        }),
      );
    }
    return rows;
  }

  if (resolved === "markdown") {
    const lines = trimmed.split(/\r?\n/);
    const regex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(?:\s*(?:[-–—|]|\()\s*(Easy|Medium|Hard)\)?)?/i;
    let idx = 0;
    for (const line of lines) {
      const match = line.match(regex);
      if (!match) continue;
      rows.push(
        makeRow(idx++, {
          title: match[1].trim(),
          url: match[2].trim(),
          difficulty: normalizeDifficulty(match[3]),
        }),
      );
    }
    return rows;
  }

  // Default: URLs (one per line)
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.forEach((line, idx) => {
    rows.push(makeRow(idx, { url: line }));
  });
  return rows;
}

export function reconcileImportRows(
  rows: readonly ImportPreviewRow[],
  existingQuestions: readonly PracticeQuestion[],
): ImportPreviewRow[] {
  const existingByUrl = new Map<string, string>();
  const existingIds = new Set<string>();
  for (const q of existingQuestions) {
    existingByUrl.set(normalizeUrlForComparison(q.url), q.id);
    existingIds.add(q.id);
  }

  const seenBatchUrls = new Map<string, string>();
  return rows.map((row) => {
    const normUrl = row.url ? normalizeUrlForComparison(row.url) : "";
    let isDuplicate = false;
    let duplicateOfId: string | undefined;

    if (normUrl) {
      const existingMatch = existingByUrl.get(normUrl);
      if (existingMatch) {
        isDuplicate = true;
        duplicateOfId = existingMatch;
      } else if (seenBatchUrls.has(normUrl)) {
        isDuplicate = true;
        duplicateOfId = seenBatchUrls.get(normUrl);
      } else {
        seenBatchUrls.set(normUrl, row.rowId);
      }
    }

    const missingFields: string[] = [];
    if (!row.title.trim()) missingFields.push("title");
    if (!row.difficulty) missingFields.push("difficulty");

    return {
      ...row,
      isDuplicate,
      duplicateOfId,
      missingFields,
      include: !isDuplicate && row.validationErrors.length === 0,
    };
  });
}

export interface ApplyImportOptions {
  placement: PlacementOption;
  bulkTopicId?: string;
  bulkSubtopicId?: string;
  existingSubtopicQuestionIds?: readonly string[];
  skipDuplicates?: boolean;
  nowIso?: string;
}

export function applyImportRowsToOverlay(
  overlay: CurriculumOverlay,
  rows: readonly ImportPreviewRow[],
  options: ApplyImportOptions,
): CurriculumOverlay {
  const nextQuestions = { ...overlay.questions };
  const nextOrder = { ...overlay.questionOrderBySubtopic };
  const nowIso = options.nowIso ?? new Date().toISOString();

  for (const row of rows) {
    if (!row.include) continue;
    if (options.skipDuplicates !== false && row.isDuplicate) continue;
    if (row.validationErrors.length > 0) continue;

    const baseId = `ext-${row.platform}-${row.externalId || "item"}`
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-");
    let id = baseId;
    let counter = 2;
    while (nextQuestions[id]) {
      id = `${baseId}-${counter++}`;
    }

    const topicId = row.topicId || options.bulkTopicId;
    const subtopicId =
      row.subtopicId || options.placement.targetSubtopicId || options.bulkSubtopicId;

    nextQuestions[id] = {
      id,
      isCustom: true,
      platform: row.platform,
      externalId: row.externalId,
      ...(row.leetcodeId !== undefined ? { leetcodeId: row.leetcodeId } : {}),
      title: row.title.trim() || row.externalId || id,
      url: row.url.trim(),
      difficulty: row.difficulty || "Medium",
      ...(topicId ? { primaryTopicId: topicId } : {}),
      ...(subtopicId ? { primarySubtopicId: subtopicId } : {}),
      ...(row.tags.length > 0 ? { tags: [...row.tags] } : {}),
      excludedFromPlan: options.placement.kind === "excluded_from_plan",
      addedAt: nowIso,
    };

    if (subtopicId && options.placement.kind === "after_item" && options.placement.afterQuestionId) {
      const baseList =
        nextOrder[subtopicId] && nextOrder[subtopicId].length > 0
          ? [...nextOrder[subtopicId]]
          : [...(options.existingSubtopicQuestionIds ?? [])];
      const idx = baseList.indexOf(options.placement.afterQuestionId);
      if (idx >= 0) baseList.splice(idx + 1, 0, id);
      else baseList.push(id);
      nextOrder[subtopicId] = baseList;
    }
  }

  return {
    ...overlay,
    updatedAt: nowIso,
    questionOrderBySubtopic: nextOrder,
    questions: nextQuestions,
  };
}
