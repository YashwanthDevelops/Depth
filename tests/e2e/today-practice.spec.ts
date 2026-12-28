import { expect, test, type Page } from "@playwright/test";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";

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
  test("leads with a prominent recommended question and Open question action, shows compact ordered queue and All Problems link, restores queue scroll position and focus on close, and persists across reload", async ({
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

    // 1. Recommended hero card shows title, topic, difficulty bars, prior experience, and single Open question action
    const recommendedCard = todayPanel.getByTestId("today-recommended-card");
    await expect(recommendedCard).toHaveAttribute("data-practice-number", "1");
    await expect(recommendedCard.getByTestId("today-recommended-title")).toHaveText(
      "Max Consecutive Ones",
    );
    await expect(recommendedCard.getByTestId("today-recommended-topic")).toHaveText(
      "Arrays · Running state",
    );
    await expect(recommendedCard.getByTestId("difficulty-indicator-easy")).toHaveAttribute(
      "data-difficulty-bars",
      "1",
    );
    await expect(recommendedCard.locator('[data-prior-experience="true"]')).toContainText(
      "Review",
    );
    await expect(todayPanel).not.toContainText("0m budget");

    await expect(todayPanel.getByTestId("today-covered-summary")).toContainText("0/288 covered");
    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("288 remaining");

    // Compact ordered queue sits below the hero card (#2..#16) with All Problems link below it
    const queueItems = todayPanel.locator("[data-today-queue-item]");
    await expect(queueItems).toHaveCount(15);

    const initialPracticeNumbers = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(initialPracticeNumbers).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
    ]);

    const allProblemsLink = todayPanel.getByTestId("today-all-problems-link");
    await expect(allProblemsLink).toBeVisible();
    await expect(allProblemsLink).toContainText("All Problems");

    const cameraBeforeStart = await readViewport(page);

    // 2. Open question launches the subtopic drawer with #1 auto-selected, expanded, and scrolled into view
    const openQuestionButton = todayPanel.getByTestId("today-open-question");
    await expect(openQuestionButton).toHaveText(/Open question/);
    await openQuestionButton.click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-topic-id", "topic-1");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
    await expect(drawer).toContainText("Returns to Today");

    const firstRow = drawer.getByTestId("question-row-lc-485");
    await expect(firstRow).toHaveAttribute("data-active-question", "true");
    await expect(firstRow).toHaveAttribute("data-expanded", "true");
    await expect(firstRow).toContainText("From Today");

    // Open LeetCode in a new tab without losing drawer selection
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      firstRow.getByTestId("open-leetcode-lc-485").click(),
    ]);
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe("https://leetcode.com/problems/max-consecutive-ones/");
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await popup.close();
    await expect(drawer).toBeVisible();

    // Record Could not solve on #1: curated queue advances hero to #2
    await drawer.getByTestId("record-attempt-lc-485-could_not_solve").click();
    await expect(firstRow).toHaveAttribute("data-covered", "true");

    // 3. Closing the drawer restores Today with advanced hero, restored focus, and preserved camera
    await drawer.getByRole("button", { name: "Close question drawer" }).click();
    await expect(todayPanel).toBeVisible();
    await expect(drawer).toHaveCount(0);
    await expect(todayPanel.getByTestId("today-open-question")).toBeFocused();

    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("287 remaining");
    await expect(todayPanel.getByTestId("today-covered-summary")).toContainText("1/288 covered");
    await expect(todayPanel.getByTestId("today-recommended-card")).toHaveAttribute(
      "data-practice-number",
      "2",
    );

    const practiceNumbersAfterFirst = await queueItems.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.getAttribute("data-practice-number"))),
    );
    expect(practiceNumbersAfterFirst).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);

    const cameraAfterFirstClose = await readViewport(page);
    expect(Math.abs(cameraAfterFirstClose.x - cameraBeforeStart.x)).toBeLessThan(1);
    expect(Math.abs(cameraAfterFirstClose.y - cameraBeforeStart.y)).toBeLessThan(1);

    // 4. Scroll the queue, open a deeper item (#12), record an outcome, and press Escape -> restores previous queue scroll position and index focus
    const queueScroll = todayPanel.getByTestId("today-queue-scroll");
    const item12 = todayPanel.getByTestId("today-queue-item-lc-31");
    await item12.scrollIntoViewIfNeeded();
    const scrollBeforeOpen = await queueScroll.evaluate((el) => el.scrollTop);
    const indexBeforeOpen = Number(await item12.getAttribute("data-queue-index"));
    await item12.click();

    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-in-place-ordering");
    const row12 = drawer.getByTestId("question-row-lc-31");
    await expect(row12).toHaveAttribute("data-expanded", "true");

    await drawer.getByTestId("record-attempt-lc-31-confident_and_optimal").click();
    await expect(row12).toHaveAttribute("data-independent", "true");

    await page.keyboard.press("Escape");
    await expect(todayPanel).toBeVisible();
    await expect(drawer).toHaveCount(0);

    // Focus returns to the item now occupying the exact previous queue index, and scroll position is restored
    await expect(queueItems.nth(indexBeforeOpen)).toBeFocused();
    const scrollAfterClose = await queueScroll.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollAfterClose - scrollBeforeOpen)).toBeLessThanOrEqual(4);

    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("286 remaining");
    await expect(todayPanel.getByTestId("today-covered-summary")).toContainText("2/288 covered");
    await expect(todayPanel.getByTestId("today-queue-item-lc-31")).toHaveCount(0);

    // 5. All Problems link in Today switches directly to All Problems view
    await todayPanel.getByTestId("today-all-problems-link").click();
    await expect(page.getByTestId("sequence-row-lc-485")).toBeVisible();

    // 6. Reload confirms the advanced Today queue persists
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await page.reload();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("286 remaining");
    await expect(todayPanel.getByTestId("today-recommended-card")).toHaveAttribute(
      "data-practice-number",
      "2",
    );

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("shows an actionable completion state when all 288 questions are covered", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    const curriculum = loadPracticeCurriculum();
    const allAttempts = curriculum.orderedQuestions.map((question, index) => ({
      id: `seed-complete-${question.id}`,
      questionId: question.id,
      leetcodeId: question.leetcodeId,
      outcome: "confident_and_optimal",
      recordedAt: new Date(Date.UTC(2026, 11, 25, 10, 0, index)).toISOString(),
    }));

    await page.route("**/__seed-complete-db", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><body>seed</body></html>",
      });
    });

    await page.goto("/__seed-complete-db");
    await page.evaluate(async (attempts) => {
      await new Promise<void>((resolve, reject) => {
        const openReq = window.indexedDB.open("depth-prototype-db", 2);
        openReq.onupgradeneeded = () => {
          const db = openReq.result;
          if (!db.objectStoreNames.contains("preferences")) {
            db.createObjectStore("preferences");
          }
          if (!db.objectStoreNames.contains("attempts")) {
            db.createObjectStore("attempts", { keyPath: "id" });
          }
        };
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction("attempts", "readwrite");
          const store = tx.objectStore("attempts");
          for (const attempt of attempts) {
            store.put(attempt);
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        openReq.onerror = () => reject(openReq.error);
      });
    }, allAttempts);

    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const todayPanel = page.getByTestId("today-panel");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(todayPanel).toBeVisible();

    const completeCard = todayPanel.getByTestId("today-queue-complete");
    await expect(completeCard).toBeVisible();
    await expect(completeCard).toContainText("All 288 questions covered");
    await expect(todayPanel.getByTestId("today-open-question")).toHaveCount(0);

    // Actionable completion buttons work directly
    await completeCard.getByTestId("today-complete-all-problems").click();
    await expect(page.getByTestId("sequence-row-lc-485")).toBeVisible();

    await completeCard.getByTestId("today-complete-roadmap").click();
    await expect(page.getByTestId("roadmap-canvas")).toBeVisible();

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
    await page.getByTestId("today-open-question").click();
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

  test("surfaces remaining time adjacent to Start session, handles learner without a start date, and toggles the study journal", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const todayPanel = page.getByTestId("today-panel");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(todayPanel).toBeVisible();

    const header = todayPanel.getByTestId("today-queue-header");
    await expect(header).toHaveAttribute("data-day-status", "no-start-date");
    await expect(header.getByTestId("today-remaining-time")).toContainText("m left");
    await expect(header.getByTestId("today-start-session")).toContainText("Start session");
    await expect(header.getByTestId("today-no-start-date-note")).toBeVisible();

    await expect(todayPanel.getByTestId("today-reflection-group")).toBeVisible();
    const journal = todayPanel.getByTestId("today-study-journal");
    await expect(journal).toBeVisible();
    await journal.getByTestId("today-journal-toggle").click();
    await expect(journal.getByTestId("today-journal-empty")).toBeVisible();

    expect(runtimeErrors).toEqual([]);
  });
});
