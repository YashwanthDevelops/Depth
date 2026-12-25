import { describe, expect, it } from "vitest";
import { PRACTICE_LEETCODE_ID_ALLOWLIST } from "@/lib/curriculum/allowlist";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import {
  DEFAULT_COMMAND_PALETTE_COMMANDS,
  hasOpenNativePopover,
  moveCommandPaletteIndex,
  queryCommandPalette,
  resolveGlobalShortcut,
  searchPracticeQuestions,
} from "@/lib/shell/command-palette";

const curriculum = loadPracticeCurriculum();

describe("command palette search and shortcuts", () => {
  it("finds practice questions by exact LeetCode ID, prefixed LC ID, practice number, and title", () => {
    // Exact LeetCode ID ranks LC 1 (Two Sum) first ahead of other IDs containing 1
    const byId = searchPracticeQuestions(curriculum.orderedQuestions, "1");
    expect(byId.matches[0]).toMatchObject({
      id: "lc-1",
      leetcodeId: 1,
      title: "Two Sum",
      topicId: "topic-3",
    });

    // Prefixed LC IDs (LC 1044 / lc-1044) match practice #101 in Strings
    const byLcPrefix = searchPracticeQuestions(curriculum.orderedQuestions, "LC 1044");
    expect(byLcPrefix.matches).toHaveLength(1);
    expect(byLcPrefix.matches[0]).toMatchObject({
      id: "lc-1044",
      leetcodeId: 1044,
      practiceNumber: 101,
      topicId: "topic-2",
      subtopicId: "topic-2-exact-matching",
    });

    const byLcSlug = searchPracticeQuestions(curriculum.orderedQuestions, "lc-485");
    expect(byLcSlug.matches[0]).toMatchObject({
      id: "lc-485",
      leetcodeId: 485,
      title: "Max Consecutive Ones",
    });

    // #practiceNumber targets practice sequence directly
    const byPracticeNumber = searchPracticeQuestions(curriculum.orderedQuestions, "#101");
    expect(byPracticeNumber.matches[0]).toMatchObject({
      id: "lc-1044",
      practiceNumber: 101,
    });

    // Title search is case-insensitive and ranks exact / prefix / word matches cleanly
    const byTitle = searchPracticeQuestions(curriculum.orderedQuestions, "rotated sorted");
    expect(byTitle.matches.map((question) => question.leetcodeId)).toEqual([153, 33, 81]);

    const byPrefixTitle = searchPracticeQuestions(
      curriculum.orderedQuestions,
      "search in rotated",
    );
    expect(byPrefixTitle.matches[0]).toMatchObject({
      leetcodeId: 33,
      title: "Search in Rotated Sorted Array",
      topicId: "topic-8",
    });

    const byMultiToken = searchPracticeQuestions(curriculum.orderedQuestions, "first missing");
    expect(byMultiToken.matches[0]).toMatchObject({
      id: "lc-41",
      leetcodeId: 41,
      title: "First Missing Positive",
      topicId: "topic-1",
      subtopicId: "topic-1-index-placement",
    });

    // Exact title match wins over longer titles containing the same words
    const exactTitle = searchPracticeQuestions(curriculum.orderedQuestions, "Binary Search");
    expect(exactTitle.matches[0]).toMatchObject({
      id: "lc-704",
      leetcodeId: 704,
      title: "Binary Search",
    });
  });

  it("returns only allowlisted practice items and never exposes blind assessment entries", () => {
    const syntheticUnreleased: PracticeQuestion = {
      id: "lc-9999",
      leetcodeId: 9999,
      practiceNumber: 999,
      topicId: "topic-99",
      topicNumber: 99,
      topicTitle: "Synthetic Reserved",
      subtopicId: "topic-99-synthetic",
      subtopicTitle: "Synthetic Pair",
      title: "Synthetic Unreleased Entry",
      url: "https://example.com/unreleased",
      difficulty: "Hard",
      priorReview: false,
    };

    const contaminated = [...curriculum.orderedQuestions, syntheticUnreleased];
    expect(searchPracticeQuestions(contaminated, "9999").matches).toEqual([]);
    expect(searchPracticeQuestions(contaminated, "Synthetic Unreleased").matches).toEqual([]);
    expect(searchPracticeQuestions(contaminated, "").totalMatches).toBe(288);

    expect(curriculum.orderedQuestions.every((question) =>
      PRACTICE_LEETCODE_ID_ALLOWLIST.has(question.leetcodeId),
    )).toBe(true);

  });

  it("separates slash search mode from Ctrl+K command palette mode and prioritizes exact question matches", () => {
    // Slash search returns only practice items even for navigation words
    const slashResult = queryCommandPalette({
      mode: "search",
      query: "Today",
      questions: curriculum.orderedQuestions,
      commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
    });
    expect(slashResult.commands).toEqual([]);
    expect(slashResult.items.every((item) => item.kind === "question")).toBe(true);

    // Command mode with empty query lists navigation commands followed by practice items
    const emptyCommands = queryCommandPalette({
      mode: "commands",
      query: "",
      questions: curriculum.orderedQuestions,
      commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
    });
    expect(emptyCommands.commands.length).toBeGreaterThan(0);
    expect(emptyCommands.items[0]?.kind).toBe("command");
    expect(emptyCommands.questions.length).toBeGreaterThan(0);

    // Typing a navigation query in command mode brings the matching command to the top
    const navMatch = queryCommandPalette({
      mode: "commands",
      query: "study path",
      questions: curriculum.orderedQuestions,
      commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
    });
    expect(navMatch.items[0]).toMatchObject({
      kind: "command",
      command: { id: "view-study-path" },
    });

    // Typing a question title like "Minimum Path Sum" must not put a navigation command above the question
    const questionMatch = queryCommandPalette({
      mode: "commands",
      query: "Minimum Path Sum",
      questions: curriculum.orderedQuestions,
      commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
    });
    expect(questionMatch.items[0]).toMatchObject({
      kind: "question",
      question: { leetcodeId: 64, title: "Minimum Path Sum" },
    });

    // Numeric LeetCode lookup in command mode returns only matching practice questions
    const numericInCommands = queryCommandPalette({
      mode: "commands",
      query: "485",
      questions: curriculum.orderedQuestions,
      commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
    });
    expect(numericInCommands.commands).toEqual([]);
    expect(numericInCommands.items[0]).toMatchObject({
      kind: "question",
      question: { leetcodeId: 485 },
    });
  });

  it("wraps keyboard-only result navigation cleanly across empty and non-empty result lists", () => {
    expect(moveCommandPaletteIndex(0, 0, "next")).toBe(-1);
    expect(moveCommandPaletteIndex(0, 0, "previous")).toBe(-1);
    expect(moveCommandPaletteIndex(-1, 5, "next")).toBe(0);
    expect(moveCommandPaletteIndex(-1, 5, "previous")).toBe(4);
    expect(moveCommandPaletteIndex(0, 5, "next")).toBe(1);
    expect(moveCommandPaletteIndex(4, 5, "next")).toBe(0);
    expect(moveCommandPaletteIndex(0, 5, "previous")).toBe(4);
    expect(moveCommandPaletteIndex(3, 5, "previous")).toBe(2);
  });

  it("resolves global shortcuts while ignoring editable targets, modified keys, and preserving top-layer Escape", () => {
    const baseCtx = {
      isEditableTarget: false,
      isCommandPaletteOpen: false,
      isRightPanelCollapsed: false,
      hasClosableContextPanel: false,
    };

    const key = (
      k: string,
      overrides: Partial<{
        ctrlKey: boolean;
        metaKey: boolean;
        altKey: boolean;
        shiftKey: boolean;
        defaultPrevented: boolean;
        isComposing: boolean;
      }> = {},
    ) => ({
      key: k,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      defaultPrevented: false,
      isComposing: false,
      ...overrides,
    });

    // Ctrl+K and Cmd+K open command palette in commands mode
    expect(resolveGlobalShortcut(key("k", { ctrlKey: true }), baseCtx)).toEqual({
      kind: "open-command-palette",
      mode: "commands",
    });
    expect(resolveGlobalShortcut(key("K", { metaKey: true }), baseCtx)).toEqual({
      kind: "open-command-palette",
      mode: "commands",
    });

    // Slash opens command palette in search mode
    expect(resolveGlobalShortcut(key("/"), baseCtx)).toEqual({
      kind: "open-command-palette",
      mode: "search",
    });
    // Modified slash is ignored
    expect(resolveGlobalShortcut(key("/", { ctrlKey: true }), baseCtx)).toBeNull();

    // T opens Today, M opens Roadmap; modified T/M are ignored
    expect(resolveGlobalShortcut(key("t"), baseCtx)).toEqual({ kind: "open-today" });
    expect(resolveGlobalShortcut(key("m"), baseCtx)).toEqual({ kind: "open-roadmap" });
    expect(resolveGlobalShortcut(key("t", { ctrlKey: true }), baseCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("m", { metaKey: true }), baseCtx)).toBeNull();

    // Enter and Space are never intercepted globally (native button activation preserved)
    expect(resolveGlobalShortcut(key("Enter"), baseCtx)).toBeNull();
    expect(resolveGlobalShortcut(key(" "), baseCtx)).toBeNull();

    // Editable targets suppress all global shortcuts when palette is closed
    const editableCtx = { ...baseCtx, isEditableTarget: true, hasClosableContextPanel: true };
    expect(resolveGlobalShortcut(key("/"), editableCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("k", { ctrlKey: true }), editableCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("t"), editableCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("m"), editableCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("Escape"), editableCtx)).toBeNull();

    // When command palette is open (even with focus in its editable input), Escape and Ctrl+K dismiss top layer,
    // while /, t, m are ignored so typing in the search input stays unaffected
    const paletteOpenCtx = {
      isEditableTarget: true,
      isCommandPaletteOpen: true,
      isRightPanelCollapsed: false,
      hasClosableContextPanel: true,
    };
    expect(resolveGlobalShortcut(key("Escape"), paletteOpenCtx)).toEqual({
      kind: "close-command-palette",
    });
    expect(resolveGlobalShortcut(key("k", { ctrlKey: true }), paletteOpenCtx)).toEqual({
      kind: "close-command-palette",
    });
    expect(resolveGlobalShortcut(key("/"), paletteOpenCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("t"), paletteOpenCtx)).toBeNull();
    expect(resolveGlobalShortcut(key("m"), paletteOpenCtx)).toBeNull();

    // Escape closes context panel only when palette is closed, panel is expanded, and a drawer/topic is open
    expect(
      resolveGlobalShortcut(key("Escape"), {
        ...baseCtx,
        hasClosableContextPanel: true,
      }),
    ).toEqual({ kind: "close-context-panel" });
    expect(
      resolveGlobalShortcut(key("Escape"), {
        ...baseCtx,
        isRightPanelCollapsed: true,
        hasClosableContextPanel: true,
      }),
    ).toBeNull();

    // When a native top-layer popover (e.g. PracticeProgress) is open, Escape must NOT dismiss drawer/topic/focus underneath
    expect(
      resolveGlobalShortcut(key("Escape"), {
        ...baseCtx,
        hasClosableContextPanel: true,
        hasOpenNativePopover: true,
      }),
    ).toBeNull();
    expect(
      resolveGlobalShortcut(key("Escape"), {
        ...baseCtx,
        isFocusModeActive: true,
        hasOpenNativePopover: true,
      }),
    ).toBeNull();
    expect(
      resolveGlobalShortcut(key("Escape"), {
        ...baseCtx,
        isFocusModeActive: true,
        hasOpenNativePopover: false,
      }),
    ).toEqual({ kind: "exit-focus-mode" });
  });

  it("detects open native popovers safely even when :popover-open selector is unsupported", () => {
    expect(hasOpenNativePopover(null)).toBe(false);
    expect(
      hasOpenNativePopover({
        querySelector: (selector: string) =>
          selector === ":popover-open" ? ({} as Element) : null,
      }),
    ).toBe(true);
    expect(
      hasOpenNativePopover({
        querySelector: () => null,
      }),
    ).toBe(false);
    expect(
      hasOpenNativePopover({
        querySelector: () => {
          throw new SyntaxError("Unsupported selector :popover-open");
        },
      }),
    ).toBe(false);
  });
});

it("matches abbreviated titles", () => {
  expect(searchPracticeQuestions(curriculum.orderedQuestions, "tw sm").matches[0]?.id).toBe("lc-1");
});

it("groups topics from approved practice data ahead of partial title matches", () => {
  const search = (allowlist?: Set<number>) => queryCommandPalette({
    mode: "search", query: "arrays", questions: curriculum.orderedQuestions,
    commands: DEFAULT_COMMAND_PALETTE_COMMANDS, allowlist,
  });
  expect(search().items[0]).toMatchObject({ kind: "topic", topicId: "topic-1" });
  expect(search(new Set()).items).toEqual([]);
});
