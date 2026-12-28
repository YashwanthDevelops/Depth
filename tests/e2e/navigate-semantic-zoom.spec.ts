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

async function waitForViewportStable(page: Page): Promise<ParsedViewport> {
  const canvas = page.getByTestId("roadmap-canvas");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

  let previous = await readViewport(page);
  let stableSamples = 0;
  await expect
    .poll(
      async () => {
        const current = await readViewport(page);
        const stable =
          Math.abs(current.x - previous.x) < 0.5 &&
          Math.abs(current.y - previous.y) < 0.5 &&
          Math.abs(current.zoom - previous.zoom) < 0.005;
        previous = current;
        // The first poll runs immediately and can land in the same animation frame.
        stableSamples = stable ? stableSamples + 1 : 0;
        return stableSamples >= 3;
      },
      { intervals: [60, 80, 100], timeout: 5000 },
    )
    .toBe(true);

  await expect(canvas).toHaveAttribute("data-viewport-persisted", "true");
  return readViewport(page);
}

async function expectRestoredViewport(
  page: Page,
  expectedViewMode: "dependency" | "study-path",
  expectedScale: "overview" | "detail",
  expectedViewport: ParsedViewport,
): Promise<void> {
  const canvas = page.getByTestId("roadmap-canvas");
  await page.reload();
  const restored = await waitForViewportStable(page);

  await expect(canvas).toHaveAttribute("data-view-mode", expectedViewMode);
  await expect(canvas).toHaveAttribute("data-zoom-scale", expectedScale);
  expect(Math.abs(restored.x - expectedViewport.x)).toBeLessThan(2);
  expect(Math.abs(restored.y - expectedViewport.y)).toBeLessThan(2);
  expect(Math.abs(restored.zoom - expectedViewport.zoom)).toBeLessThan(0.02);
}

test("refresh keeps the last expanded Study Path branch in the viewport", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForViewportStable(page);
  await page.getByRole("tab", { name: "Study path" }).click();
  for (const step of [1, 4, 10, 13, 18, 21, 23, 24, 26]) {
    const toggle = page.getByTestId(`study-step-expand-toggle-${step}`);
    await toggle.dispatchEvent("click");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await waitForViewportStable(page);
  }
  await page.keyboard.press("+");
  const before = await waitForViewportStable(page);
  const lastStep = page.getByTestId("study-step-node-26");
  await expect(lastStep).toBeInViewport();
  await page.reload();
  const after = await waitForViewportStable(page);
  await expect(lastStep).toBeInViewport();
  await expect(page.locator('[data-parent-node-id="study-step-26"]')).toHaveCount(7);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});

async function expectNoVerticalOverflow(page: Page, testIds: readonly string[]): Promise<void> {
  for (const testId of testIds) {
    const metrics = await page.getByTestId(testId).evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  }
}

test.describe("Canvas navigation with semantic zoom", () => {
  test("fits the full tree on first visit, suppresses and restores children across overview/detail zoom, remembers minimap visibility, and restores view and viewport on reload", async ({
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
    await waitForViewportStable(page);

    const toolbar = canvas.getByRole("toolbar", { name: "Roadmap canvas navigation" });
    await expect(toolbar).toBeVisible();

    const panLeftBtn = toolbar.getByRole("button", { name: "Pan left" });
    const panUpBtn = toolbar.getByRole("button", { name: "Pan up" });
    const panDownBtn = toolbar.getByRole("button", { name: "Pan down" });
    const panRightBtn = toolbar.getByRole("button", { name: "Pan right" });
    const zoomOutBtn = toolbar.getByRole("button", { name: "Zoom out" });
    const zoomInBtn = toolbar.getByRole("button", { name: "Zoom in" });
    const fitViewBtn = toolbar.getByRole("button", { name: "Fit view" });
    const locateBtn = toolbar.getByRole("button", { name: /Locate Arrays/i });
    const minimapBtn = toolbar.getByRole("button", { name: "Toggle minimap" });
    const focusBtn = toolbar.getByRole("button", { name: "Canvas focus" });
    const zoomIndicator = toolbar.getByTestId("roadmap-zoom-indicator");

    await expect(panLeftBtn).toBeVisible();
    await expect(panUpBtn).toBeVisible();
    await expect(panDownBtn).toBeVisible();
    await expect(panRightBtn).toBeVisible();
    await expect(zoomOutBtn).toBeVisible();
    await expect(zoomInBtn).toBeVisible();
    await expect(fitViewBtn).toBeVisible();
    await expect(locateBtn).toBeVisible();
    await expect(minimapBtn).toBeVisible();
    await expect(focusBtn).toBeVisible();

    // Minimap defaults off on first visit
    await expect(minimapBtn).toHaveAttribute("aria-pressed", "false");
    await expect(canvas).toHaveAttribute("data-minimap-visible", "false");
    await expect(canvas.locator(".react-flow__minimap")).toHaveCount(0);

    // Floating toolbar controls expose tooltips on keyboard focus
    await locateBtn.focus();
    await expect(page.getByTestId("toolbar-tooltip-locate")).toBeVisible();
    await expect(page.getByTestId("toolbar-tooltip-locate")).toContainText("Locate Arrays (C)");

    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    await expect(canvas.getByTestId("topic-overview-progress-topic-1")).toBeVisible();
    await locateBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    await expect(zoomIndicator).toContainText("Detail");

    const arraysNode = canvas.getByTestId("topic-node-topic-1");
    await expect(arraysNode).toHaveAttribute("data-zoom-scale", "detail");
    await expect(arraysNode).toBeInViewport();
    await expect(canvas.getByTestId("topic-node-topic-2")).toBeInViewport();
    await expect(arraysNode.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");
    await expect(arraysNode.getByTestId("topic-progress-bars-topic-1")).toBeVisible();
    await expect(arraysNode.getByTestId("topic-progress-bars-topic-1")).toContainText("0/12");
    await expect(arraysNode.getByTestId("topic-progress-bars-topic-1")).toContainText("0%");
    await expect(
      arraysNode.getByTestId("topic-progress-bars-topic-1").getByRole("progressbar"),
    ).toBeVisible();
    await expect(canvas.getByTestId("topic-next-badge-topic-2")).toHaveCount(0);
    await expectNoVerticalOverflow(page, [
      "topic-node-topic-1",
      "topic-node-topic-7",
      "topic-node-topic-11",
      "topic-node-topic-25",
    ]);

    // 2. Locate centers cleanly at detail focus zoom; zoom in/out and rapid keyboard pan work cleanly
    await locateBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    const viewportAtCenter = await waitForViewportStable(page);

    await zoomInBtn.click();
    await expect
      .poll(async () => (await readViewport(page)).zoom)
      .toBeGreaterThan(viewportAtCenter.zoom + 0.15);
    const viewportAfterZoomIn = await waitForViewportStable(page);

    await zoomOutBtn.click();
    await expect
      .poll(async () => (await readViewport(page)).zoom)
      .toBeLessThan(viewportAfterZoomIn.zoom - 0.15);
    const viewportAfterZoomOut = await waitForViewportStable(page);

    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await expect
      .poll(async () => (await readViewport(page)).x)
      .toBeLessThan(viewportAfterZoomOut.x - 100);
    await expect
      .poll(async () => (await readViewport(page)).y)
      .toBeLessThan(viewportAfterZoomOut.y - 100);
    const viewportAfterRapidPan = await waitForViewportStable(page);

    // 3. Toggle minimap on and verify reload restores both viewport and minimap visibility
    await minimapBtn.click();
    await expect(minimapBtn).toHaveAttribute("aria-pressed", "true");
    await expect(canvas).toHaveAttribute("data-minimap-visible", "true");
    await expect(canvas.locator(".react-flow__minimap")).toBeVisible();

    await expectRestoredViewport(page, "dependency", "detail", viewportAfterRapidPan);
    await expect(minimapBtn).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.locator(".react-flow__minimap")).toBeVisible();

    // 4. Expand Arrays, zoom out to overview (labeled progress rings + children suppressed), and zoom back in (children restored)
    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    await expect(canvas.getByTestId("subtopic-node-topic-1-running-state")).toBeVisible();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await locateBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    await waitForViewportStable(page);

    const runningStateSubtopic = canvas.getByTestId("subtopic-node-topic-1-running-state");
    await expect(runningStateSubtopic).toHaveAttribute("data-zoom-scale", "detail");
    await expect(
      runningStateSubtopic.getByTestId("subtopic-next-badge-topic-1-running-state"),
    ).toHaveText("Next");
    await expect(
      runningStateSubtopic.getByTestId("subtopic-progress-bars-topic-1-running-state"),
    ).toBeVisible();
    await expect(runningStateSubtopic).toContainText("0/7");
    await expectNoVerticalOverflow(page, ["subtopic-node-topic-1-running-state"]);

    // Fit view moves to distant overview: labeled progress rings appear and expanded children are suppressed
    await fitViewBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    await expect(zoomIndicator).toContainText("Overview");
    await waitForViewportStable(page);
    await expect(arraysNode.getByTestId("progress-ring")).toBeVisible();
    await expect(arraysNode.getByTestId("topic-overview-progress-topic-1")).toHaveText("0%");
    await expect(arraysNode.getByTestId("topic-progress-bars-topic-1")).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-children-suppressed", "true");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-1-"]')).toHaveCount(0);

    // Zooming back in via Locate restores the hidden Arrays children automatically
    await locateBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    await expect(canvas).toHaveAttribute("data-children-suppressed", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-1-"]')).toHaveCount(3);
    await expect(runningStateSubtopic).toBeVisible();

    // 5. Toolbar Focus button hides sidebars and exits cleanly
    await focusBtn.click();
    await expect(page.getByTestId("primary-nav-rail")).toBeHidden();
    await expect(page.getByTestId("context-panel-aside")).toBeHidden();
    await expect(toolbar.getByTestId("roadmap-focus-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await toolbar.getByTestId("roadmap-focus-toggle").click();
    await expect(page.getByTestId("primary-nav-rail")).toBeVisible();
    await expect(page.getByTestId("context-panel-aside")).toBeVisible();

    // 6. Switch to Study path view, select Return to Strings (Step 9), locate Step 9 (not Step 2), and verify reload restoration
    await canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Study path" })
      .click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    await waitForViewportStable(page);

    await fitViewBtn.click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    const stringsReturnStep = canvas.getByTestId("study-step-node-9");
    await stringsReturnStep.click();
    await toolbar.getByRole("button", { name: /Locate Strings/i }).click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    const savedStudyViewport = await waitForViewportStable(page);

    // Step 9 (Return to Strings) sits centered inside the canvas viewport rather than jumping back to Step 2
    const canvasBox = await canvas.boundingBox();
    const step9Box = await stringsReturnStep.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(step9Box).not.toBeNull();
    const step9CenterX = step9Box!.x + step9Box!.width / 2;
    const canvasCenterX = canvasBox!.x + canvasBox!.width / 2;
    expect(Math.abs(step9CenterX - canvasCenterX)).toBeLessThan(40);

    await expect(stringsReturnStep.getByTestId("study-step-progress-bars-9")).toContainText(
      "0/1",
    );
    await expect(stringsReturnStep.getByTestId("study-step-progress-bars-9")).toContainText(
      "0%",
    );
    await expectNoVerticalOverflow(page, [
      "study-step-node-1",
      "study-step-node-7",
      "study-step-node-9",
    ]);

    // Reload restores Study path view and exact detail viewport
    await expectRestoredViewport(page, "study-path", "detail", savedStudyViewport);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("supports keyboard navigation for pan, zoom, fit, locate, minimap, and respects prefers-reduced-motion", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toBeVisible();
    await waitForViewportStable(page);

    await expect(canvas).toHaveAttribute("data-reduced-motion", "true");
    await expect(page.locator('.react-flow__node-topic[data-id="topic-1"]')).toHaveCSS(
      "transition-duration",
      "0s",
    );
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");

    // Keyboard '0' fits the full roadmap to overview scale
    await page.keyboard.press("0");
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");

    // Keyboard 'c' locates current topic (Arrays) immediately into detail scale under reduced motion
    await page.keyboard.press("c");
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    await expect(canvas.getByTestId("topic-progress-bars-topic-1")).toBeVisible();

    const centeredViewport = await readViewport(page);

    // Keyboard arrow keys pan the canvas without dragging
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await expect
      .poll(async () => (await readViewport(page)).x)
      .toBeLessThan(centeredViewport.x - 100);
    await expect
      .poll(async () => (await readViewport(page)).y)
      .toBeLessThan(centeredViewport.y - 100);
    const pannedViewport = await readViewport(page);

    // Keyboard '+' and '-' zoom in and out
    await page.keyboard.press("+");
    await expect
      .poll(async () => (await readViewport(page)).zoom)
      .toBeGreaterThan(pannedViewport.zoom + 0.15);
    const zoomedInViewport = await readViewport(page);

    await page.keyboard.press("-");
    await expect
      .poll(async () => (await readViewport(page)).zoom)
      .toBeLessThan(zoomedInViewport.zoom - 0.15);

    // Keyboard 'g' toggles minimap visibility
    await expect(canvas.locator(".react-flow__minimap")).toHaveCount(0);
    await page.keyboard.press("g");
    await expect(canvas.locator(".react-flow__minimap")).toBeVisible();
    await page.keyboard.press("g");
    await expect(canvas.locator(".react-flow__minimap")).toHaveCount(0);

    // Keyboard '0' fits the full roadmap back to overview scale
    await page.keyboard.press("0");
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");

    // Arrow keys inside the view switcher tablist still switch tabs instead of panning
    const dependencyTab = canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Dependency" });
    await dependencyTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    // Native button activation via keyboard Enter on Locate works cleanly
    const locateBtn = canvas.getByTestId("roadmap-center-current");
    await locateBtn.focus();
    await expect(locateBtn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    const beforeReload = await waitForViewportStable(page);

    await expectRestoredViewport(page, "study-path", "detail", beforeReload);

    expect(runtimeErrors).toEqual([]);
  });
});

for (const width of [390, 1440]) {
  test(`first entry fits every topic at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    if (width === 390) {
      await page.getByTestId("mobile-nav-trigger").click();
      await page.getByTestId("mobile-nav-drawer").getByRole("button", { name: "Roadmap" }).click();
    }
    await waitForViewportStable(page);
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas.getByTestId("progress-ring")).toHaveCount(25);
    const clipped = await canvas.evaluate((root) => {
      const bounds = root.getBoundingClientRect();
      return Array.from(root.querySelectorAll('[data-testid^="topic-node-"]')).filter((node) => {
        const card = node.getBoundingClientRect();
        return card.left < bounds.left || card.right > bounds.right ||
          card.top < bounds.top || card.bottom > bounds.bottom;
      }).length;
    });
    expect(clipped).toBe(0);
  });
}
