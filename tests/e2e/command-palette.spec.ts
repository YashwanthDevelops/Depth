import { expect, test, type Page } from "@playwright/test";

interface ParsedViewport {
  x: number;
  y: number;
  zoom: number;
}

function attachRuntimeErrorListeners(page: Page): string[] {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(msg.text());
    }
  });
  return runtimeErrors;
}

async function readViewport(page: Page): Promise<ParsedViewport> {
  return page.locator(".react-flow__viewport").evaluate((element) => {
    const transform = getComputedStyle(element).transform;
    const match = /^matrix\(([^)]+)\)$/.exec(transform);
    if (!match) {
      return { x: 0, y: 0, zoom: 1 };
    }
    const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
    return {
      zoom: parts[0] ?? 1,
      x: parts[4] ?? 0,
      y: parts[5] ?? 0,
    };
  });
}

test.describe("Command palette search and keyboard navigation", () => {
  test("searches by title and LeetCode ID via Ctrl+K and slash, navigates by keyboard only, opens the exact question in the drawer, and dismisses layers with Escape", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);

    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const todayPanel = page.getByTestId("today-panel");

    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(todayPanel).toBeVisible();

    const cameraBeforeSearch = await readViewport(page);

    // 1. Open command palette with Ctrl+K and search by title using keyboard-only navigation
    await page.keyboard.press("Control+k");

    const dialog = page.getByTestId("command-palette-dialog");
    const input = page.getByTestId("command-palette-input");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("data-mode", "commands");
    await expect(input).toBeFocused();
    await expect(dialog.getByTestId("command-palette-count")).toContainText(
      "288 practice items",
    );

    await input.fill("rotated sorted");

    const option153 = dialog.getByTestId("palette-question-lc-153");
    const option33 = dialog.getByTestId("palette-question-lc-33");
    const option81 = dialog.getByTestId("palette-question-lc-81");
    await expect(option153).toHaveAttribute("data-active", "true");
    await expect(option153).toHaveAttribute("aria-selected", "true");

    // Keyboard-only result navigation: ArrowDown -> LC 33 -> ArrowDown -> LC 81 -> ArrowUp -> LC 33 -> Enter
    await page.keyboard.press("ArrowDown");
    await expect(option33).toHaveAttribute("data-active", "true");
    await expect(option33).toHaveAttribute("aria-selected", "true");
    const option33Id = await option33.getAttribute("id");
    await expect(input).toHaveAttribute("aria-activedescendant", option33Id!);

    await page.keyboard.press("ArrowDown");
    await expect(option81).toHaveAttribute("data-active", "true");

    await page.keyboard.press("ArrowUp");
    await expect(option33).toHaveAttribute("data-active", "true");

    await page.keyboard.press("Enter");

    await expect(dialog).toHaveCount(0);

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-topic-id", "topic-8");
    await expect(drawer).toHaveAttribute(
      "data-subtopic-id",
      "topic-8-bounds-and-rotated-order",
    );

    const row33 = drawer.getByTestId("question-row-lc-33");
    await expect(row33).toHaveAttribute("data-active-question", "true");
    await expect(row33).toContainText("Search in Rotated Sorted Array");
    await expect(row33.getByTestId("active-question-source-badge")).toHaveText(
      "From Search",
    );

    // Camera stays preserved when jumping straight into a question from search
    const cameraAfterTitleSearch = await readViewport(page);
    expect(Math.abs(cameraAfterTitleSearch.x - cameraBeforeSearch.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterTitleSearch.y - cameraBeforeSearch.y)).toBeLessThan(1);

    // 2. Slash search opens above the drawer; Escape dismisses only the top layer first
    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("data-mode", "search");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(dialog.locator('[data-option-kind="command"]')).toHaveCount(0);

    // First Escape closes only the command palette; drawer remains visible
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(drawer).toBeVisible();

    // Second Escape closes the drawer and restores Today
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(todayPanel).toBeVisible();
    await expect(page.getByTestId("command-palette-trigger")).toBeFocused();

    // 3. Slash search by LeetCode ID (1044 -> practice #101 in Strings · Exact matching)
    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await input.fill("1044");

    const option1044 = dialog.getByTestId("palette-question-lc-1044");
    await expect(option1044).toBeVisible();
    await expect(option1044).toHaveAttribute("data-active", "true");
    await expect(option1044).toContainText("#101");
    await expect(option1044).toContainText("LC 1044");
    await expect(option1044).toContainText("Longest Duplicate Substring");
    await expect(option1044).toContainText("Strings · Exact matching");

    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-topic-id", "topic-2");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-2-exact-matching");
    await expect(drawer.getByTestId("question-row-lc-1044")).toHaveAttribute(
      "data-active-question",
      "true",
    );

    // 4. Navigate views using Ctrl+K commands and single-key Roadmap/Today shortcuts
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible();
    await input.fill("study path");
    await expect(dialog.getByTestId("palette-command-view-study-path")).toHaveAttribute(
      "data-active",
      "true",
    );
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    await page.keyboard.press("Control+k");
    await input.fill("all problems");
    await expect(dialog.getByTestId("palette-command-go-problems")).toHaveAttribute(
      "data-active",
      "true",
    );
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("practice-curriculum-view")).toBeVisible();

    // Pressing R opens Revision, M returns to Roadmap, and T restores Today
    await page.keyboard.press("r");
    await expect(page.getByTestId("revision-workspace")).toBeVisible();
    await page.keyboard.press("m");
    await expect(canvas).toBeVisible();
    await page.keyboard.press("t");
    await expect(todayPanel).toBeVisible();

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("keeps typing and native controls unaffected by global shortcuts and returns only practice items", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const leftRail = page.getByTestId("primary-nav-rail");
    const toggleLeftRail = page.getByTestId("toggle-left-rail");

    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 1. Native button activation with Space and Enter stays completely unaffected
    await toggleLeftRail.focus();
    await page.keyboard.press("Space");
    await expect(leftRail).toHaveAttribute("data-collapsed", "false");
    await page.keyboard.press("Space");
    await expect(leftRail).toHaveAttribute("data-collapsed", "true");

    const openQuestionButton = page.getByTestId("today-open-question");
    await openQuestionButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("subtopic-question-drawer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // 2. Focus returns to the previously focused control after dismissing palette with Escape
    await toggleLeftRail.focus();
    await page.keyboard.press("/");
    const dialog = page.getByTestId("command-palette-dialog");
    const input = page.getByTestId("command-palette-input");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // 3. Typing shortcut characters inside the input does not trigger global or canvas shortcuts
    const cameraBeforeTyping = await readViewport(page);
    await page.keyboard.type("/t/m/c/0");
    await expect(input).toHaveValue("/t/m/c/0");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("command-palette-empty")).toBeVisible();
    await expect(dialog.locator('[role="option"]')).toHaveCount(0);

    // Pressing Enter on empty results stays safely open without errors
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();

    // Pressing canvas shortcut keys on a non-input button inside the modal does not move the camera
    await dialog.getByTestId("close-command-palette").focus();
    await page.keyboard.press("c");
    await page.keyboard.press("0");
    const cameraWhileModalOpen = await readViewport(page);
    expect(Math.abs(cameraWhileModalOpen.x - cameraBeforeTyping.x)).toBeLessThan(1);
    expect(Math.abs(cameraWhileModalOpen.y - cameraBeforeTyping.y)).toBeLessThan(1);
    expect(Math.abs(cameraWhileModalOpen.zoom - cameraBeforeTyping.zoom)).toBeLessThan(0.01);

    // Escape closes the modal and restores focus to toggleLeftRail
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(toggleLeftRail).toBeFocused();

    // 4. Typing in an editable textarea outside the palette never opens the palette or triggers shortcuts
    await page.evaluate(() => {
      const textarea = document.createElement("textarea");
      textarea.dataset.testid = "temp-editor-probe";
      textarea.style.position = "fixed";
      textarea.style.top = "0";
      textarea.style.left = "0";
      document.body.appendChild(textarea);
      textarea.focus();
    });
    const probe = page.getByTestId("temp-editor-probe");
    await expect(probe).toBeFocused();
    await page.keyboard.type("/tmc0");
    await page.keyboard.press("Control+k");
    await expect(probe).toHaveValue("/tmc0");
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => {
      document.querySelector('[data-testid="temp-editor-probe"]')?.remove();
    });

    // 5. Practice-only results: clicking header search trigger returns only the 288 practice items
    await page.getByTestId("command-palette-trigger").click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("command-palette-count")).toContainText(
      "288 practice items",
    );

    await input.fill("9999");
    await expect(dialog.getByTestId("command-palette-empty")).toBeVisible();
    await expect(dialog.locator('[role="option"]')).toHaveCount(0);

    await input.fill("Blind assessments");
    await expect(dialog.getByTestId("command-palette-empty")).toBeVisible();
    await expect(dialog.locator('[role="option"]')).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});

test("reveals topic, question and Today destinations from focus mode and replays recent searches", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");
  const input = page.getByTestId("command-palette-input");
  const searchFromFocus = async (query: string) => {
    await page.getByRole("button", { name: "Focus mode", exact: true }).click();
    await page.keyboard.press("Control+k");
    await expect(page.getByTestId("palette-command-toggle-focus-mode")).toContainText("Exit focus mode");
    await input.fill(query);
    await input.press("Enter");
    await expect(input).toHaveCount(0);
  };
  await searchFromFocus("arrays");
  await expect(page.getByTestId("topic-detail-panel")).toContainText("Arrays");
  await expect(page.getByTestId("topic-detail-panel")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("option", { name: "arrays", exact: true })).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await expect(input).toHaveValue("arrays");
  await input.press("Escape");
  await expect(input).toHaveCount(0);
  await searchFromFocus("lc 485");
  await expect(page.getByTestId("question-row-lc-485")).toBeVisible();
  await searchFromFocus("lc-485");
  await page.keyboard.press("Control+k");
  const recent = page.locator('[data-option-kind="recent"]');
  await expect(recent).toHaveCount(3);
  expect(await recent.nth(0).getAttribute("id")).not.toEqual(await recent.nth(1).getAttribute("id"));
  await input.press("Escape");
  await expect(input).toHaveCount(0);
  await searchFromFocus("go to today");
  await expect(page.getByTestId("today-panel")).toBeVisible();
});

test("verifies N, eligible Space, and dialog Escape preservation without hijacking editor or native controls", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
    "data-viewport-hydrated",
    "true",
  );

  // Open a topic panel, then open Appearance dialog; Escape must close Appearance dialog only
  await page.getByTestId("topic-node-topic-1").click();
  await expect(page.getByTestId("topic-detail-panel")).toBeVisible();
  await page.getByRole("button", { name: "Appearance" }).click();
  const appearanceDialog = page.getByRole("dialog", { name: "Appearance" });
  await expect(appearanceDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(appearanceDialog).toBeHidden();
  await expect(page.getByTestId("topic-detail-panel")).toBeVisible();

  // Start a session and verify N focuses Quick note, eligible Space toggles timer, and editor keys stay intact
  await page.keyboard.press("t");
  await expect(page.getByTestId("today-panel")).toBeVisible();
  await page.getByRole("button", { name: "Start session", exact: true }).click();
  await page.getByRole("button", { name: "Quick Start", exact: true }).click();

  const solveWork = page.getByTestId("solve-work");
  await solveWork.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await page.keyboard.press("n");
  const quickNote = page.getByLabel("Quick note");
  await expect(quickNote).toBeFocused();
  await page.keyboard.type("n space check");
  await expect(quickNote).toHaveValue("n space check");
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});
