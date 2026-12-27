import type { AttemptOutcome } from "@/lib/learning/attempts";
import type { ShortcutKeyEventLike } from "@/lib/shell/command-palette";

export interface PracticeShortcutContext {
  panelKind: "today" | "subtopic";
  isCommandPaletteOpen: boolean;
  isRightPanelCollapsed: boolean;
  isFocusModeActive: boolean;
  isEditableTarget: boolean;
  isNativeControlTarget: boolean;
  hasExpandedQuestion: boolean;
}

export function stepBoundedIndex(
  currentIndex: number,
  length: number,
  direction: "next" | "previous",
): number {
  if (length <= 0) {
    return -1;
  }
  if (currentIndex < 0 || currentIndex >= length) {
    return direction === "next" ? 0 : length - 1;
  }
  return direction === "next"
    ? Math.min(length - 1, currentIndex + 1)
    : Math.max(0, currentIndex - 1);
}

export type PracticeShortcutAction =
  | { kind: "open-leetcode" }
  | { kind: "record-outcome"; outcome: AttemptOutcome }
  | { kind: "navigate-next" }
  | { kind: "navigate-previous" };

const KEY_TO_OUTCOME: Readonly<Record<string, AttemptOutcome>> = {
  "1": "could_not_solve",
  "2": "solved_with_help",
  "3": "independent_with_difficulty",
  "4": "confident_and_optimal",
};

const NATIVE_INTERACTIVE_CONTROL_SELECTOR =
  'button, a[href], summary, .react-flow__node, .react-flow [role="group"][tabindex]:not([tabindex="-1"]), [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="separator"], [role="checkbox"], [role="switch"], [role="radio"], [role="slider"]';

function isElementLike(target: EventTarget | null): target is HTMLElement {
  if (!target || typeof target !== "object") {
    return false;
  }
  if (typeof HTMLElement !== "undefined") {
    return target instanceof HTMLElement;
  }
  return (
    "tagName" in target &&
    typeof (target as { tagName: unknown }).tagName === "string" &&
    "closest" in target &&
    typeof (target as { closest: unknown }).closest === "function"
  );
}

export function isEditableTargetElement(target: EventTarget | null): boolean {
  if (!isElementLike(target)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return (
    target.isContentEditable ||
    Boolean(target.closest('[contenteditable]:not([contenteditable="false"])'))
  );
}

export function isNativeInteractiveControl(target: EventTarget | null): boolean {
  if (!isElementLike(target)) {
    return false;
  }
  if (isEditableTargetElement(target)) {
    return true;
  }
  return Boolean(target.closest(NATIVE_INTERACTIVE_CONTROL_SELECTOR));
}

export function resolvePracticeShortcut(
  event: ShortcutKeyEventLike,
  context: PracticeShortcutContext,
): PracticeShortcutAction | null {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    context.isCommandPaletteOpen ||
    context.isRightPanelCollapsed ||
    context.isFocusModeActive ||
    context.isEditableTarget
  ) {
    return null;
  }

  if (event.key === "Enter" && !event.shiftKey) {
    if (
      context.panelKind === "subtopic" &&
      context.hasExpandedQuestion &&
      !context.isNativeControlTarget
    ) {
      return { kind: "open-leetcode" };
    }
    return null;
  }

  if (!event.shiftKey) {
    const outcome = KEY_TO_OUTCOME[event.key];
    if (outcome) {
      if (context.panelKind === "subtopic" && context.hasExpandedQuestion) {
        return { kind: "record-outcome", outcome };
      }
      return null;
    }

    const lowerKey = event.key.toLowerCase();
    if (lowerKey === "j") {
      return { kind: "navigate-next" };
    }
    if (lowerKey === "k") {
      return { kind: "navigate-previous" };
    }
  }

  return null;
}
