export const MODAL_FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Resolves the element that should receive focus when Tab / Shift+Tab is
 * pressed inside a modal focus trap. Returns `null` if native browser Tab
 * traversal should proceed.
 */
export function resolveFocusTrapTarget<T>(
  focusables: readonly T[],
  activeElement: T | null,
  shiftKey: boolean,
): T | null {
  if (focusables.length === 0) {
    return null;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const activeIndex =
    activeElement !== null ? focusables.indexOf(activeElement) : -1;

  if (activeIndex === -1) {
    return shiftKey ? last : first;
  }

  if (shiftKey && activeIndex === 0) {
    return last;
  }

  if (!shiftKey && activeIndex === focusables.length - 1) {
    return first;
  }

  return null;
}

export function getModalFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(MODAL_FOCUSABLE_SELECTOR),
  ).filter((element) => {
    if (element.hasAttribute("disabled") || element.getAttribute("aria-hidden") === "true") {
      return false;
    }
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

export function handleModalFocusTrapKeyDown(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">,
  container: HTMLElement | null,
): boolean {
  if (event.key !== "Tab" || !container) {
    return false;
  }

  const focusables = getModalFocusableElements(container);
  const activeElement =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const nextTarget = resolveFocusTrapTarget(focusables, activeElement, event.shiftKey);

  if (!nextTarget) {
    return false;
  }

  event.preventDefault();
  nextTarget.focus({ preventScroll: true });
  return true;
}
