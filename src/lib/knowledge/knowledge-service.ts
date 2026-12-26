import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import { extractWikilinks } from "./markdown";
import {
  DEFAULT_ENABLED_SECTIONS,
  NOTE_SECTIONS,
  type AttemptLinkContext,
  type KnowledgeNote,
  type NoteApproach,
  type NoteSectionKey,
  type NoteVersion,
} from "./types";

export interface BacklinkEntry {
  sourceNoteId: string;
  sourceNoteTitle: string;
  sourceQuestionId?: string;
  sourceTopicId?: string;
  target: string;
  excerpt: string;
}

export interface KnowledgeSearchResult {
  notes: KnowledgeNote[];
  matchedFieldByNoteId: Map<string, "title" | "tag" | "prose" | "code">;
}

export interface ApproachComparison {
  left: NoteApproach;
  right: NoteApproach;
  timeDiff: boolean;
  spaceDiff: boolean;
  statusDiff: boolean;
  codeDiffLines: number;
  leftOnlyLines: number;
  rightOnlyLines: number;
}

export function createBlankNote(input: {
  id: string;
  title?: string;
  scope?: KnowledgeNote["scope"];
  questionId?: string;
  topicId?: string;
  folderId?: string | null;
  tags?: string[];
  enabledSections?: NoteSectionKey[];
  markdown?: string;
  sections?: Partial<Record<NoteSectionKey, string>>;
  nowIso?: string;
}): KnowledgeNote {
  const now = input.nowIso ?? new Date().toISOString();
  const scope = input.scope ?? (input.questionId ? "question" : input.topicId ? "topic" : "general");
  return {
    id: input.id,
    title: input.title?.trim() || "Untitled note",
    scope,
    ...(input.questionId ? { questionId: input.questionId } : {}),
    ...(input.topicId ? { topicId: input.topicId } : {}),
    folderId: input.folderId ?? null,
    tags: input.tags ? Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))) : [],
    favorite: false,
    markdown: input.markdown ?? "",
    enabledSections: input.enabledSections ? [...input.enabledSections] : [...DEFAULT_ENABLED_SECTIONS],
    sections: input.sections ? { ...input.sections } : {},
    approaches: [],
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function createNoteFromAttempt(input: {
  id: string;
  question: PracticeQuestion;
  note?: string;
  tags?: readonly string[];
  reflection?: string;
  sessionId?: string;
  attemptId?: string;
  outcome?: string;
  enabledSections?: NoteSectionKey[];
  existingNote?: KnowledgeNote;
  nowIso?: string;
}): KnowledgeNote {
  const now = input.nowIso ?? new Date().toISOString();
  const cleanTags = Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean)));
  const attemptContext: AttemptLinkContext = {
    ...(input.attemptId ? { attemptId: input.attemptId } : {}),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.outcome ? { outcome: input.outcome } : {}),
    recordedAt: now,
    ...(cleanTags.length ? { tags: cleanTags } : {}),
    ...(input.reflection?.trim() ? { reflection: input.reflection.trim() } : {}),
  };

  if (input.existingNote) {
    const existing = input.existingNote;
    const mergedTags = Array.from(new Set([...existing.tags, ...cleanTags]));
    const appendedMarkdown =
      input.note?.trim() && !existing.markdown.includes(input.note.trim())
        ? [existing.markdown.trim(), input.note.trim()].filter(Boolean).join("\n\n")
        : existing.markdown;
    const existingMistakes = existing.sections.mistakes?.trim() ?? "";
    const mergedMistakes =
      input.reflection?.trim() && !existingMistakes.includes(input.reflection.trim())
        ? [existingMistakes, input.reflection.trim()].filter(Boolean).join("\n\n")
        : existingMistakes;
    const enabledSections = existing.enabledSections.includes("mistakes") || !mergedMistakes
      ? existing.enabledSections
      : [...existing.enabledSections, "mistakes" as NoteSectionKey];

    return {
      ...existing,
      tags: mergedTags,
      markdown: appendedMarkdown,
      enabledSections,
      sections: {
        ...existing.sections,
        ...(mergedMistakes ? { mistakes: mergedMistakes } : {}),
      },
      attemptContext,
      revision: existing.revision + 1,
      updatedAt: now,
    };
  }

  const sections: Partial<Record<NoteSectionKey, string>> = {};
  if (input.reflection?.trim()) {
    sections.mistakes = input.reflection.trim();
  }
  const enabledSections = input.enabledSections ? [...input.enabledSections] : [...DEFAULT_ENABLED_SECTIONS];
  if (sections.mistakes && !enabledSections.includes("mistakes")) {
    enabledSections.push("mistakes");
  }

  return {
    id: input.id,
    title: `${input.question.title}`,
    scope: "question",
    questionId: input.question.id,
    topicId: input.question.topicId,
    folderId: null,
    tags: cleanTags,
    favorite: false,
    markdown: input.note?.trim() ?? "",
    enabledSections,
    sections,
    approaches: [],
    attemptContext,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function createVersionSnapshot(
  note: KnowledgeNote,
  options: { id: string; label?: string; automatic: boolean; nowIso?: string },
): NoteVersion {
  const now = options.nowIso ?? new Date().toISOString();
  return {
    id: options.id,
    noteId: note.id,
    revision: note.revision,
    ...(options.label?.trim() ? { label: options.label.trim() } : {}),
    automatic: options.automatic,
    title: note.title,
    markdown: note.markdown,
    sections: { ...note.sections },
    approaches: note.approaches.map((a) => ({ ...a })),
    ...(note.preferredApproachId ? { preferredApproachId: note.preferredApproachId } : {}),
    tags: [...note.tags],
    createdAt: now,
  };
}

export function shouldAutoSnapshot(
  note: KnowledgeNote,
  nowIso: string,
  intervalMs: number,
): boolean {
  const last = note.lastSnapshotAt ? Date.parse(note.lastSnapshotAt) : Date.parse(note.createdAt);
  const now = Date.parse(nowIso);
  if (Number.isNaN(last) || Number.isNaN(now)) return false;
  return now - last >= intervalMs;
}

export function restoreNoteFromVersion(
  current: KnowledgeNote,
  version: NoteVersion,
  nowIso: string = new Date().toISOString(),
): KnowledgeNote {
  return {
    ...current,
    title: version.title,
    markdown: version.markdown,
    sections: { ...version.sections },
    approaches: version.approaches.map((a) => ({ ...a })),
    ...(version.preferredApproachId
      ? { preferredApproachId: version.preferredApproachId }
      : { preferredApproachId: undefined }),
    tags: [...version.tags],
    revision: current.revision + 1,
    updatedAt: nowIso,
  };
}

export function detectCrossTabConflict(
  baseRevision: number,
  storedNote: KnowledgeNote | null | undefined,
): boolean {
  if (!storedNote) return false;
  return storedNote.revision > baseRevision;
}

export function getAllNoteTextForLinks(note: KnowledgeNote): string {
  const parts = [note.markdown];
  for (const val of Object.values(note.sections)) {
    if (val) parts.push(val);
  }
  for (const app of note.approaches) {
    parts.push(app.explanation, app.notes);
  }
  return parts.join("\n");
}

function getTargetAliases(note: KnowledgeNote): Set<string> {
  const aliases = new Set<string>();
  aliases.add(note.id.toLowerCase());
  aliases.add(note.title.trim().toLowerCase());
  if (note.questionId) aliases.add(note.questionId.toLowerCase());
  if (note.scope === "topic" && note.topicId) aliases.add(note.topicId.toLowerCase());
  return aliases;
}

export function computeBacklinks(
  allNotes: readonly KnowledgeNote[],
  targetNote: KnowledgeNote,
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): BacklinkEntry[] {
  const aliases = getTargetAliases(targetNote);
  const backlinks: BacklinkEntry[] = [];

  for (const source of allNotes) {
    if (source.id === targetNote.id) continue;
    if (source.questionId && concealedQuestionIds.has(source.questionId)) continue;
    const text = getAllNoteTextForLinks(source);
    const links = extractWikilinks(text);
    const matched = links.find((l) => aliases.has(l.target.toLowerCase()));
    if (matched) {
      const idx = text.indexOf(matched.raw);
      const start = Math.max(0, idx - 32);
      const end = Math.min(text.length, idx + matched.raw.length + 48);
      const excerpt = text.slice(start, end).replace(/\s+/g, " ").trim();
      backlinks.push({
        sourceNoteId: source.id,
        sourceNoteTitle: source.title,
        ...(source.questionId ? { sourceQuestionId: source.questionId } : {}),
        ...(source.topicId ? { sourceTopicId: source.topicId } : {}),
        target: matched.target,
        excerpt,
      });
    }
  }
  return backlinks;
}

export function searchKnowledgeBase(
  notes: readonly KnowledgeNote[],
  rawQuery: string,
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): KnowledgeSearchResult {
  const q = rawQuery.trim().toLowerCase();
  const visibleNotes = notes.filter(
    (n) => !n.questionId || !concealedQuestionIds.has(n.questionId),
  );
  const matchedFieldByNoteId = new Map<string, "title" | "tag" | "prose" | "code">();

  if (!q) {
    return { notes: visibleNotes, matchedFieldByNoteId };
  }

  const matches: Array<{ note: KnowledgeNote; score: number }> = [];
  for (const note of visibleNotes) {
    const titleLower = note.title.toLowerCase();
    const tagsText = note.tags.join(" ").toLowerCase();
    const proseText = [
      note.markdown,
      ...Object.entries(note.sections)
        .filter(([k]) => k !== "java")
        .map(([, v]) => v ?? ""),
      ...note.approaches.map((a) => `${a.title} ${a.explanation} ${a.notes}`),
    ]
      .join("\n")
      .toLowerCase();
    const codeText = [
      note.sections.java ?? "",
      ...note.approaches.map((a) => a.code),
    ]
      .join("\n")
      .toLowerCase();

    let score = 0;
    let field: "title" | "tag" | "prose" | "code" = "prose";

    if (titleLower.includes(q)) {
      score = titleLower === q ? 100 : titleLower.startsWith(q) ? 85 : 70;
      field = "title";
    } else if (tagsText.includes(q)) {
      score = 60;
      field = "tag";
    } else if (proseText.includes(q)) {
      score = 45;
      field = "prose";
    } else if (codeText.includes(q)) {
      score = 35;
      field = "code";
    } else if (note.questionId?.toLowerCase().includes(q) || note.topicId?.toLowerCase().includes(q)) {
      score = 30;
      field = "title";
    }

    if (score > 0) {
      matchedFieldByNoteId.set(note.id, field);
      matches.push({ note, score });
    }
  }

  matches.sort(
    (a, b) => b.score - a.score || Date.parse(b.note.updatedAt) - Date.parse(a.note.updatedAt),
  );
  return {
    notes: matches.map((m) => m.note),
    matchedFieldByNoteId,
  };
}

export function compareApproaches(left: NoteApproach, right: NoteApproach): ApproachComparison {
  const leftLines = left.code.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd());
  const rightLines = right.code.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd());
  const leftSet = new Set(leftLines.filter((l) => l.trim().length > 0));
  const rightSet = new Set(rightLines.filter((l) => l.trim().length > 0));

  let leftOnlyLines = 0;
  for (const line of leftLines) {
    if (line.trim() && !rightSet.has(line)) leftOnlyLines += 1;
  }
  let rightOnlyLines = 0;
  for (const line of rightLines) {
    if (line.trim() && !leftSet.has(line)) rightOnlyLines += 1;
  }

  return {
    left,
    right,
    timeDiff: left.timeComplexity.trim() !== right.timeComplexity.trim(),
    spaceDiff: left.spaceComplexity.trim() !== right.spaceComplexity.trim(),
    statusDiff: left.status !== right.status,
    codeDiffLines: leftOnlyLines + rightOnlyLines,
    leftOnlyLines,
    rightOnlyLines,
  };
}

export function buildNoteMarkdownWithSections(note: KnowledgeNote): string {
  const parts: string[] = [];
  parts.push(`---\ntitle: ${note.title}`);
  if (note.tags.length > 0) parts.push(`tags: [${note.tags.join(", ")}]`);
  if (note.questionId) parts.push(`questionId: ${note.questionId}`);
  if (note.topicId) parts.push(`topicId: ${note.topicId}`);
  parts.push("---");
  parts.push("");
  if (note.markdown.trim()) {
    parts.push(note.markdown.trim());
    parts.push("");
  }
  for (const meta of NOTE_SECTIONS) {
    const content = note.sections[meta.key]?.trim();
    if (!content) continue;
    parts.push(`## ${meta.label}`);
    if (meta.isCode) {
      parts.push(`\`\`\`java\n${content}\n\`\`\``);
    } else {
      parts.push(content);
    }
    parts.push("");
  }
  if (note.approaches.length > 0) {
    parts.push("## Approaches");
    for (const app of note.approaches) {
      const pref = app.preferred || note.preferredApproachId === app.id ? " (Preferred)" : "";
      parts.push(`### ${app.title} [${app.status}]${pref}`);
      if (app.timeComplexity || app.spaceComplexity) {
        parts.push(`- Time: ${app.timeComplexity || "—"} | Space: ${app.spaceComplexity || "—"}`);
      }
      if (app.explanation.trim()) parts.push(app.explanation.trim());
      if (app.code.trim()) parts.push(`\`\`\`java\n${app.code.trim()}\n\`\`\``);
      if (app.notes.trim()) parts.push(`> ${app.notes.trim()}`);
      parts.push("");
    }
  }
  return parts.join("\n").trim() + "\n";
}

export interface WikilinkCandidate {
  id: string;
  label: string;
  subtitle: string;
  kind: "question" | "topic" | "note";
  insertText: string;
}

export function buildWikilinkCandidates(
  query: string,
  notes: readonly KnowledgeNote[],
  questions: readonly PracticeQuestion[],
  topics: readonly TopicDetail[],
  concealedQuestionIds: ReadonlySet<string> = new Set(),
  limit = 12,
): WikilinkCandidate[] {
  const q = query.trim().toLowerCase();
  const candidates: WikilinkCandidate[] = [];

  for (const note of notes) {
    if (note.questionId && concealedQuestionIds.has(note.questionId)) continue;
    if (!q || note.title.toLowerCase().includes(q) || note.id.toLowerCase().includes(q)) {
      candidates.push({
        id: `note:${note.id}`,
        label: note.title,
        subtitle: `Note · ${note.scope}`,
        kind: "note",
        insertText: `[[${note.id}|${note.title}]]`,
      });
    }
  }

  for (const topic of topics) {
    if (!q || topic.title.toLowerCase().includes(q) || topic.id.toLowerCase().includes(q)) {
      candidates.push({
        id: `topic:${topic.id}`,
        label: topic.title,
        subtitle: "Topic",
        kind: "topic",
        insertText: `[[${topic.id}|${topic.title}]]`,
      });
    }
  }

  for (const question of questions) {
    if (concealedQuestionIds.has(question.id)) continue;
    if (
      !q ||
      question.title.toLowerCase().includes(q) ||
      question.id.toLowerCase().includes(q) ||
      String(question.leetcodeId).includes(q)
    ) {
      candidates.push({
        id: `question:${question.id}`,
        label: `${question.title} (LC ${question.leetcodeId})`,
        subtitle: question.topicTitle,
        kind: "question",
        insertText: `[[${question.id}|${question.title}]]`,
      });
    }
    if (candidates.length >= limit * 2) break;
  }

  return candidates.slice(0, limit);
}
