import { describe, expect, it } from "vitest";
import {
  isEditableTargetElement,
  isNativeInteractiveControl,
  resolvePracticeShortcut,
  type PracticeShortcutContext,
} from "@/lib/shell/practice-shortcuts";
import { resolveGlobalShortcut } from "@/lib/shell/command-palette";

function makeEvent(
  key: string,
  overrides: Partial<{
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    repeat: boolean;
    defaultPrevented: boolean;
    isComposing: boolean;
  }> = {},
) {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    isComposing: false,
    ...overrides,
  };
}

const subtopicContext: PracticeShortcutContext = {
  panelKind: "subtopic",
  isCommandPaletteOpen: false,
  isRightPanelCollapsed: false,
  isFocusModeActive: false,
  isEditableTarget: false,
  isNativeControlTarget: false,
  hasExpandedQuestion: true,
};

describe("contextual practice shortcuts", () => {
  it("maps 1-4 to the four attempt outcomes when an expanded question is active", () => {
    expect(resolvePracticeShortcut(makeEvent("1"), subtopicContext)).toEqual({
      kind: "record-outcome",
      outcome: "could_not_solve",
    });
    expect(resolvePracticeShortcut(makeEvent("2"), subtopicContext)).toEqual({
      kind: "record-outcome",
      outcome: "solved_with_help",
    });
    expect(resolvePracticeShortcut(makeEvent("3"), subtopicContext)).toEqual({
      kind: "record-outcome",
      outcome: "independent_with_difficulty",
    });
    expect(resolvePracticeShortcut(makeEvent("4"), subtopicContext)).toEqual({
      kind: "record-outcome",
      outcome: "confident_and_optimal",
    });

    // Ignored when no question is expanded or when on Today panel
    expect(
      resolvePracticeShortcut(makeEvent("1"), {
        ...subtopicContext,
        hasExpandedQuestion: false,
      }),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("2"), {
        ...subtopicContext,
        panelKind: "today",
      }),
    ).toBeNull();
  });

  it("maps Enter to open LeetCode only when focus is not on a native interactive control", () => {
    expect(resolvePracticeShortcut(makeEvent("Enter"), subtopicContext)).toEqual({
      kind: "open-leetcode",
    });

    // Native controls keep their own Enter activation
    expect(
      resolvePracticeShortcut(makeEvent("Enter"), {
        ...subtopicContext,
        isNativeControlTarget: true,
      }),
    ).toBeNull();

    // No expanded question -> no-op
    expect(
      resolvePracticeShortcut(makeEvent("Enter"), {
        ...subtopicContext,
        hasExpandedQuestion: false,
      }),
    ).toBeNull();

    // Today panel does not hijack Enter
    expect(
      resolvePracticeShortcut(makeEvent("Enter"), {
        ...subtopicContext,
        panelKind: "today",
      }),
    ).toBeNull();
  });

  it("treats focused React Flow canvas nodes as interactive controls so Enter does not launch LeetCode", () => {
    const createMockElement = (
      tagName: string,
      matchedSelectors: readonly string[],
    ): EventTarget =>
      ({
        tagName,
        isContentEditable: false,
        closest(selector: string) {
          const parts = selector.split(",").map((part) => part.trim());
          return parts.some((part) => matchedSelectors.includes(part))
            ? ({} as Element)
            : null;
        },
      }) as unknown as EventTarget;

    const reactFlowNode = createMockElement("DIV", [".react-flow__node"]);
    const drawerSection = createMockElement("SECTION", []);
    const nativeButton = createMockElement("BUTTON", ["button"]);

    expect(isNativeInteractiveControl(reactFlowNode)).toBe(true);
    expect(isNativeInteractiveControl(nativeButton)).toBe(true);
    expect(isNativeInteractiveControl(drawerSection)).toBe(false);

    expect(
      resolvePracticeShortcut(makeEvent("Enter"), {
        ...subtopicContext,
        isNativeControlTarget: isNativeInteractiveControl(reactFlowNode),
      }),
    ).toBeNull();

    expect(
      resolvePracticeShortcut(makeEvent("Enter"), {
        ...subtopicContext,
        isNativeControlTarget: isNativeInteractiveControl(drawerSection),
      }),
    ).toEqual({ kind: "open-leetcode" });
  });

  it("maps J and K to next and previous navigation in subtopic and Today contexts", () => {
    expect(resolvePracticeShortcut(makeEvent("j"), subtopicContext)).toEqual({
      kind: "navigate-next",
    });
    expect(resolvePracticeShortcut(makeEvent("k"), subtopicContext)).toEqual({
      kind: "navigate-previous",
    });
    expect(
      resolvePracticeShortcut(makeEvent("j"), {
        ...subtopicContext,
        panelKind: "today",
        hasExpandedQuestion: false,
      }),
    ).toEqual({
      kind: "navigate-next",
    });
    expect(
      resolvePracticeShortcut(makeEvent("k"), {
        ...subtopicContext,
        panelKind: "today",
        hasExpandedQuestion: false,
      }),
    ).toEqual({
      kind: "navigate-previous",
    });

    // Modified J/K are ignored
    expect(
      resolvePracticeShortcut(makeEvent("j", { ctrlKey: true }), subtopicContext),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("J", { shiftKey: true }), subtopicContext),
    ).toBeNull();
  });

  it("protects text entry, repeated key presses, modals, collapsed panel, and focus mode", () => {
    // Editable target suppresses all practice shortcuts
    const editableCtx = { ...subtopicContext, isEditableTarget: true };
    expect(resolvePracticeShortcut(makeEvent("1"), editableCtx)).toBeNull();
    expect(resolvePracticeShortcut(makeEvent("Enter"), editableCtx)).toBeNull();
    expect(resolvePracticeShortcut(makeEvent("j"), editableCtx)).toBeNull();
    expect(resolvePracticeShortcut(makeEvent("k"), editableCtx)).toBeNull();

    // Repeated key presses are ignored for both practice and global shortcuts
    expect(
      resolvePracticeShortcut(makeEvent("1", { repeat: true }), subtopicContext),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("Enter", { repeat: true }), subtopicContext),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("j", { repeat: true }), subtopicContext),
    ).toBeNull();
    expect(
      resolveGlobalShortcut(makeEvent("Escape", { repeat: true }), {
        isEditableTarget: false,
        isCommandPaletteOpen: false,
        isRightPanelCollapsed: false,
        hasClosableContextPanel: true,
      }),
    ).toBeNull();
    expect(
      resolveGlobalShortcut(makeEvent("t", { repeat: true }), {
        isEditableTarget: false,
        isCommandPaletteOpen: false,
        isRightPanelCollapsed: false,
        hasClosableContextPanel: false,
      }),
    ).toBeNull();

    // Hidden panel / focus mode / open command palette suppress practice shortcuts
    expect(
      resolvePracticeShortcut(makeEvent("1"), {
        ...subtopicContext,
        isCommandPaletteOpen: true,
      }),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("1"), {
        ...subtopicContext,
        isRightPanelCollapsed: true,
      }),
    ).toBeNull();
    expect(
      resolvePracticeShortcut(makeEvent("1"), {
        ...subtopicContext,
        isFocusModeActive: true,
      }),
    ).toBeNull();
  });

  it("protects nested contenteditable editors and ARIA interactive controls", () => {
    const createMockElement = (
      tagName: string,
      matchedSelectors: readonly string[],
    ): EventTarget =>
      ({
        tagName,
        isContentEditable: false,
        closest(selector: string) {
          const parts = selector.split(",").map((part) => part.trim());
          return parts.some((part) => matchedSelectors.includes(part))
            ? ({} as Element)
            : null;
        },
      }) as unknown as EventTarget;

    const nestedPlaintextEditor = createMockElement("SPAN", [
      '[contenteditable]:not([contenteditable="false"])',
    ]);
    const checkboxRole = createMockElement("DIV", ['[role="checkbox"]']);
    const switchRole = createMockElement("DIV", ['[role="switch"]']);
    const radioRole = createMockElement("DIV", ['[role="radio"]']);
    const plainSection = createMockElement("SECTION", []);

    expect(isEditableTargetElement(nestedPlaintextEditor)).toBe(true);
    expect(isNativeInteractiveControl(checkboxRole)).toBe(true);
    expect(isNativeInteractiveControl(switchRole)).toBe(true);
    expect(isNativeInteractiveControl(radioRole)).toBe(true);
    expect(isNativeInteractiveControl(plainSection)).toBe(false);
  });
});
