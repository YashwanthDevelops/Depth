import { expect, test, type Page } from "@playwright/test";

interface ParsedViewport {
  x: number;
  y: number;
  zoom: number;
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

test.describe("Browse questions through the topic drawer", () => {
  test("selects a roadmap subtopic, shows only its questions with numbers, titles, difficulty and prior experience, launches LeetCode in a new tab without losing selection, and closes by button or Escape restoring Today and focus", async ({
    page,
    context,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    // Fulfill LeetCode navigations locally so the real new-tab launch is verified without external network flakiness
    await context.route("https://leetcode.com/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><head><title>LeetCode Problem</title></head><body>Mock LeetCode</body></html>",
      });
    });

    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 1. Expand Arrays: Today remains visible before selecting a subtopic
    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    await expect(canvas.getByTestId("subtopic-node-topic-1-running-state")).toBeVisible();
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // Select Running state subtopic on the canvas
    const runningStateNode = canvas.getByTestId("subtopic-node-topic-1-running-state");
    await runningStateNode.click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-topic-id", "topic-1");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
    await expect(drawer).toContainText("Topic 01");
    await expect(drawer).toContainText("Arrays");
    await expect(drawer).toContainText("Running state");
    await expect(drawer).toContainText("Returns to Today");
    await expect(runningStateNode).toHaveAttribute("data-selected", "true");

    // Shows ONLY Running state's 7 questions (none from Index placement or In-place ordering)
    const runningRows = drawer.locator('[data-testid^="question-row-"]');
    await expect(runningRows).toHaveCount(7);
    await expect(drawer.getByTestId("question-row-lc-41")).toHaveCount(0);
    await expect(drawer.getByTestId("question-row-lc-31")).toHaveCount(0);

    // Verify compact rows with single-item accordion, labeled monochrome difficulty bars, outcome symbols, and independent prior experience
    await expect(drawer.locator('[data-testid^="question-row-"][data-expanded="true"]')).toHaveCount(0);

    const priorRow = drawer.getByTestId("question-row-lc-485");
    await expect(priorRow).toHaveAttribute("data-prior-review", "true");
    await expect(priorRow).toContainText("#1");
    await expect(priorRow).toContainText("Max Consecutive Ones");
    await expect(priorRow).toContainText("Easy");
    await expect(priorRow.getByTestId("difficulty-indicator-easy")).toHaveAttribute("data-difficulty-bars", "1");
    await expect(priorRow.locator('[data-status-symbol="unattempted"]')).toBeVisible();
    await expect(priorRow.locator('[data-prior-experience="true"]')).toContainText("Review");

    // Expanding a row shows its details; expanding a second row collapses the first (one active accordion item)
    await drawer.getByTestId("question-trigger-lc-485").click();
    await expect(priorRow).toHaveAttribute("data-expanded", "true");
    await expect(priorRow).toContainText("LC 485");
    await expect(priorRow).toContainText("Prior solve · awaiting review");
    await expect(drawer.locator('[data-testid^="question-row-"][data-expanded="true"]')).toHaveCount(1);

    const nonPriorRow = drawer.locator(
      '[data-testid^="question-row-"][data-prior-review="false"]',
    ).first();
    const nonPriorTestId = (await nonPriorRow.getAttribute("data-testid"))!;
    const nonPriorQuestionId = nonPriorTestId.replace("question-row-", "");
    await drawer.getByTestId(`question-trigger-${nonPriorQuestionId}`).click();
    await expect(nonPriorRow).toHaveAttribute("data-expanded", "true");
    await expect(priorRow).toHaveAttribute("data-expanded", "false");
    await expect(nonPriorRow).toContainText("No prior solve");
    await expect(drawer.locator('[data-testid^="question-row-"][data-expanded="true"]')).toHaveCount(1);

    // Filter controls preserve exact practice order for attempted, unattempted, and independent questions
    // nonPriorRow above is #4 (lc-53), already expanded -> record directly, then expand #1 (lc-485)
    await drawer.getByTestId("record-attempt-lc-53-confident_and_optimal").click();
    await drawer.getByTestId("question-trigger-lc-485").click();
    await drawer.getByTestId("record-attempt-lc-485-solved_with_help").click();

    await drawer.getByTestId("drawer-filter-attempted").click();
    expect(
      await drawer
        .locator('[data-testid^="question-row-"]')
        .evaluateAll((rows) => rows.map((row) => Number(row.getAttribute("data-practice-number")))),
    ).toEqual([1, 4]);

    await drawer.getByTestId("drawer-filter-independent").click();
    // The expanded row keeps its feedback and Undo available across filters.
    await expect(drawer.getByTestId("undo-attempt-lc-485")).toBeVisible();
    await drawer.getByTestId("question-trigger-lc-485").click();
    await expect(drawer.getByTestId("question-row-lc-485")).toHaveCount(0);
    expect(
      await drawer
        .locator('[data-testid^="question-row-"]')
        .evaluateAll((rows) => rows.map((row) => Number(row.getAttribute("data-practice-number")))),
    ).toEqual([4]);

    await drawer.getByTestId("drawer-filter-unattempted").click();
    expect(
      await drawer
        .locator('[data-testid^="question-row-"]')
        .evaluateAll((rows) => rows.map((row) => Number(row.getAttribute("data-practice-number")))),
    ).toEqual([2, 3, 5, 6, 7]);

    await drawer.getByTestId("drawer-filter-all").click();
    await expect(drawer.locator('[data-testid^="question-row-"]')).toHaveCount(7);

    // 2. Switch directly to sibling subtopic Index placement while preserving Today as the pre-drawer panel
    const indexPlacementNode = canvas.getByTestId("subtopic-node-topic-1-index-placement");
    await indexPlacementNode.click();

    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");
    await expect(drawer).toContainText("Index placement");
    await expect(drawer).toContainText("#8–#10");
    await expect(drawer).toContainText("Returns to Today");
    await expect(indexPlacementNode).toHaveAttribute("data-selected", "true");
    await expect(runningStateNode).toHaveAttribute("data-selected", "false");

    const indexRows = drawer.locator('[data-testid^="question-row-"]');
    await expect(indexRows).toHaveCount(3);
    await expect(drawer.getByTestId("question-row-lc-485")).toHaveCount(0);

    const firstMissingRow = drawer.getByTestId("question-row-lc-41");
    await expect(firstMissingRow).toContainText("#10");
    await expect(firstMissingRow).toContainText("First Missing Positive");
    await expect(firstMissingRow).toContainText("Hard");
    await expect(firstMissingRow.getByTestId("difficulty-indicator-hard")).toHaveAttribute(
      "data-difficulty-bars",
      "3",
    );

    await drawer.getByTestId("question-trigger-lc-41").click();
    await expect(firstMissingRow).toContainText("LC 41");

    const firstMissingLink = firstMissingRow.getByTestId("open-leetcode-lc-41");
    await expect(firstMissingLink).toHaveAttribute(
      "href",
      "https://leetcode.com/problems/first-missing-positive/",
    );
    await expect(firstMissingLink).toHaveAttribute("target", "_blank");
    await expect(firstMissingLink).toHaveAttribute("rel", /noopener/);

    // 3. Launch the matching LeetCode URL in a new tab without losing the current selection or camera position
    const cameraBeforeLaunch = await readViewport(page);
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      firstMissingLink.click(),
    ]);
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe("https://leetcode.com/problems/first-missing-positive/");
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await popup.close();

    // Depth retains the exact selected subtopic, drawer, and viewport
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");
    await expect(indexPlacementNode).toHaveAttribute("data-selected", "true");
    const cameraAfterLaunch = await readViewport(page);
    expect(Math.abs(cameraAfterLaunch.x - cameraBeforeLaunch.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterLaunch.y - cameraBeforeLaunch.y)).toBeLessThan(1);

    // 4. Close by button: restores Today panel, restores focus to the subtopic node, and preserves camera
    const indexPlacementFlowNode = page.locator(
      '.react-flow__node-subtopic[data-id="topic-1-index-placement"]',
    );
    await drawer.getByRole("button", { name: "Close question drawer" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(drawer).toHaveCount(0);
    await expect(indexPlacementFlowNode).toBeFocused();
    await expect(indexPlacementNode).toHaveAttribute("data-selected", "false");

    const cameraAfterButtonClose = await readViewport(page);
    expect(Math.abs(cameraAfterButtonClose.x - cameraBeforeLaunch.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterButtonClose.y - cameraBeforeLaunch.y)).toBeLessThan(1);

    // 5. Re-open by keyboard Enter from the restored subtopic node, then close by Escape
    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");
    await expect(drawer).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(drawer).toHaveCount(0);
    await expect(indexPlacementFlowNode).toBeFocused();

    const cameraAfterEscapeClose = await readViewport(page);
    expect(Math.abs(cameraAfterEscapeClose.x - cameraBeforeLaunch.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterEscapeClose.y - cameraBeforeLaunch.y)).toBeLessThan(1);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("restores TopicDetailPanel and focus across topic drill-down, Study path view, and All Problems view", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    const drawer = page.getByTestId("subtopic-question-drawer");
    const topicPanel = page.getByTestId("topic-detail-panel");

    // 1. Opening a subtopic from TopicDetailPanel restores TopicDetailPanel and subtopic trigger focus on Escape and Close button
    await canvas.getByTestId("topic-node-topic-1").click();
    await expect(topicPanel).toBeVisible();
    await expect(topicPanel).toContainText("Arrays");

    const panelSubtopicTrigger = topicPanel.locator(
      '[data-topic-panel-subtopic-trigger="topic-1-index-placement"]',
    );
    await panelSubtopicTrigger.click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");
    await expect(drawer).toContainText("Returns to Arrays");
    await expect(drawer.locator('[data-testid^="question-row-"]')).toHaveCount(3);

    // Close by Escape restores TopicDetailPanel and focuses the exact subtopic trigger button
    await page.keyboard.press("Escape");
    await expect(topicPanel).toBeVisible();
    await expect(drawer).toHaveCount(0);
    await expect(
      topicPanel.locator('[data-topic-panel-subtopic-trigger="topic-1-index-placement"]'),
    ).toBeFocused();

    // Keyboard Enter re-opens the subtopic drawer, then Close button restores TopicDetailPanel & focus
    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Close question drawer" }).click();
    await expect(topicPanel).toBeVisible();
    await expect(
      topicPanel.locator('[data-topic-panel-subtopic-trigger="topic-1-index-placement"]'),
    ).toBeFocused();

    // A second Escape dismisses TopicDetailPanel back to Today and restores focus to the topic node
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.locator('.react-flow__node-topic[data-id="topic-1"]')).toBeFocused();

    // 2. Study path view: select Strings -> Exact matching subtopic and verify #101 dependency cue + Escape focus restoration
    await canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Study path" })
      .click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    await canvas.getByTestId("study-step-node-9").click();
    await expect(topicPanel).toBeVisible();
    await canvas.getByTestId("study-step-expand-toggle-9").click();
    const stringsReturnSubtopic = canvas.getByTestId(
      "subtopic-node-study-step-9--topic-2-exact-matching",
    );
    await expect(stringsReturnSubtopic).toBeVisible();
    await stringsReturnSubtopic.click();

    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-2-exact-matching");
    await expect(drawer).toContainText("Exact matching");
    await expect(drawer).toContainText("Returns to Strings");
    await expect(drawer.locator('[data-testid^="question-row-"]')).toHaveCount(6);
    await drawer.getByTestId("question-trigger-lc-1044").click();
    await expect(drawer.getByTestId("question-row-lc-1044")).toContainText("#101");
    await expect(drawer.getByTestId("question-row-lc-1044")).toContainText(
      "After #100 · Binary search",
    );

    await page.keyboard.press("Escape");
    await expect(topicPanel).toBeVisible();
    await expect(
      page.locator(
        '.react-flow__node-subtopic[data-id="study-step-9--topic-2-exact-matching"]',
      ),
    ).toBeFocused();

    // 3. All Problems -> By topic: selecting a subtopic opens the drawer and Escape restores previous panel and focus
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "All Problems" }).click();
    await page.getByRole("tab", { name: "By topic" }).click();

    // Close existing Strings TopicDetailPanel first so Today is active
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();

    const curriculumSubtopicBtn = page.locator(
      '[data-curriculum-subtopic-trigger="topic-1-in-place-ordering"]',
    );
    await curriculumSubtopicBtn.click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-in-place-ordering");
    await expect(drawer).toContainText("In-place ordering");
    await expect(drawer.locator('[data-testid^="question-row-"]')).toHaveCount(2);
    await expect(drawer.getByTestId("question-row-lc-31")).toContainText("#12");
    await expect(drawer.getByTestId("question-row-lc-31")).toContainText("Next Permutation");

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(curriculumSubtopicBtn).toBeFocused();

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});
