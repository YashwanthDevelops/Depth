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

test.describe("Start practice from the Today panel", () => {
  test("displays the curated queue without adaptive scheduling, opens items into the drawer, advances after recording outcomes, restores Today on close, and persists across reload", async ({
    page,
    context,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);

    await context.route("https://leetcode.com/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><head><title>LeetCode Problem</title></head><body>Mock LeetCode</body></html>",
      });
    });

    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const todayPanel = page.getByTestId("today-panel");

    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(todayPanel).toBeVisible();

    // 1. Curated queue renders ordered practice items without adaptive scheduling
    await expect(todayPanel).toContainText("Curated order · no adaptive schedule");
    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("288 remaining");
    await expect(todayPanel).toContainText("0/288 covered");

    const queueItems = todayPanel.locator("[data-today-queue-item]");
    await expect(queueItems).toHaveCount(8);

    const initialPracticeNumbers = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(initialPracticeNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const firstQueueItem = todayPanel.getByTestId("today-queue-item-lc-485");
    await expect(firstQueueItem).toHaveAttribute("data-recommended", "true");
    await expect(firstQueueItem).toContainText("#1");
    await expect(firstQueueItem).toContainText("LC 485");
    await expect(firstQueueItem).toContainText("Max Consecutive Ones");
    await expect(firstQueueItem).toContainText("Arrays · Running state");
    await expect(firstQueueItem).toContainText("Review");

    const cameraBeforeStart = await readViewport(page);

    // 2. Start Session opens the next ordered practice item (#1) directly in the subtopic drawer
    const startSessionButton = todayPanel.getByRole("button", { name: "Start Session" });
    await expect(startSessionButton).toBeEnabled();
    await startSessionButton.click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-topic-id", "topic-1");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
    await expect(drawer).toContainText("Returns to Today");

    const firstRow = drawer.getByTestId("question-row-lc-485");
    await expect(firstRow).toHaveAttribute("data-active-question", "true");
    await expect(firstRow).toContainText("From Today");

    // Open the LeetCode link in a new tab without losing drawer selection
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      firstRow.getByRole("link", { name: "Max Consecutive Ones" }).click(),
    ]);
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe("https://leetcode.com/problems/max-consecutive-ones/");
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await popup.close();
    await expect(drawer).toBeVisible();

    // Record Could not solve on #1: without adaptive rescheduling, the curated queue still advances to #2
    await drawer.getByTestId("record-attempt-lc-485-could_not_solve").click();
    await expect(firstRow).toHaveAttribute("data-covered", "true");

    // 3. Closing the drawer by button restores Today with the advanced queue, restored focus, and preserved camera
    await drawer.getByRole("button", { name: "Close question drawer" }).click();
    await expect(todayPanel).toBeVisible();
    await expect(drawer).toHaveCount(0);
    await expect(todayPanel.getByTestId("today-start-session")).toBeFocused();

    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("287 remaining");
    await expect(todayPanel).toContainText("1/288 covered");
    await expect(todayPanel.getByTestId("today-queue-item-lc-485")).toHaveCount(0);

    const practiceNumbersAfterFirst = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(practiceNumbersAfterFirst).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    await expect(queueItems.first()).toHaveAttribute("data-recommended", "true");
    await expect(queueItems.first()).toContainText("#2");

    const cameraAfterFirstClose = await readViewport(page);
    expect(Math.abs(cameraAfterFirstClose.x - cameraBeforeStart.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterFirstClose.y - cameraBeforeStart.y)).toBeLessThan(1);

    // 4. Opening a queued item directly (#8 in Index placement), recording an outcome, and pressing Escape restores Today
    const item8 = todayPanel.getByTestId("today-queue-item-lc-448");
    await expect(item8).toContainText("#8");
    await expect(item8).toContainText("Index placement");
    await item8.click();

    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");
    await expect(drawer).toContainText("Returns to Today");
    const row8 = drawer.getByTestId("question-row-lc-448");
    await expect(row8).toHaveAttribute("data-active-question", "true");

    await drawer.getByTestId("record-attempt-lc-448-confident_and_optimal").click();
    await expect(row8).toHaveAttribute("data-independent", "true");

    await page.keyboard.press("Escape");
    await expect(todayPanel).toBeVisible();
    await expect(drawer).toHaveCount(0);
    // Focus falls back cleanly to the top queue item because #8 was completed and left the queue
    await expect(queueItems.first()).toBeFocused();

    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("286 remaining");
    await expect(todayPanel).toContainText("2/288 covered");
    await expect(todayPanel.getByTestId("today-queue-item-lc-448")).toHaveCount(0);

    const practiceNumbersAfterSecond = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(practiceNumbersAfterSecond).toEqual([2, 3, 4, 5, 6, 7, 9, 10]);

    // 5. Reload confirms the advanced Today queue persists
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await page.reload();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("286 remaining");
    const practiceNumbersAfterReload = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(practiceNumbersAfterReload).toEqual([2, 3, 4, 5, 6, 7, 9, 10]);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("collapses and expands the left rail and right panel independently while preserving active panel state", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const leftRail = page.getByTestId("primary-nav-rail");
    const rightAside = page.getByTestId("context-panel-aside");
    const main = page.locator("main");

    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(leftRail).toHaveAttribute("data-collapsed", "true");
    await expect(rightAside).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("today-panel")).toBeVisible();

    const initialMainWidth = (await main.boundingBox())!.width;

    // 1. Collapse right panel only: left rail stays collapsed and main grows
    await page.getByRole("button", { name: "Collapse right panel" }).click();
    await expect(rightAside).toHaveAttribute("data-collapsed", "true");
    await expect(leftRail).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByTestId("today-panel")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Expand right panel" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Expand navigation rail" })).toBeVisible();

    const rightCollapsedMainWidth = (await main.boundingBox())!.width;
    expect(rightCollapsedMainWidth).toBeGreaterThan(initialMainWidth + 300);

    // 2. Expand left rail while right panel stays collapsed
    await page.getByRole("button", { name: "Expand navigation rail" }).click();
    await expect(leftRail).toHaveAttribute("data-collapsed", "false");
    await expect(rightAside).toHaveAttribute("data-collapsed", "true");

    const leftExpandedMainWidth = (await main.boundingBox())!.width;
    expect(leftExpandedMainWidth).toBeLessThan(rightCollapsedMainWidth - 100);

    // 3. Expand right panel while left rail stays expanded
    await page.getByRole("button", { name: "Expand right panel" }).click();
    await expect(rightAside).toHaveAttribute("data-collapsed", "false");
    await expect(leftRail).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByRole("button", { name: "Collapse navigation rail" })).toBeVisible();

    // 4. Collapse left rail while right panel stays expanded
    await page.getByRole("button", { name: "Collapse navigation rail" }).click();
    await expect(leftRail).toHaveAttribute("data-collapsed", "true");
    await expect(rightAside).toHaveAttribute("data-collapsed", "false");
    const restoredMainWidth = (await main.boundingBox())!.width;
    expect(Math.abs(restoredMainWidth - initialMainWidth)).toBeLessThan(2);

    // 5. Collapsing right panel with a drawer open preserves drawer state across collapse/expand and ignores Escape while collapsed
    await page.getByTestId("today-start-session").click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");

    await drawer.getByRole("button", { name: "Collapse right panel" }).click();
    await expect(rightAside).toHaveAttribute("data-collapsed", "true");
    await expect(drawer).toHaveCount(0);

    // Escape should not dismiss the hidden drawer while collapsed
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Expand right panel" }).click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");

    // 6. Clicking a topic node while right panel is collapsed automatically re-expands to show TopicDetailPanel
    await drawer.getByRole("button", { name: "Collapse right panel" }).click();
    await expect(rightAside).toHaveAttribute("data-collapsed", "true");

    await canvas.getByTestId("topic-node-topic-1").click();
    await expect(rightAside).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("topic-detail-panel")).toBeVisible();

    // 7. Clicking Today in the left navigation rail restores the Today panel directly
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Today" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByTestId("topic-detail-panel")).toHaveCount(0);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});
