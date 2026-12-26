import {
  isAllowedPracticeLeetcodeId,
  PRACTICE_LEETCODE_ID_ALLOWLIST,
} from "@/lib/curriculum/allowlist";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { KnowledgeNote } from "@/lib/knowledge/types";
import { searchKnowledgeBase } from "@/lib/knowledge/knowledge-service";

export type CommandPaletteMode = "commands" | "search";

export type CommandPaletteActionId =
  | "go-roadmap"
  | "go-today"
  | "go-problems"
  | "go-revision"
  | "go-analytics"
  | "go-knowledge"
  | "go-mistakes"
  | "view-dependency"
  | "view-study-path"
  | "toggle-left-rail"
  | "toggle-right-panel"
  | "toggle-focus-mode";

export interface CommandPaletteCommand {
  id: CommandPaletteActionId;
  label: string;
  description: string;
  shortcut?: string;
  keywords: readonly string[];
}

export type CommandPaletteItem =
  | { kind: "recent"; key: string; title: string }
  | { kind: "topic"; key: string; topicId: string; title: string }
  | {
      kind: "command";
      key: string;
      command: CommandPaletteCommand;
    }
  | {
      kind: "question";
      key: string;
      question: PracticeQuestion;
    }
  | {
      kind: "note";
      key: string;
      note: KnowledgeNote;
      matchedField?: "title" | "tag" | "prose" | "code";
    };

export interface PracticeQuestionSearchResult {
  matches: PracticeQuestion[];
  totalMatches: number;
  topScore: number;
}

export interface CommandPaletteSearchResult {
  items: CommandPaletteItem[];
  commands: CommandPaletteCommand[];
  questions: PracticeQuestion[];
  totalMatchingQuestions: number;
}

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
  defaultPrevented: boolean;
  isComposing?: boolean;
}

export interface GlobalShortcutContext {
  isEditableTarget: boolean;
  isCommandPaletteOpen: boolean;
  isRightPanelCollapsed: boolean;
  hasClosableContextPanel: boolean;
  isFocusModeActive?: boolean;
  hasOpenNativePopover?: boolean;
}

export type GlobalShortcutAction =
  | { kind: "open-command-palette"; mode: CommandPaletteMode }
  | { kind: "close-command-palette" }
  | { kind: "open-today" }
  | { kind: "open-roadmap" }
  | { kind: "open-revision" }
  | { kind: "close-context-panel" }
  | { kind: "toggle-focus-mode" }
  | { kind: "exit-focus-mode" };

export const DEFAULT_SEARCH_RESULT_LIMIT = 24;
export const DEFAULT_COMMANDS_QUESTION_PREVIEW_LIMIT = 8;

export const DEFAULT_COMMAND_PALETTE_COMMANDS: readonly CommandPaletteCommand[] = [
  {
    id: "go-roadmap",
    label: "Go to Roadmap",
    description: "Open the interactive topic roadmap canvas",
    shortcut: "M",
    keywords: ["roadmap", "map", "canvas", "graph", "tree"],
  },
  {
    id: "go-today",
    label: "Go to Today",
    description: "Open the Today panel and curated practice queue",
    shortcut: "T",
    keywords: ["today", "queue", "session", "next", "tasks"],
  },
  {
    id: "go-problems",
    label: "Go to All Problems",
    description: "Browse the complete ordered practice curriculum",
    keywords: ["all problems", "problems", "curriculum", "list", "table"],
  },
  {
    id: "go-revision",
    label: "Go to Revision",
    description: "Open spaced repetition queues, mastery states and overrides",
    shortcut: "R",
    keywords: ["revision", "review", "spaced repetition", "due", "overdue", "mastery"],
  },
  {
    id: "go-analytics",
    label: "Go to Analytics",
    description: "Inspect topic progress, solving speed, help usage, mistake tags and retention",
    keywords: ["analytics", "stats", "speed", "retention", "mistakes", "coverage", "mastery"],
  },
  {
    id: "go-knowledge",
    label: "Go to Knowledge Base",
    description: "Open notes, rich editor, approaches, backlinks and version history",
    keywords: ["notes", "knowledge", "editor", "markdown", "backlinks", "versions"],
  },
  {
    id: "go-mistakes",
    label: "Go to Mistake Journal",
    description: "Review mistake tags, reflections and start targeted practice",
    keywords: ["mistakes", "journal", "errors", "lessons", "reflection"],
  },
  {
    id: "view-dependency",
    label: "Switch to Dependency view",
    description: "Explore topics grouped by region and prerequisites",
    keywords: ["dependency", "dependencies", "prerequisites", "regions", "roadmap"],
  },
  {
    id: "view-study-path",
    label: "Switch to Study path view",
    description: "Follow the researched numeric practice sequence",
    keywords: ["study path", "sequence", "order", "roadmap"],
  },
  {
    id: "toggle-left-rail",
    label: "Toggle navigation rail",
    description: "Collapse or expand the left navigation sidebar",
    keywords: ["sidebar", "rail", "left", "collapse", "expand", "navigation"],
  },
  {
    id: "toggle-right-panel",
    label: "Toggle right panel",
    description: "Collapse or expand the Today / question context panel",
    keywords: ["panel", "drawer", "right", "collapse", "expand", "today"],
  },
  {
    id: "toggle-focus-mode",
    label: "Toggle focus mode",
    description: "Hide both sidebars for a distraction-free canvas",
    shortcut: "F",
    keywords: ["focus", "zen", "canvas", "distraction", "hide", "panels", "sidebars"],
  },
];

const EXACT_PRACTICE_NUMBER_RE = /^#(\d+)$/;
const EXPLICIT_LC_ID_RE = /^lc[\s#-]*(\d+)$/i;
const PURE_DIGITS_RE = /^\d+$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeQuery(rawQuery: string): string {
  return rawQuery.trim().toLowerCase().replace(/\s+/g, " ");
}

function isDirectIdLookup(normalized: string): boolean {
  return (
    EXACT_PRACTICE_NUMBER_RE.test(normalized) ||
    EXPLICIT_LC_ID_RE.test(normalized) ||
    PURE_DIGITS_RE.test(normalized)
  );
}

function scoreQuestionMatch(
  question: PracticeQuestion,
  normalized: string,
  tokens: readonly string[],
  phraseWordBoundaryRe: RegExp | null,
): number {
  const practiceMatch = EXACT_PRACTICE_NUMBER_RE.exec(normalized);
  if (practiceMatch) {
    const digits = practiceMatch[1];
    const target = Number(digits);
    if (question.practiceNumber === target) {
      return 1000;
    }
    if (String(question.practiceNumber).startsWith(digits)) {
      return 800;
    }
    return 0;
  }

  const lcPrefixMatch = EXPLICIT_LC_ID_RE.exec(normalized);
  if (lcPrefixMatch) {
    const digits = lcPrefixMatch[1];
    const target = Number(digits);
    if (question.leetcodeId === target) {
      return 1000;
    }
    const lcStr = String(question.leetcodeId);
    if (lcStr.startsWith(digits)) {
      return 800;
    }
    if (lcStr.includes(digits)) {
      return 500;
    }
    return 0;
  }

  const titleLower = question.title.toLowerCase();
  const lcStr = String(question.leetcodeId);

  if (PURE_DIGITS_RE.test(normalized)) {
    const target = Number(normalized);
    if (question.leetcodeId === target) {
      return 1000;
    }
    if (lcStr.startsWith(normalized)) {
      return 800;
    }
    if (lcStr.includes(normalized)) {
      return 500;
    }
    if (titleLower.includes(normalized)) {
      return 450;
    }
    return 0;
  }

  if (titleLower === normalized) {
    return 980;
  }
  if (titleLower.startsWith(normalized)) {
    return 850;
  }
  if (phraseWordBoundaryRe && phraseWordBoundaryRe.test(titleLower)) {
    return 760;
  }
  if (titleLower.includes(normalized)) {
    return 700;
  }

  if (tokens.length > 1) {
    const titleWords = titleLower.split(/[^a-z0-9]+/).filter(Boolean);
    let allPrefixOrExact = true;

    for (const token of tokens) {
      const tokenPractice = EXACT_PRACTICE_NUMBER_RE.exec(token);
      if (tokenPractice) {
        if (question.practiceNumber !== Number(tokenPractice[1])) {
          return 0;
        }
        continue;
      }

      const tokenLc = EXPLICIT_LC_ID_RE.exec(token);
      if (tokenLc) {
        if (question.leetcodeId !== Number(tokenLc[1])) {
          return 0;
        }
        continue;
      }

      if (PURE_DIGITS_RE.test(token)) {
        if (lcStr === token) {
          continue;
        }
        if (lcStr.startsWith(token) || titleLower.includes(token)) {
          allPrefixOrExact = false;
          continue;
        }
        return 0;
      }

      if (titleWords.some((word) => word.startsWith(token))) {
        continue;
      }
      if (titleLower.includes(token)) {
        allPrefixOrExact = false;
        continue;
      }
      return 0;
    }

    return allPrefixOrExact ? 660 : 620;
  }

  return 0;
}

function fuzzyTitleScore(title: string, query: string): number {
  const letters = query.replaceAll(" ", "");
  if (!/^[a-z]{3,}$/.test(letters)) return 0;
  const text = title.toLowerCase();
  let cursor = 0;
  for (const letter of letters) {
    cursor = text.indexOf(letter, cursor) + 1;
    if (!cursor) return 0;
  }
  return 400 - text.length;
}

export function searchPracticeQuestions(
  questions: readonly PracticeQuestion[],
  rawQuery: string,
  options?: {
    limit?: number;
    allowlist?: ReadonlySet<number>;
  },
): PracticeQuestionSearchResult {
  const allowlist = options?.allowlist ?? PRACTICE_LEETCODE_ID_ALLOWLIST;
  const limit = options?.limit ?? DEFAULT_SEARCH_RESULT_LIMIT;
  const allowedQuestions = questions.filter((question) =>
    isAllowedPracticeLeetcodeId(question.leetcodeId, allowlist),
  );

  const normalized = normalizeQuery(rawQuery);
  if (!normalized) {
    return {
      matches: allowedQuestions.slice(0, limit),
      totalMatches: allowedQuestions.length,
      topScore: 0,
    };
  }

  const tokens = normalized.split(" ");
  const phraseWordBoundaryRe = isDirectIdLookup(normalized)
    ? null
    : new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(normalized)}`);

  const scored: Array<{ question: PracticeQuestion; score: number }> = [];
  for (const question of allowedQuestions) {
    const score = scoreQuestionMatch(
      question,
      normalized,
      tokens,
      phraseWordBoundaryRe,
    ) || fuzzyTitleScore(question.title, normalized);
    if (score > 0) {
      scored.push({ question, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score || a.question.practiceNumber - b.question.practiceNumber,
  );

  return {
    matches: scored.slice(0, limit).map((entry) => entry.question),
    totalMatches: scored.length,
    topScore: scored[0]?.score ?? 0,
  };
}

function matchesCommand(
  command: CommandPaletteCommand,
  tokens: readonly string[],
): boolean {
  const haystack = `${command.label} ${command.description} ${command.keywords.join(" ")}`.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function queryCommandPalette(options: {
  mode: CommandPaletteMode;
  query: string;
  questions: readonly PracticeQuestion[];
  commands: readonly CommandPaletteCommand[];
  notes?: readonly KnowledgeNote[];
  concealedQuestionIds?: ReadonlySet<string>;
  questionLimit?: number;
  allowlist?: ReadonlySet<number>;
}): CommandPaletteSearchResult {
  const normalized = normalizeQuery(options.query);
  const questionLimit =
    options.questionLimit ??
    (options.mode === "commands" && !normalized
      ? DEFAULT_COMMANDS_QUESTION_PREVIEW_LIMIT
      : DEFAULT_SEARCH_RESULT_LIMIT);

  const questionResult = searchPracticeQuestions(options.questions, options.query, {
    limit: questionLimit,
    allowlist: options.allowlist,
  });

  const concealed = options.concealedQuestionIds ?? new Set<string>();
  const noteSearch =
    options.notes && normalized
      ? searchKnowledgeBase(options.notes, options.query, concealed)
      : null;
  const noteItems: CommandPaletteItem[] = noteSearch
    ? noteSearch.notes.slice(0, 8).map((note) => ({
        kind: "note",
        key: `note:${note.id}`,
        note,
        matchedField: noteSearch.matchedFieldByNoteId.get(note.id),
      }))
    : [];

  const topics = new Map<string, string>();
  if (normalized && !isDirectIdLookup(normalized)) {
    for (const question of options.questions) {
      if (isAllowedPracticeLeetcodeId(question.leetcodeId, options.allowlist ?? PRACTICE_LEETCODE_ID_ALLOWLIST)
          && normalizeQuery(question.topicTitle).includes(normalized)) {
        topics.set(question.topicId, question.topicTitle);
      }
    }
  }
  const topicItems: CommandPaletteItem[] = Array.from(topics, ([topicId, title]) => ({
    kind: "topic", key: `topic:${topicId}`, topicId, title,
  }));

  let matchedCommands: CommandPaletteCommand[];
  if (options.mode === "search") {
    matchedCommands = [];
  } else if (!normalized) {
    matchedCommands = [...options.commands];
  } else if (isDirectIdLookup(normalized)) {
    matchedCommands = [];
  } else {
    const tokens = normalized.split(" ");
    matchedCommands = options.commands.filter((command) =>
      matchesCommand(command, tokens),
    );
  }

  const commandItems: CommandPaletteItem[] = matchedCommands.map((command) => ({
    kind: "command",
    key: `command:${command.id}`,
    command,
  }));
  const questionItems: CommandPaletteItem[] = questionResult.matches.map(
    (question) => ({
      kind: "question",
      key: `question:${question.id}`,
      question,
    }),
  );

  const questionsFirst =
    Boolean(normalized) &&
    questionResult.matches.length > 0 &&
    questionResult.topScore >= 950;

  return {
    items: questionsFirst
      ? [...questionItems, ...noteItems, ...topicItems, ...commandItems]
      : [...commandItems, ...noteItems, ...topicItems, ...questionItems],
    commands: matchedCommands,
    questions: questionResult.matches,
    totalMatchingQuestions: questionResult.totalMatches,
  };
}

export function moveCommandPaletteIndex(
  currentIndex: number,
  itemCount: number,
  direction: "next" | "previous",
): number {
  if (itemCount <= 0) {
    return -1;
  }
  if (currentIndex < 0 || currentIndex >= itemCount) {
    return direction === "next" ? 0 : itemCount - 1;
  }
  if (direction === "next") {
    return (currentIndex + 1) % itemCount;
  }
  return (currentIndex - 1 + itemCount) % itemCount;
}

export function hasOpenNativePopover(
  root: Pick<Document, "querySelector"> | null =
    typeof document !== "undefined" ? document : null,
): boolean {
  if (!root) {
    return false;
  }
  try {
    return root.querySelector(":popover-open") !== null;
  } catch {
    return false;
  }
}

export function resolveGlobalShortcut(
  event: ShortcutKeyEventLike,
  context: GlobalShortcutContext,
): GlobalShortcutAction | null {
  if (event.defaultPrevented || event.isComposing || event.repeat) {
    return null;
  }

  if (
    event.key === "Escape" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    context.hasOpenNativePopover
  ) {
    return null;
  }

  const lowerKey = event.key.toLowerCase();

  if (context.isCommandPaletteOpen) {
    if (
      event.key === "Escape" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      return { kind: "close-command-palette" };
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      lowerKey === "k"
    ) {
      return { kind: "close-command-palette" };
    }
    return null;
  }

  if (context.isEditableTarget) {
    return null;
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    lowerKey === "k"
  ) {
    return { kind: "open-command-palette", mode: "commands" };
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  if (event.key === "/") {
    return { kind: "open-command-palette", mode: "search" };
  }

  if (event.key === "Escape") {
    if (
      !context.isFocusModeActive &&
      !context.isRightPanelCollapsed &&
      context.hasClosableContextPanel
    ) {
      return { kind: "close-context-panel" };
    }
    if (context.isFocusModeActive) {
      return { kind: "exit-focus-mode" };
    }
    return null;
  }

  if (!event.shiftKey && lowerKey === "f") {
    return { kind: "toggle-focus-mode" };
  }

  if (!event.shiftKey && lowerKey === "t") {
    return { kind: "open-today" };
  }

  if (!event.shiftKey && lowerKey === "m") {
    return { kind: "open-roadmap" };
  }

  if (!event.shiftKey && lowerKey === "r") {
    return { kind: "open-revision" };
  }

  return null;
}
