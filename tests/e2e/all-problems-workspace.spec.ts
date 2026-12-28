import { expect, test, type Page } from "@playwright/test";

async function openAllProblemsWorkspace(page: Page): Promise<string[]> {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(msg.text());
    }
  });

  await page.goto("/");
  await expect(page.getByTestId("depth-shell")).toHaveAttribute(
    "data-attempts-hydrated",
    "true",
  );

  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "All Problems" })
    .click();

  const workspace = page.getByTestId("practice-curriculum-view");
  await expect(workspace).toBeVisible();
  await expect(workspace).toHaveAttribute("data-problems-hydrated", "true");
  return runtimeErrors;
}

test.describe("All Problems workspace and advanced filtering", () => {
  test("provides sticky sortable table, opens shared drawer with scroll/focus restoration, and keeps prior experience distinct from current attempts", async ({
    page,
  }) => {
    const runtimeErrors = await openAllProblemsWorkspace(page);

    // Verify shared difficulty and status indicators on rows
    const firstRow = page.getByTestId("sequence-row-lc-485");
    await expect(firstRow).toBeVisible();
    await expect(firstRow.getByTestId("difficulty-indicator-easy")).toBeVisible();
    await expect(
      firstRow.locator('[data-status-symbol="unattempted"]'),
    ).toBeVisible();
    await expect(
      firstRow.locator('[data-prior-experience="true"]'),
    ).toBeVisible();

    // Scroll down and verify the sticky header stays pinned near the top of the scroll viewport
    const scrollContainer = page.getByTestId("problems-scroll-container");
    const header = page.getByTestId("problems-table-header");

    const containerTopBefore = (await scrollContainer.boundingBox())!.y;
    await scrollContainer.evaluate((el) => {
      el.scrollTop = 900;
    });
    const scrolledTop = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(scrolledTop).toBeGreaterThan(500);

    const headerTopAfterScroll = (await header.boundingBox())!.y;
    expect(Math.abs(headerTopAfterScroll - containerTopBefore)).toBeLessThan(30);

    // Open the shared drawer from a scrolled row (LC 485 at top after scrolling back to a known prior-review row, or a mid-list row)
    // First test scroll + focus return from a mid-list row
    const midRowTrigger = page.locator('[data-problems-row-trigger="lc-1044"]');
    await midRowTrigger.scrollIntoViewIfNeeded();
    const scrollBeforeOpen = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(scrollBeforeOpen).toBeGreaterThan(200);

    await midRowTrigger.click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("active-question-source-badge")).toContainText(
      "From All Problems",
    );

    // Close drawer with Escape and verify scroll position and focus return to the same row trigger
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);

    await expect(midRowTrigger).toBeFocused();
    const scrollAfterClose = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollAfterClose - scrollBeforeOpen)).toBeLessThanOrEqual(4);

    // Now open a prior-review question (LC 485), record an attempt, and verify prior experience and current attempt stay distinct
    const priorRowTrigger = page.locator('[data-problems-row-trigger="lc-485"]');
    await priorRowTrigger.scrollIntoViewIfNeeded();
    await priorRowTrigger.click();

    await expect(drawer).toBeVisible();
    await drawer
      .getByTestId("record-attempt-lc-485-confident_and_optimal")
      .click();

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(priorRowTrigger).toBeFocused();

    // Verify both the new attempt outcome AND the prior Review badge remain visible and distinct
    await expect(firstRow).toHaveAttribute(
      "data-latest-outcome",
      "confident_and_optimal",
    );
    await expect(firstRow).toHaveAttribute("data-prior-review", "true");
    await expect(
      firstRow.locator('[data-attempt-outcome="confident_and_optimal"]'),
    ).toBeVisible();
    await expect(
      firstRow.locator('[data-prior-experience="true"]'),
    ).toBeVisible();

    expect(runtimeErrors).toEqual([]);
  });

  test("combines all 6 filter facets, shows chips and actionable empty state, and persists filters and sorting across reload", async ({
    page,
  }) => {
    const runtimeErrors = await openAllProblemsWorkspace(page);

    // Seed one attempt on LC 485 (Arrays -> Running state, Easy, priorReview: true) so outcome & status filters have real matches
    await page.locator('[data-problems-row-trigger="lc-485"]').click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await drawer.getByTestId("record-attempt-lc-485-solved_with_help").click();
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);

    // Combine all 6 filter facets to match LC 485 uniquely
    await page.getByTestId("filter-topic").selectOption("topic-1");
    await page.getByTestId("filter-subtopic").selectOption("topic-1-running-state");
    await page.getByTestId("filter-difficulty").selectOption("Easy");
    await page.getByTestId("filter-attempt-status").selectOption("attempted");
    await page.getByTestId("filter-latest-outcome").selectOption("solved_with_help");
    await page.getByTestId("filter-previous-experience").selectOption("prior_review");

    await expect(page.getByTestId("problems-match-count")).toContainText(
      "Showing 1 of 288 problem",
    );
    await expect(
      page.locator('tbody tr[data-testid^="sequence-row-"]'),
    ).toHaveCount(1);
    await expect(page.getByTestId("sequence-row-lc-485")).toBeVisible();

    // Verify all 6 removable chips and Clear all button are visible
    await expect(page.getByTestId("filter-chip-topic")).toBeVisible();
    await expect(page.getByTestId("filter-chip-subtopic")).toBeVisible();
    await expect(page.getByTestId("filter-chip-difficulty")).toBeVisible();
    await expect(page.getByTestId("filter-chip-attemptStatus")).toBeVisible();
    await expect(page.getByTestId("filter-chip-latestOutcome")).toBeVisible();
    await expect(page.getByTestId("filter-chip-previousExperience")).toBeVisible();
    await expect(page.getByTestId("clear-all-filters")).toBeVisible();

    // Create an impossible combination (unattempted + solved_with_help) and verify actionable empty state + recovery
    await page.getByTestId("filter-attempt-status").selectOption("unattempted");
    await expect(page.getByTestId("problems-match-count")).toContainText(
      "Showing 0 of 288 problems",
    );
    const emptyState = page.getByTestId("problems-empty-state");
    await expect(emptyState).toBeVisible();

    // Recover from zero matches by removing the conflicting latestOutcome chip directly from the empty state
    await page.getByTestId("empty-remove-chip-latestOutcome").click();
    await expect(emptyState).toHaveCount(0);
    // Remaining in Arrays -> Running state, Easy, unattempted, prior_review: LC 121 and LC 169
    await expect(page.getByTestId("problems-match-count")).toContainText(
      "Showing 2 of 288 problems",
    );

    // Sort by Question title descending and verify row order
    const titleSortBtn = page.getByTestId("sort-col-title");
    await titleSortBtn.click(); // asc
    await expect(titleSortBtn.locator("..")).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await titleSortBtn.click(); // desc
    await expect(titleSortBtn.locator("..")).toHaveAttribute(
      "aria-sort",
      "descending",
    );

    const orderedBeforeReload = await page
      .locator('tbody tr[data-testid^="sequence-row-"]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid")));
    expect(orderedBeforeReload).toEqual([
      "sequence-row-lc-169", // Majority Element
      "sequence-row-lc-121", // Best Time to Buy and Sell Stock
    ]);

    // Reload page and confirm filters and sort persist cleanly
    await page.reload();
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "All Problems" })
      .click();
    await expect(page.getByTestId("practice-curriculum-view")).toHaveAttribute(
      "data-problems-hydrated",
      "true",
    );

    await expect(page.getByTestId("problems-match-count")).toContainText(
      "Showing 2 of 288 problems",
    );
    await expect(page.getByTestId("sort-col-title").locator("..")).toHaveAttribute(
      "aria-sort",
      "descending",
    );
    const orderedAfterReload = await page
      .locator('tbody tr[data-testid^="sequence-row-"]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid")));
    expect(orderedAfterReload).toEqual(orderedBeforeReload);

    // Clear all restores full 288-problem list
    await page.getByTestId("clear-all-filters").click();
    await expect(page.getByTestId("problems-match-count")).toContainText(
      "Showing 288 of 288 problems",
    );
    await expect(page.getByTestId("active-filter-chips")).toHaveCount(0);

    expect(runtimeErrors).toEqual([]);
  });
});

test("grouped search recovers and returns keyboard focus across the full list", async ({ page }) => {
  const errors = await openAllProblemsWorkspace(page);
  await page.getByRole("tab", { name: "By topic" }).click();
  const rows = page.getByTestId("curriculum-topics-view").getByRole("button", { name: "Max Consecutive Ones", exact: true });
  const search = page.getByRole("searchbox", { name: "Search problems" });
  await search.fill("LC 485");
  await expect(rows).toBeVisible();
  await expect(page.getByTestId("problems-match-count")).toContainText("Showing 1 of 288");
  await search.fill("no-such-practice-problem");
  await page.getByTestId("empty-remove-chip-query").click();
  const triggers = page.locator("[data-problems-row-trigger]");
  await rows.press("End");
  await expect(triggers.last()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(triggers.nth(286)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("subtopic-question-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(triggers.nth(286)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(rows).toBeFocused();
  expect(errors).toEqual([]);
});

test("grouped results fit desktop and mobile with filters visible", async ({ page }) => {
  await openAllProblemsWorkspace(page);
  await page.getByRole("tab", { name: "By topic" }).click();
  await page.getByRole("searchbox", { name: "Search problems" }).fill("Running state");
  const list = page.getByTestId("problems-scroll-container");
  await expect(list.getByTestId("topic-question-row-lc-485")).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (width === 390) {
      await page.getByTestId("mobile-nav-trigger").click();
      await page.getByTestId("mobile-nav-drawer").getByRole("button", { name: "All Problems" }).click();
      await page.getByRole("tab", { name: "By topic" }).click();
    }
    await expect(page.getByTestId("problems-search-input")).toBeInViewport();
    await expect(page.getByTestId("filter-previous-experience")).toBeInViewport();
    await expect(list.getByTestId("topic-question-row-lc-485")).toBeInViewport();
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({
      path: `design/evidence/74/grouped-${width}.png`,
      animations: "disabled",
      mask: [list.locator("[data-problems-row-trigger]")],
      maskColor: "#78869a",
    });
  }
});

test("sorts within subtopics before and after search and persists grouped sort and query", async ({ page }) => {
  await openAllProblemsWorkspace(page);
  await page.getByTestId("sort-col-topic").click();
  await page.getByRole("tab", { name: "By topic" }).click();
  const group = page.getByTestId("curriculum-subtopic-topic-1-running-state");
  const titles = group.locator("[data-problems-row-trigger]");
  const sort = page.getByLabel("Sort within subtopics");
  const directionButton = page.getByTestId("problems-grouped-sort-direction");

  await expect(sort).toHaveValue("sequence");
  await expect(directionButton).toHaveText("\u2191");
  await sort.selectOption("title");
  const sorted = await titles.allTextContents();
  expect(sorted.length).toBeGreaterThan(1);
  expect(sorted).toEqual([...sorted].sort((a, b) => a.localeCompare(b)));

  const search = page.getByRole("searchbox", { name: "Search problems" });
  await search.fill("Running state");
  await directionButton.click();
  await expect(directionButton).toHaveAttribute("aria-label", "Sort ascending");
  await expect(directionButton).toHaveText("\u2193");
  await expect(titles).toHaveText([...sorted].reverse());

  await page.reload();
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "All Problems" })
    .click();
  await expect(page.getByTestId("practice-curriculum-view")).toHaveAttribute(
    "data-problems-hydrated",
    "true",
  );
  await page.getByRole("tab", { name: "By topic" }).click();
  await expect(page.getByTestId("problems-search-input")).toHaveValue("Running state");
  await expect(page.getByLabel("Sort within subtopics")).toHaveValue("title");
  await expect(page.getByTestId("problems-grouped-sort-direction")).toHaveText("\u2193");
  await expect(
    page
      .getByTestId("curriculum-subtopic-topic-1-running-state")
      .locator("[data-problems-row-trigger]"),
  ).toHaveText([...sorted].reverse());
});
