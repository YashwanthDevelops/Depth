import { expect, test } from "@playwright/test";

test.describe("Desktop navigation and application shell", () => {
  test("defaults to a 56px icon rail with hover and focus labels and remembers the 208px expanded preference on reload", async ({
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
    const shell = page.getByTestId("depth-shell");
    const rail = page.getByTestId("primary-nav-rail");
    const primaryNav = page.getByRole("navigation", { name: "Primary navigation" });

    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // Defaults to 56px compact icon rail
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(56);

    // Shows labels on hover when collapsed
    const problemsButton = primaryNav.getByRole("button", { name: "All Problems" });
    const problemsTooltip = page.getByTestId("rail-tooltip-problems");
    await expect(problemsTooltip).toBeHidden();
    await problemsButton.hover();
    await expect(problemsTooltip).toBeVisible();
    await expect(problemsTooltip).toHaveText("All Problems");

    // Shows labels on keyboard focus and keeps keyboard focus ring visible
    await page.locator("header").hover();
    await expect(problemsTooltip).toBeHidden();

    const todayButton = primaryNav.getByRole("button", { name: "Today" });
    const todayTooltip = page.getByTestId("rail-tooltip-today");
    await page.getByTestId("toggle-left-rail").focus();
    await page.keyboard.press("Tab"); // Roadmap
    await page.keyboard.press("Tab"); // Today
    await expect(todayButton).toBeFocused();
    await expect(todayTooltip).toBeVisible();
    await expect(todayTooltip).toHaveText("Today");
    await expect(todayButton).toHaveCSS("outline-style", "solid");
    await expect(todayButton).toHaveCSS("outline-color", "rgb(230, 234, 240)");
    await expect(todayButton).toHaveCSS("outline-width", "2px");

    // Expanding rail to 208px persists across full page reload
    await page.getByTestId("toggle-left-rail").click();
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(208);

    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(208);

    // Collapsing back to 56px also persists across reload
    await page.getByTestId("toggle-left-rail").click();
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(56);

    expect(runtimeErrors).toEqual([]);
  });

  test("renders a 52px header with functional parent breadcrumbs, hides unfinished destinations and placeholder metrics, and preserves visible keyboard focus", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const header = page.locator("header");
    const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    const primaryNav = page.getByRole("navigation", { name: "Primary navigation" });

    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // 52px header with search and focus controls
    expect(Math.round((await header.boundingBox())?.height ?? 0)).toBe(52);
    await expect(header.getByTestId("command-palette-trigger")).toBeVisible();
    await expect(header.getByRole("button", { name: "Focus mode", exact: true })).toBeVisible();

    // Unfinished destinations and placeholder metrics are hidden
    for (const unfinished of [
      "Revision",
      "Mocks",
      "Analytics",
      "Knowledge Base",
      "Settings",
    ]) {
      await expect(primaryNav.getByRole("button", { name: unfinished })).toHaveCount(0);
    }
    await expect(header.getByLabel("Current streak")).toHaveCount(0);
    await expect(header.getByLabel("Account")).toHaveCount(0);
    await expect(header).not.toContainText("0d");

    // Root breadcrumb on Roadmap
    await expect(breadcrumbs).toHaveText("Roadmap");

    // Opening a subtopic drawer exposes clickable parent breadcrumbs: Roadmap > Arrays > Running state
    await page.getByTestId("today-open-question").click();
    await expect(page.getByTestId("subtopic-question-drawer")).toBeVisible();

    const rootCrumb = breadcrumbs.getByRole("button", { name: "Roadmap" });
    const topicCrumb = breadcrumbs.getByRole("button", { name: "Arrays" });
    await expect(rootCrumb).toBeVisible();
    await expect(topicCrumb).toBeVisible();
    await expect(breadcrumbs.getByTestId("breadcrumb-subtopic-topic-1-running-state")).toHaveText(
      "Running state",
    );

    // Keyboard focus is visible on breadcrumb buttons
    await rootCrumb.focus();
    await page.keyboard.press("Tab");
    await expect(topicCrumb).toBeFocused();
    await expect(topicCrumb).toHaveCSS("outline-style", "solid");
    await expect(topicCrumb).toHaveCSS("outline-color", "rgb(230, 234, 240)");
    await expect(topicCrumb).toHaveCSS("outline-width", "2px");

    // Clicking parent topic breadcrumb returns to TopicDetailPanel
    await topicCrumb.click();
    await expect(page.getByTestId("topic-detail-panel")).toBeVisible();
    await expect(page.getByTestId("subtopic-question-drawer")).toHaveCount(0);
    await expect(breadcrumbs.getByRole("button", { name: "Roadmap" })).toBeVisible();
    await expect(breadcrumbs.getByTestId("breadcrumb-topic-topic-1")).toHaveText("Arrays");

    // Clicking root breadcrumb returns to parent view (restoring Today)
    await breadcrumbs.getByRole("button", { name: "Roadmap" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByTestId("topic-detail-panel")).toHaveCount(0);
    await expect(breadcrumbs).toHaveText("Roadmap");

    // Breadcrumbs also work from All Problems view
    await primaryNav.getByRole("button", { name: "All Problems" }).click();
    await expect(breadcrumbs).toHaveText("All Problems");
    await page.getByTestId("today-open-question").click();
    await expect(breadcrumbs.getByRole("button", { name: "All Problems" })).toBeVisible();
    await expect(breadcrumbs.getByRole("button", { name: "Arrays" })).toBeVisible();
    await breadcrumbs.getByRole("button", { name: "All Problems" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(breadcrumbs).toHaveText("All Problems");
  });
});
