import { expect, test, type Page } from "@playwright/test";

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

test.describe("Simplified topic cards and progress connections (#20)", () => {
  test("renders 200x100 starting cards with name, thin bar, fraction, percentage, and clean wrapping for long names", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // Center into detail scale to inspect normal topic cards
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");

    const cardAudit = await page.evaluate(() => {
      const ids = ["topic-1", "topic-7", "topic-11", "topic-19", "topic-25"];
      return ids.map((id) => {
        const card = document.querySelector<HTMLElement>(`[data-testid="topic-node-${id}"]`)!;
        const title = card.querySelector("h2")!;
        const bar = card.querySelector<HTMLElement>('[role="progressbar"]')!;
        return {
          id,
          offsetWidth: card.offsetWidth,
          offsetHeight: card.offsetHeight,
          scrollHeight: card.scrollHeight,
          clientHeight: card.clientHeight,
          scrollWidth: card.scrollWidth,
          clientWidth: card.clientWidth,
          titleText: title.textContent?.trim() ?? "",
          titleTextOverflow: getComputedStyle(title).textOverflow,
          barHeight: bar.offsetHeight,
        };
      });
    });

    for (const card of cardAudit) {
      expect(card.offsetWidth).toBe(200);
      expect(card.offsetHeight).toBe(100);
      expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight + 1);
      expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
      expect(card.titleTextOverflow).not.toBe("ellipsis");
      expect(card.barHeight).toBe(4);
    }

    const arraysCard = canvas.getByTestId("topic-node-topic-1");
    await expect(arraysCard).toContainText("Arrays");
    await expect(arraysCard).toContainText("0/12");
    await expect(arraysCard).toContainText("0%");
    await expect(arraysCard.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");

    const prefixSumsCard = canvas.getByTestId("topic-node-topic-7");
    await expect(prefixSumsCard).toContainText("Prefix sums and range updates");
    await expect(prefixSumsCard).toContainText("0/14");
    await expect(prefixSumsCard).toContainText("0%");

    expect(runtimeErrors).toEqual([]);
  });

  test("distinguishes Next label, selection outline, and keyboard focus ring independently and together", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // Arrays is recommended (Next label), not yet selected
    const arraysCard = canvas.getByTestId("topic-node-topic-1");
    const stringsCard = canvas.getByTestId("topic-node-topic-2");
    const hashingFlowNode = page.locator('.react-flow__node-topic[data-id="topic-3"]');

    await expect(arraysCard.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");
    await expect(stringsCard.getByTestId("topic-next-badge-topic-2")).toHaveCount(0);

    // Select Strings (outline in muted blue #7FA2D6, no Next label)
    await stringsCard.click();
    await page.locator("header").hover();
    await expect(stringsCard).toHaveAttribute("data-selected", "true");
    await expect(stringsCard).toHaveCSS("border-top-color", "rgb(127, 162, 214)");
    await expect(arraysCard).toHaveAttribute("data-selected", "false");

    // Keyboard-focus Hashing via real Tab navigation -> separate #E6EAF0 :focus-visible ring
    const stringsToggle = canvas.getByTestId("topic-expand-toggle-topic-2");
    await stringsToggle.focus();
    await page.keyboard.press("Tab");
    await expect(hashingFlowNode).toBeFocused();
    await expect(hashingFlowNode).toHaveCSS("outline-style", "solid");
    await expect(hashingFlowNode).toHaveCSS("outline-color", "rgb(230, 234, 240)");
    await expect(hashingFlowNode).toHaveCSS("outline-width", "2px");

    // All three can coexist on Arrays simultaneously: Next label + blue selection outline + outer focus ring
    await arraysCard.click();
    const arraysFlowNode = page.locator('.react-flow__node-topic[data-id="topic-1"]');
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(arraysFlowNode).toBeFocused();
    await expect(arraysCard.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");
    await expect(arraysCard).toHaveAttribute("data-selected", "true");
    await expect(arraysCard).toHaveCSS("border-top-color", "rgb(127, 162, 214)");
    await expect(arraysFlowNode).toHaveCSS("outline-style", "solid");
    await expect(arraysFlowNode).toHaveCSS("outline-color", "rgb(230, 234, 240)");

    expect(runtimeErrors).toEqual([]);
  });

  test("colors connections neutral, muted blue, and subdued green by progress, highlights selected paths, and animates changes briefly", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    const shell = page.getByTestId("depth-shell");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    const arraysToStringsEdge = canvas.getByTestId("roadmap-edge-edge-topic-1-to-topic-2");
    const arraysToStringsPath = arraysToStringsEdge.locator("path.react-flow__edge-path");
    const bstIncomingEdge = canvas.getByTestId("roadmap-edge-edge-topic-20-to-topic-21");
    const bstIncomingPath = bstIncomingEdge.locator("path.react-flow__edge-path");

    // 1. Fresh roadmap: unvisited neutral edge (#364050)
    await expect(arraysToStringsEdge).toHaveAttribute("data-progress-state", "unvisited");
    await expect(arraysToStringsPath).toHaveCSS("stroke", "rgb(54, 64, 80)");

    // 2. Selecting Binary search trees highlights its prerequisite path in stronger blue (#7FA2D6) even after pointer leaves
    await canvas.getByTestId("topic-node-topic-21").click();
    await page.locator("header").hover();
    await expect(canvas).toHaveAttribute("data-traced-topic", "");
    await expect(bstIncomingEdge).toHaveAttribute("data-selected-path", "true");
    await expect(bstIncomingPath).toHaveCSS("stroke", "rgb(127, 162, 214)");
    await expect(arraysToStringsEdge).toHaveAttribute("data-selected-path", "false");

    // Close topic details to clear selection and blur restored node focus
    await page.getByRole("button", { name: "Close topic details" }).click();
    await page.getByTestId("toggle-left-rail").focus();
    await expect(bstIncomingEdge).toHaveAttribute("data-selected-path", "false");
    await expect(bstIncomingPath).toHaveCSS("stroke", "rgb(54, 64, 80)");

    // 3. Record 1 attempt in Arrays -> Arrays->Strings transitions to muted blue (#5E7CA8) with brief stroke transition
    await arraysToStringsPath.evaluate((path) => {
      path.addEventListener("transitionstart", (event) => {
        if ((event as TransitionEvent).propertyName === "stroke") {
          path.setAttribute("data-stroke-transitioned", "yes");
        }
      });
    });

    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    const indexPlacementSubtopic = canvas.getByTestId("subtopic-node-topic-1-index-placement");
    await indexPlacementSubtopic.click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-index-placement");

    const rowTriggers = drawer.locator('[data-testid^="question-trigger-"]');
    await expect(rowTriggers).toHaveCount(3);
    await rowTriggers.nth(0).click();
    await drawer.getByRole("button", { name: "Solved with help", exact: true }).click();

    await expect(arraysToStringsEdge).toHaveAttribute("data-progress-state", "in-progress");
    await expect(arraysToStringsPath).toHaveAttribute("data-stroke-transitioned", "yes");

    // 4. Complete the remaining Index placement problems -> its branch edge turns subdued green (#4E8A6A)
    await rowTriggers.nth(1).click();
    await drawer.getByRole("button", { name: "Solved with help", exact: true }).click();
    await rowTriggers.nth(2).click();
    await drawer.getByRole("button", { name: "Solved with help", exact: true }).click();
    // Dismiss subtopic drawer back to Today so idle completed green is visible on the branch edge
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await page.getByTestId("toggle-left-rail").focus();
    await page.locator("header").hover();

    const indexPlacementEdge = canvas.locator(
      '[data-edge-kind="subtopic-branch"][data-target="topic-1-index-placement"]',
    );
    await expect(indexPlacementEdge).toHaveAttribute("data-progress-state", "completed");
    await expect(indexPlacementEdge.locator("path.react-flow__edge-path")).toHaveCSS(
      "stroke",
      "rgb(78, 138, 106)",
    );

    // Fold Arrays -> Arrays->Strings unmutes and displays its muted blue in-progress color (#5E7CA8)
    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    await page.getByTestId("toggle-left-rail").focus();
    await page.locator("header").hover();
    await expect(arraysToStringsPath).toHaveCSS("stroke", "rgb(94, 124, 168)");

    expect(runtimeErrors).toEqual([]);
  });
});
