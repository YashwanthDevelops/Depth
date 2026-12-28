import { expect, test, type Page } from "@playwright/test";

interface DomRectBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ViewportTransform {
  x: number;
  y: number;
  zoom: number;
}

function boxesOverlap(a: DomRectBox, b: DomRectBox): boolean {
  // 1px tolerance for subpixel CSS transform rounding
  const eps = 1;
  return (
    a.x + eps < b.x + b.width &&
    a.x + a.width > b.x + eps &&
    a.y + eps < b.y + b.height &&
    a.y + a.height > b.y + eps
  );
}

async function readRenderedBoxes(page: Page, selector: string): Promise<DomRectBox[]> {
  return page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        id: element.getAttribute("data-testid") ?? "",
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
    }),
  );
}

async function readViewport(page: Page): Promise<ViewportTransform> {
  return page.locator(".react-flow__viewport").evaluate((element) => {
    const transform = getComputedStyle(element).transform;
    const match = transform.match(/matrix\(([^)]+)\)/);
    if (!match) {
      return { x: 0, y: 0, zoom: 1 };
    }
    const parts = match[1].split(",").map((value) => Number.parseFloat(value.trim()));
    return {
      zoom: parts[0] ?? 1,
      x: parts[4] ?? 0,
      y: parts[5] ?? 0,
    };
  });
}

async function waitForReflowToSettle(page: Page): Promise<void> {
  await page.waitForTimeout(350);
}

test.describe("Reduce crowding during topic expansion (#21)", () => {
  test("folds the previous branch when opening another, folds when selecting the parent again, keeps Today visible, shows compact subtopics with fractions and Next, fades unrelated borders/edges while keeping labels and direct prerequisites readable, and fits all seven DP groups without overlap", async ({
    page,
  }) => {
    test.setTimeout(60_000);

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
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);

    // 1. Expand Sorting (topic-4): keeps Today visible, shows 1 compact subtopic with name and fraction
    const sortingToggle = canvas.getByTestId("topic-expand-toggle-topic-4");
    await sortingToggle.click();

    await expect(sortingToggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByTestId("topic-node-topic-4")).toHaveAttribute("data-expanded", "true");
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByTestId("topic-detail-panel")).toHaveCount(0);

    const sortingSubtopic = canvas.getByTestId("subtopic-node-topic-4-ordering-and-partitioning");
    await expect(sortingSubtopic).toBeVisible();
    await expect(sortingSubtopic).toContainText("Ordering and partitioning");
    await expect(sortingSubtopic).toContainText("0/6");
    await expect(sortingSubtopic.getByTestId("subtopic-next-badge-topic-4-ordering-and-partitioning")).toHaveCount(0);
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(1);
    await expect(canvas.locator('[data-edge-kind="internal-study-path"]')).toHaveCount(0);

    // 2. Opening Arrays (topic-1) folds Sorting, keeps Today visible, and shows Next only on Running state
    const arraysToggle = canvas.getByTestId("topic-expand-toggle-topic-1");
    await arraysToggle.click();

    await expect(sortingToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-4-"]')).toHaveCount(0);
    await expect(arraysToggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-1-"]')).toHaveCount(3);
    await expect(page.getByTestId("today-panel")).toBeVisible();

    const runningState = canvas.getByTestId("subtopic-node-topic-1-running-state");
    const indexPlacement = canvas.getByTestId("subtopic-node-topic-1-index-placement");
    const inPlaceOrdering = canvas.getByTestId("subtopic-node-topic-1-in-place-ordering");

    await expect(runningState).toContainText("Running state");
    await expect(runningState).toContainText("0/7");
    await expect(runningState.getByTestId("subtopic-next-badge-topic-1-running-state")).toHaveText("Next");

    await expect(indexPlacement).toContainText("Index placement");
    await expect(indexPlacement).toContainText("0/3");
    await expect(indexPlacement.getByTestId("subtopic-next-badge-topic-1-index-placement")).toHaveCount(0);

    await expect(inPlaceOrdering).toContainText("In-place ordering");
    await expect(inPlaceOrdering).toContainText("0/2");
    await expect(inPlaceOrdering.getByTestId("subtopic-next-badge-topic-1-in-place-ordering")).toHaveCount(0);

    // 3. Selecting the expanded parent card again (including realistic human click hold >16ms) folds it and keeps Today visible
    await canvas.getByTestId("topic-node-topic-1").click({ delay: 80 });
    await expect(arraysToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByTestId("topic-detail-panel")).toHaveCount(0);

    // Keyboard Enter on an expanded parent also folds it cleanly
    await arraysToggle.click();
    await expect(arraysToggle).toHaveAttribute("aria-expanded", "true");
    const arraysFlowNode = page.locator('.react-flow__node-topic[data-id="topic-1"]');
    await arraysFlowNode.focus();
    await page.keyboard.press("Enter");
    await expect(arraysToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // 4. Keyboard expand Dynamic Programming (topic-25): fits all 7 DP groups without overlap, retains focus and Tab order
    const dpToggle = canvas.getByTestId("topic-expand-toggle-topic-25");
    await dpToggle.focus();
    await expect(dpToggle).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(dpToggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByTestId("topic-node-topic-25")).toHaveAttribute("data-expanded", "true");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await waitForReflowToSettle(page);

    // Focus stays retained on the toggle control and Tab enters Linear states
    await expect(dpToggle).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.locator('.react-flow__node-subtopic[data-id="topic-25-linear-states"]'),
    ).toBeFocused();

    // Move focus/pointer off the canvas so we inspect idle expansion dimming
    await page.getByTestId("toggle-left-rail").focus();
    await page.locator("header").hover();

    const dpCaption = canvas.getByTestId("internal-path-label-topic-25");
    await expect(dpCaption).toContainText("Study path");
    await expect(dpCaption).toContainText("Non-blocking order");

    const dpSubtopicAudit = await canvas
      .locator('[data-testid^="subtopic-node-topic-25-"]')
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({
            order: Number(node.getAttribute("data-subtopic-order")),
            title: node.querySelector("h3")?.textContent?.trim() ?? "",
            fraction: node.querySelector('[data-testid^="subtopic-fraction-"]')?.textContent?.trim() ?? "",
            top: node.getBoundingClientRect().top,
            scrollHeight: node.scrollHeight,
            clientHeight: node.clientHeight,
          }))
          .sort((a, b) => a.top - b.top),
      );

    expect(dpSubtopicAudit.map((item) => item.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(dpSubtopicAudit.map((item) => item.title)).toEqual([
      "Linear states",
      "Grid paths",
      "Knapsack and subsets",
      "Sequences and strings",
      "Trading states",
      "Interval decisions",
      "Tree, graph and subset states",
    ]);
    expect(dpSubtopicAudit.map((item) => item.fraction)).toEqual([
      "0/7",
      "0/5",
      "0/7",
      "0/9",
      "0/4",
      "0/4",
      "0/6",
    ]);
    for (const item of dpSubtopicAudit) {
      expect(item.scrollHeight).toBeLessThanOrEqual(item.clientHeight + 1);
    }

    // Verify 7 parent branch edges + 6 dashed internal study path edges
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(7);
    const dpInternalEdges = canvas.locator('[data-edge-kind="internal-study-path"]');
    await expect(dpInternalEdges).toHaveCount(6);
    const internalEdgeDashes = await dpInternalEdges.evaluateAll((groups) =>
      groups.map((group) => {
        const path = group.querySelector<SVGPathElement>("path.react-flow__edge-path");
        return path ? getComputedStyle(path).strokeDasharray : "";
      }),
    );
    for (const dashArray of internalEdgeDashes) {
      expect(dashArray).not.toBe("none");
      expect(dashArray.length).toBeGreaterThan(0);
    }

    // 5. Unrelated borders and edges fade while labels remain readable and direct prerequisites stay clear
    const recursionCard = canvas.getByTestId("topic-node-topic-13");
    const arraysCard = canvas.getByTestId("topic-node-topic-1");
    const directPrereqEdge = canvas.getByTestId("roadmap-edge-edge-topic-13-to-topic-25");
    const unrelatedEdge = canvas.getByTestId("roadmap-edge-edge-topic-1-to-topic-2");

    await expect(recursionCard).toHaveAttribute("data-expansion-role", "direct-prerequisite");
    await expect(recursionCard).toHaveAttribute("data-expansion-muted", "false");
    await expect(arraysCard).toHaveAttribute("data-expansion-role", "unrelated");
    await expect(arraysCard).toHaveAttribute("data-expansion-muted", "true");
    // Unrelated card keeps full opacity (1) so its title label stays readable while its border fades
    await expect(arraysCard).toHaveCSS("opacity", "1");
    await expect(arraysCard.locator("h2")).toHaveCSS("opacity", "1");

    await expect(directPrereqEdge).toHaveAttribute("data-expansion-muted", "false");
    await expect(directPrereqEdge.locator("path.react-flow__edge-path")).toHaveCSS("opacity", "1");
    await expect(unrelatedEdge).toHaveAttribute("data-expansion-muted", "true");
    await expect(unrelatedEdge.locator("path.react-flow__edge-path")).toHaveCSS("opacity", "0.45");

    // Hovering a DP subtopic still traces the DP branch + Recursion prerequisite without dimming siblings
    const gridPathsNode = canvas.getByTestId("subtopic-node-topic-25-grid-paths");
    await gridPathsNode.hover();
    await expect(gridPathsNode).toHaveAttribute("data-trace-state", "active");
    await expect(canvas.getByTestId("subtopic-node-topic-25-linear-states")).toHaveAttribute(
      "data-trace-state",
      "sibling",
    );
    await expect(canvas.getByTestId("topic-node-topic-25")).toHaveAttribute(
      "data-trace-state",
      "active",
    );
    await expect(recursionCard).toHaveAttribute("data-trace-state", "prerequisite");
    await page.locator("header").hover();

    // 6. Zero DOM bounding-box overlap across all 6 regions and all 32 cards (25 topics + 7 DP subtopics) at detail scale
    const regionBoxes = await readRenderedBoxes(page, '[data-testid^="roadmap-region-"]');
    expect(regionBoxes).toHaveLength(6);
    for (let i = 0; i < regionBoxes.length; i += 1) {
      for (let j = i + 1; j < regionBoxes.length; j += 1) {
        expect(boxesOverlap(regionBoxes[i], regionBoxes[j])).toBe(false);
      }
    }

    const cardBoxes = await readRenderedBoxes(
      page,
      '[data-testid^="topic-node-"], [data-testid^="subtopic-node-"]',
    );
    expect(cardBoxes).toHaveLength(32);
    for (let i = 0; i < cardBoxes.length; i += 1) {
      for (let j = i + 1; j < cardBoxes.length; j += 1) {
        expect(boxesOverlap(cardBoxes[i], cardBoxes[j])).toBe(false);
      }
    }

    // Fit view moves to overview scale, temporarily suppressing DP children while keeping zero topic overlap
    await canvas.getByRole("button", { name: "Fit view" }).click();
    await waitForReflowToSettle(page);
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    await expect(canvas).toHaveAttribute("data-children-suppressed", "true");
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);

    // 7. Switch to Study path view: DP stays expanded as the single open branch; opening Step 6 folds DP
    const studyPathTab = canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Study path" });
    await studyPathTab.click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await waitForReflowToSettle(page);
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas.locator('[data-parent-node-id="study-step-26"]')).toHaveCount(7);

    // Distinct accessible labels on Strings initial visit (Step 02) vs return visit (Step 09)
    await expect(canvas.getByTestId("study-step-expand-toggle-2")).toHaveAttribute(
      "aria-label",
      "Expand Step 02 Strings subtopics",
    );
    await expect(canvas.getByTestId("study-step-expand-toggle-9")).toHaveAttribute(
      "aria-label",
      "Expand Step 09 return to Strings subtopics",
    );

    // Expanding Step 6 (Sliding window) folds DP and keeps zero overlaps
    await canvas.getByTestId("study-step-expand-toggle-6").click();
    await waitForReflowToSettle(page);
    await expect(canvas.locator('[data-parent-node-id="study-step-26"]')).toHaveCount(0);
    await expect(canvas.locator('[data-parent-node-id="study-step-6"]')).toHaveCount(2);
    await expect(page.getByTestId("today-panel")).toBeVisible();

    const studyPathCardBoxes = await readRenderedBoxes(
      page,
      '[data-testid^="study-step-node-"], [data-testid^="subtopic-node-"]',
    );
    expect(studyPathCardBoxes).toHaveLength(28);
    for (let i = 0; i < studyPathCardBoxes.length; i += 1) {
      for (let j = i + 1; j < studyPathCardBoxes.length; j += 1) {
        expect(boxesOverlap(studyPathCardBoxes[i], studyPathCardBoxes[j])).toBe(false);
      }
    }

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("preserves zoom and parent position when the branch fits and pans only to reveal clipped content", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    // 1. At detail zoom, Arrays (3 compact subtopics) fits cleanly inside the canvas:
    // expanding and folding must preserve both zoom and parent screen position.
    const arraysCard = canvas.getByTestId("topic-node-topic-1");
    const viewportBeforeArrays = await readViewport(page);
    const arraysBoxBefore = (await arraysCard.boundingBox())!;

    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-1-"]')).toHaveCount(3);
    await waitForReflowToSettle(page);

    const viewportAfterArrays = await readViewport(page);
    const arraysBoxAfter = (await arraysCard.boundingBox())!;

    expect(Math.abs(viewportAfterArrays.zoom - viewportBeforeArrays.zoom)).toBeLessThan(0.005);
    expect(Math.abs(arraysBoxAfter.x - arraysBoxBefore.x)).toBeLessThan(2);
    expect(Math.abs(arraysBoxAfter.y - arraysBoxBefore.y)).toBeLessThan(2);

    // Folding Arrays also preserves zoom and parent position
    await arraysCard.click();
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);
    await waitForReflowToSettle(page);

    const viewportAfterFold = await readViewport(page);
    const arraysBoxAfterFold = (await arraysCard.boundingBox())!;
    expect(Math.abs(viewportAfterFold.zoom - viewportBeforeArrays.zoom)).toBeLessThan(0.005);
    expect(Math.abs(arraysBoxAfterFold.x - arraysBoxBefore.x)).toBeLessThan(2);
    expect(Math.abs(arraysBoxAfterFold.y - arraysBoxBefore.y)).toBeLessThan(2);

    // 2. At detail zoom when DP is near the bottom of the viewport, its 7 subtopics are clipped:
    // expanding DP preserves zoom and pans upward to reveal clipped content while keeping DP visible.
    await canvas.getByTestId("topic-node-topic-25").click();
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    // Close topic details so Today is visible, then pan up so DP sits lower in the viewport
    await page.getByRole("button", { name: "Close topic details" }).click();
    await canvas.getByRole("button", { name: "Pan up" }).click();
    await waitForReflowToSettle(page);

    const viewportBeforeDp = await readViewport(page);
    const dpCard = canvas.getByTestId("topic-node-topic-25");
    const canvasBox = (await canvas.boundingBox())!;

    await canvas.getByTestId("topic-expand-toggle-topic-25").click();
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    await waitForReflowToSettle(page);

    const viewportAfterDp = await readViewport(page);
    const dpBoxAfter = (await dpCard.boundingBox())!;

    // Zoom is preserved verbatim
    expect(Math.abs(viewportAfterDp.zoom - viewportBeforeDp.zoom)).toBeLessThan(0.005);
    // Viewport panned upward (smaller y) to reveal clipped subtopics below DP
    expect(viewportAfterDp.y).toBeLessThan(viewportBeforeDp.y - 20);
    // Parent DP card remains visible inside the canvas
    expect(dpBoxAfter.y).toBeGreaterThanOrEqual(canvasBox.y);
    expect(dpBoxAfter.y + dpBoxAfter.height).toBeLessThanOrEqual(canvasBox.y + canvasBox.height);
  });

  test("respects prefers-reduced-motion during topic expansion and reflow", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    const dpFlowNode = page.locator('.react-flow__node-topic[data-id="topic-25"]');
    await expect(dpFlowNode).toHaveCSS("transition-duration", "0s");

    const dpToggle = canvas.getByTestId("topic-expand-toggle-topic-25");
    await dpToggle.focus();
    await page.keyboard.press("Enter");

    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    await expect(dpToggle).toBeFocused();
  });
});

test("tracing preserves separate prerequisite ports and expanded row turns", async ({ page }) => {
  await page.goto("/");
  const canvas = page.getByTestId("roadmap-canvas");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  for (const study of [false, true]) {
    if (study) await canvas.getByRole("tab", { name: "Study path" }).click();
    const source = study ? "study-step-6" : "topic-1";
    const target = study ? "study-step-7" : "topic-2";
    const toggle = canvas.getByTestId(study ? "study-step-expand-toggle-6" : "topic-expand-toggle-topic-1");
    const group = canvas.locator(`[data-source="${source}"][data-target="${target}"]`);
    const path = group.locator("path.react-flow__edge-path");
    for (const expanded of [true, false]) {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
      await canvas.getByRole("button", { name: "Fit view" }).click();
      await waitForReflowToSettle(page);
      if (!study) {
        const starts = await canvas.locator('[data-source="topic-1"][data-edge-kind="prerequisite"] path.react-flow__edge-path')
          .evaluateAll(paths => paths.map(p => (p as SVGPathElement).getPointAtLength(0).y));
        expect(new Set(starts).size).toBe(starts.length);
      }
      const route = await path.getAttribute("d");
      const destination = page.locator(`.react-flow__node[data-id="${target}"]`);
      await destination.hover();
      await expect(group).toHaveAttribute("data-trace-state", "traced");
      await page.mouse.move(0, 0);
      await destination.focus();
      await expect(group).toHaveAttribute("data-trace-state", "traced");
      await expect(path).toHaveAttribute("d", route!);
      const attached = await path.evaluate((element, {source, target}) => {
        const line = element as SVGPathElement;
        const matrix = line.getScreenCTM()!;
        const length = line.getTotalLength();
        const onCard = (id: string, distance: number) => {
          const rect = document.querySelector(`.react-flow__node[data-id="${id}"]`)!.getBoundingClientRect();
          const p = line.getPointAtLength(distance).matrixTransform(matrix);
          const margin = matrix.a * 6 + 1;
          return p.x >= rect.left - margin && p.x <= rect.right + margin &&
            p.y >= rect.top - margin && p.y <= rect.bottom + margin;
        };
        for (const child of document.querySelectorAll(`[data-parent-node-id="${source}"]`)) {
          const id = child.closest(".react-flow__node")!.getAttribute("data-id")!;
          for (let i = 0; i < length; i += 5) if (onCard(id, i)) return false;
        }
        return onCard(source, 0) && onCard(target, length);
      }, {source, target});
      expect(attached).toBe(true);
    }
  }
});
