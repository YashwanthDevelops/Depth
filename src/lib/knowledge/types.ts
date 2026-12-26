export type NoteScope = "question" | "topic" | "general";

export type NoteSectionKey =
  | "intuition"
  | "pattern"
  | "approach"
  | "java"
  | "complexity"
  | "edge_cases"
  | "mistakes"
  | "recognition"
  | "alternatives"
  | "related_problems";

export interface NoteSectionMeta {
  key: NoteSectionKey;
  label: string;
  placeholder: string;
  isCode?: boolean;
}

export const NOTE_SECTIONS: readonly NoteSectionMeta[] = [
  { key: "intuition", label: "Intuition", placeholder: "Why does this idea work?" },
  { key: "pattern", label: "Pattern", placeholder: "Core algorithmic pattern or invariant" },
  { key: "approach", label: "Approach", placeholder: "Step-by-step plan before coding" },
  { key: "java", label: "Java", placeholder: "class Solution {\n    \n}", isCode: true },
  { key: "complexity", label: "Complexity", placeholder: "Time: O(...)\nSpace: O(...)" },
  { key: "edge_cases", label: "Edge cases", placeholder: "Empty input, single element, duplicates, overflow..." },
  { key: "mistakes", label: "Mistakes", placeholder: "Traps encountered and how to avoid them" },
  { key: "recognition", label: "Recognition", placeholder: "Cues that signal this pattern in future problems" },
  { key: "alternatives", label: "Alternatives", placeholder: "Other strategies and trade-offs" },
  { key: "related_problems", label: "Related problems", placeholder: "Link with [[lc-1]] or [[topic-arrays]]" },
] as const;

export const VALID_SECTION_KEYS: ReadonlySet<string> = new Set(
  NOTE_SECTIONS.map((s) => s.key),
);

export const DEFAULT_ENABLED_SECTIONS: readonly NoteSectionKey[] = [
  "intuition",
  "pattern",
  "approach",
  "java",
  "complexity",
  "edge_cases",
  "mistakes",
];

export type ApproachStatus = "unsuccessful" | "suboptimal" | "working" | "optimal";

export const APPROACH_STATUS_META: readonly {
  id: ApproachStatus;
  label: string;
}[] = [
  { id: "unsuccessful", label: "Unsuccessful" },
  { id: "suboptimal", label: "Suboptimal" },
  { id: "working", label: "Working" },
  { id: "optimal", label: "Optimal" },
] as const;

const VALID_APPROACH_STATUSES: ReadonlySet<string> = new Set(
  APPROACH_STATUS_META.map((m) => m.id),
);

export interface NoteApproach {
  id: string;
  title: string;
  status: ApproachStatus;
  explanation: string;
  code: string;
  timeComplexity: string;
  spaceComplexity: string;
  notes: string;
  preferred?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttemptLinkContext {
  attemptId?: string;
  sessionId?: string;
  outcome?: string;
  recordedAt?: string;
  tags?: string[];
  reflection?: string;
}

export interface KnowledgeNote {
  id: string;
  title: string;
  scope: NoteScope;
  questionId?: string;
  topicId?: string;
  folderId?: string | null;
  tags: string[];
  favorite: boolean;
  markdown: string;
  enabledSections: NoteSectionKey[];
  sections: Partial<Record<NoteSectionKey, string>>;
  approaches: NoteApproach[];
  preferredApproachId?: string;
  attemptContext?: AttemptLinkContext;
  revision: number;
  createdAt: string;
  updatedAt: string;
  lastSnapshotAt?: string;
}

export interface NoteFolder {
  id: string;
  name: string;
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteVersion {
  id: string;
  noteId: string;
  revision: number;
  label?: string;
  automatic: boolean;
  title: string;
  markdown: string;
  sections: Partial<Record<NoteSectionKey, string>>;
  approaches: NoteApproach[];
  preferredApproachId?: string;
  tags: string[];
  createdAt: string;
}

export interface NoteDraftRecord {
  noteId: string;
  baseRevision: number;
  title: string;
  markdown: string;
  sections: Partial<Record<NoteSectionKey, string>>;
  approaches: NoteApproach[];
  tags: string[];
  savedAt: string;
}

export type EditorMode = "rich" | "markdown";

export interface EditorPreferences {
  defaultMode: EditorMode;
  fontSize: number;
  tabSize: 2 | 4;
  lineNumbers: boolean;
  defaultSections: NoteSectionKey[];
  autosaveDelayMs: number;
  autoSnapshotIntervalMs: number;
  distractionFree: boolean;
  updatedAt: string;
}

export const DEFAULT_EDITOR_PREFERENCES: EditorPreferences = {
  defaultMode: "rich",
  fontSize: 14,
  tabSize: 2,
  lineNumbers: true,
  defaultSections: [...DEFAULT_ENABLED_SECTIONS],
  autosaveDelayMs: 600,
  autoSnapshotIntervalMs: 120_000,
  distractionFree: false,
  updatedAt: new Date(0).toISOString(),
};

export interface MistakeLessonState {
  id: string;
  understood: boolean;
  understoodAt?: string;
  lessonNote?: string;
  updatedAt: string;
}

export interface ManualMistakeEntry {
  id: string;
  category: string;
  observation: string;
  lessonNote?: string;
  questionId?: string;
  topicId?: string;
  understood: boolean;
  understoodAt?: string;
  createdAt: string;
  updatedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

export function sanitizeNoteApproach(value: unknown): NoteApproach | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  if (typeof value.title !== "string") return null;
  const status: ApproachStatus =
    typeof value.status === "string" && VALID_APPROACH_STATUSES.has(value.status)
      ? (value.status as ApproachStatus)
      : "working";
  const now = new Date(0).toISOString();
  return {
    id: value.id,
    title: value.title,
    status,
    explanation: typeof value.explanation === "string" ? value.explanation : "",
    code: typeof value.code === "string" ? value.code : "",
    timeComplexity: typeof value.timeComplexity === "string" ? value.timeComplexity : "",
    spaceComplexity: typeof value.spaceComplexity === "string" ? value.spaceComplexity : "",
    notes: typeof value.notes === "string" ? value.notes : "",
    ...(typeof value.preferred === "boolean" ? { preferred: value.preferred } : {}),
    createdAt: typeof value.createdAt === "string" && !Number.isNaN(Date.parse(value.createdAt))
      ? value.createdAt
      : now,
    updatedAt: typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt))
      ? value.updatedAt
      : now,
  };
}

export function sanitizeNoteSections(value: unknown): Partial<Record<NoteSectionKey, string>> {
  if (!isRecord(value)) return {};
  const out: Partial<Record<NoteSectionKey, string>> = {};
  for (const meta of NOTE_SECTIONS) {
    if (typeof value[meta.key] === "string") {
      out[meta.key] = value[meta.key] as string;
    }
  }
  return out;
}

export function sanitizeEnabledSections(value: unknown): NoteSectionKey[] {
  if (!Array.isArray(value)) return [...DEFAULT_ENABLED_SECTIONS];
  const seen = new Set<NoteSectionKey>();
  const out: NoteSectionKey[] = [];
  for (const item of value) {
    if (typeof item === "string" && VALID_SECTION_KEYS.has(item)) {
      const key = item as NoteSectionKey;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
    }
  }
  return out;
}

function sanitizeAttemptLinkContext(value: unknown): AttemptLinkContext | undefined {
  if (!isRecord(value)) return undefined;
  const ctx: AttemptLinkContext = {};
  if (typeof value.attemptId === "string" && value.attemptId.trim()) ctx.attemptId = value.attemptId;
  if (typeof value.sessionId === "string" && value.sessionId.trim()) ctx.sessionId = value.sessionId;
  if (typeof value.outcome === "string" && value.outcome.trim()) ctx.outcome = value.outcome;
  if (typeof value.recordedAt === "string" && !Number.isNaN(Date.parse(value.recordedAt))) {
    ctx.recordedAt = value.recordedAt;
  }
  const tags = sanitizeStringArray(value.tags);
  if (tags.length) ctx.tags = tags;
  if (typeof value.reflection === "string" && value.reflection.trim()) ctx.reflection = value.reflection;
  return Object.keys(ctx).length > 0 ? ctx : undefined;
}

export function sanitizeKnowledgeNote(value: unknown): KnowledgeNote | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  const scope: NoteScope =
    value.scope === "question" || value.scope === "topic" || value.scope === "general"
      ? value.scope
      : typeof value.questionId === "string"
        ? "question"
        : typeof value.topicId === "string"
          ? "topic"
          : "general";
  const now = new Date(0).toISOString();
  const approaches = Array.isArray(value.approaches)
    ? value.approaches.map(sanitizeNoteApproach).filter((a): a is NoteApproach => a !== null)
    : [];
  const attemptContext = sanitizeAttemptLinkContext(value.attemptContext);
  const revision =
    typeof value.revision === "number" && Number.isInteger(value.revision) && value.revision >= 1
      ? value.revision
      : 1;
  return {
    id: value.id,
    title: typeof value.title === "string" ? value.title : "Untitled note",
    scope,
    ...(typeof value.questionId === "string" && value.questionId.trim()
      ? { questionId: value.questionId }
      : {}),
    ...(typeof value.topicId === "string" && value.topicId.trim()
      ? { topicId: value.topicId }
      : {}),
    folderId: typeof value.folderId === "string" && value.folderId.trim() ? value.folderId : null,
    tags: sanitizeStringArray(value.tags),
    favorite: Boolean(value.favorite),
    markdown: typeof value.markdown === "string" ? value.markdown : "",
    enabledSections: sanitizeEnabledSections(value.enabledSections),
    sections: sanitizeNoteSections(value.sections),
    approaches,
    ...(typeof value.preferredApproachId === "string" &&
    approaches.some((a) => a.id === value.preferredApproachId)
      ? { preferredApproachId: value.preferredApproachId }
      : {}),
    ...(attemptContext ? { attemptContext } : {}),
    revision,
    createdAt:
      typeof value.createdAt === "string" && !Number.isNaN(Date.parse(value.createdAt))
        ? value.createdAt
        : now,
    updatedAt:
      typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt))
        ? value.updatedAt
        : now,
    ...(typeof value.lastSnapshotAt === "string" && !Number.isNaN(Date.parse(value.lastSnapshotAt))
      ? { lastSnapshotAt: value.lastSnapshotAt }
      : {}),
  };
}

export function sanitizeNoteFolder(value: unknown): NoteFolder | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  if (typeof value.name !== "string" || !value.name.trim()) return null;
  const now = new Date(0).toISOString();
  return {
    id: value.id,
    name: value.name.trim(),
    parentId: typeof value.parentId === "string" && value.parentId.trim() ? value.parentId : null,
    createdAt:
      typeof value.createdAt === "string" && !Number.isNaN(Date.parse(value.createdAt))
        ? value.createdAt
        : now,
    updatedAt:
      typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt))
        ? value.updatedAt
        : now,
  };
}

export function sanitizeNoteVersion(value: unknown): NoteVersion | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  if (typeof value.noteId !== "string" || !value.noteId.trim()) return null;
  const revision =
    typeof value.revision === "number" && Number.isInteger(value.revision) && value.revision >= 1
      ? value.revision
      : 1;
  const approaches = Array.isArray(value.approaches)
    ? value.approaches.map(sanitizeNoteApproach).filter((a): a is NoteApproach => a !== null)
    : [];
  const now = new Date(0).toISOString();
  return {
    id: value.id,
    noteId: value.noteId,
    revision,
    ...(typeof value.label === "string" && value.label.trim() ? { label: value.label.trim() } : {}),
    automatic: Boolean(value.automatic),
    title: typeof value.title === "string" ? value.title : "Untitled note",
    markdown: typeof value.markdown === "string" ? value.markdown : "",
    sections: sanitizeNoteSections(value.sections),
    approaches,
    ...(typeof value.preferredApproachId === "string"
      ? { preferredApproachId: value.preferredApproachId }
      : {}),
    tags: sanitizeStringArray(value.tags),
    createdAt:
      typeof value.createdAt === "string" && !Number.isNaN(Date.parse(value.createdAt))
        ? value.createdAt
        : now,
  };
}

export function sanitizeNoteDraft(value: unknown): NoteDraftRecord | null {
  if (!isRecord(value)) return null;
  if (typeof value.noteId !== "string" || !value.noteId.trim()) return null;
  const baseRevision =
    typeof value.baseRevision === "number" && Number.isInteger(value.baseRevision) && value.baseRevision >= 1
      ? value.baseRevision
      : 1;
  const approaches = Array.isArray(value.approaches)
    ? value.approaches.map(sanitizeNoteApproach).filter((a): a is NoteApproach => a !== null)
    : [];
  return {
    noteId: value.noteId,
    baseRevision,
    title: typeof value.title === "string" ? value.title : "Untitled note",
    markdown: typeof value.markdown === "string" ? value.markdown : "",
    sections: sanitizeNoteSections(value.sections),
    approaches,
    tags: sanitizeStringArray(value.tags),
    savedAt:
      typeof value.savedAt === "string" && !Number.isNaN(Date.parse(value.savedAt))
        ? value.savedAt
        : new Date(0).toISOString(),
  };
}

export function sanitizeEditorPreferences(value: unknown): EditorPreferences {
  if (!isRecord(value)) return { ...DEFAULT_EDITOR_PREFERENCES };
  const fontSize =
    typeof value.fontSize === "number" && Number.isFinite(value.fontSize)
      ? Math.min(22, Math.max(12, Math.round(value.fontSize)))
      : DEFAULT_EDITOR_PREFERENCES.fontSize;
  const autosaveDelayMs =
    typeof value.autosaveDelayMs === "number" && Number.isFinite(value.autosaveDelayMs)
      ? Math.min(5000, Math.max(200, Math.round(value.autosaveDelayMs)))
      : DEFAULT_EDITOR_PREFERENCES.autosaveDelayMs;
  const autoSnapshotIntervalMs =
    typeof value.autoSnapshotIntervalMs === "number" && Number.isFinite(value.autoSnapshotIntervalMs)
      ? Math.min(3_600_000, Math.max(30_000, Math.round(value.autoSnapshotIntervalMs)))
      : DEFAULT_EDITOR_PREFERENCES.autoSnapshotIntervalMs;
  return {
    defaultMode: value.defaultMode === "markdown" ? "markdown" : "rich",
    fontSize,
    tabSize: value.tabSize === 4 ? 4 : 2,
    lineNumbers: typeof value.lineNumbers === "boolean" ? value.lineNumbers : true,
    defaultSections: sanitizeEnabledSections(value.defaultSections),
    autosaveDelayMs,
    autoSnapshotIntervalMs,
    distractionFree: Boolean(value.distractionFree),
    updatedAt:
      typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt))
        ? value.updatedAt
        : DEFAULT_EDITOR_PREFERENCES.updatedAt,
  };
}

export function sanitizeMistakeLessonState(value: unknown): MistakeLessonState | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  const now = new Date(0).toISOString();
  return {
    id: value.id,
    understood: Boolean(value.understood),
    ...(typeof value.understoodAt === "string" && !Number.isNaN(Date.parse(value.understoodAt))
      ? { understoodAt: value.understoodAt }
      : {}),
    ...(typeof value.lessonNote === "string" ? { lessonNote: value.lessonNote } : {}),
    updatedAt:
      typeof value.updatedAt === "string" && !Number.isNaN(Date.parse(value.updatedAt))
        ? value.updatedAt
        : now,
  };
}
