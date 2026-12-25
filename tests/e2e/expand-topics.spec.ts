import { expect, test, type Page } from "@playwright/test";

interface DomRectBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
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

async function readViewportTransform(page: Page): Promise<string> {
  return page
    .locator(".react-flow__viewport")
    .evaluate((element) => getComputedStyle(element).transform);
}

async function waitForReflowToSettle(page: Page): Promise<void> {
  // Wait for CSS transform transitions (180ms) and fitView animation (200ms) to settle
  await page.waitForTimeout(350);
}

test.describe("Expand topics and explore internal learning paths", () => {
  test("expands and collapses single- and multi-step topics, exposes all seven Dynamic Programming groups with non-blocking internal study paths, reflows adjacent branches without overlap, centers selection, and retains focus", async ({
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
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);

    // 1. Expand a single-subtopic topic (Sorting, topic-4): shows its 1 subtopic with 0 internal sibling edges
    const sortingToggle = canvas.getByTestId("topic-expand-toggle-topic-4");
    await expect(sortingToggle).toHaveAttribute("aria-expanded", "false");
    await sortingToggle.click();

    await expect(sortingToggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByTestId("topic-node-topic-4")).toHaveAttribute("data-expanded", "true");
    const sortingSubtopic = canvas.getByTestId("subtopic-node-topic-4-ordering-and-partitioning");
    await expect(sortingSubtopic).toBeVisible();
    await expect(sortingSubtopic).toContainText("Ordering and partitioning");
    await expect(sortingSubtopic).toContainText("#38–#43");
    await expect(sortingSubtopic).toContainText("6 problems");
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(1);
    await expect(canvas.locator('[data-edge-kind="internal-study-path"]')).toHaveCount(0);

    // Close the topic drawer back to Today, then collapse Sorting: collapsing must NOT hijack the Today panel
    await page.getByRole("button", { name: "Close topic details" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();

    await sortingToggle.click();
    await expect(sortingToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(0);
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // 2. Keyboard expand Dynamic Programming (topic-25) and verify camera centering, focus retention, Tab order, and all 7 DP groups
    const viewportBeforeDpExpand = await readViewportTransform(page);
    const dpToggle = canvas.getByTestId("topic-expand-toggle-topic-25");
    await dpToggle.focus();
    await expect(dpToggle).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(dpToggle).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByTestId("topic-node-topic-25")).toHaveAttribute(
      "data-expanded",
      "true",
    );
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    await waitForReflowToSettle(page);

    // Viewport smoothly centers/frames the expanded DP branch
    const viewportAfterDpExpand = await readViewportTransform(page);
    expect(viewportAfterDpExpand).not.toBe(viewportBeforeDpExpand);

    // Focus stays retained on the selected branch's toggle control after async ELK reflow
    await expect(dpToggle).toBeFocused();
    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Dynamic programming");

    // Keyboard Tab moves directly in-place from the expanded DP toggle to its first subtopic (Linear states)
    await page.keyboard.press("Tab");
    await expect(
      page.locator('.react-flow__node-subtopic[data-id="topic-25-linear-states"]'),
    ).toBeFocused();

    // Verify explicit non-blocking internal study path caption (bounded cleanly inside card width) and all 7 DP groups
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
            text: node.textContent ?? "",
            top: node.getBoundingClientRect().top,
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

    // Zoom to detail scale to inspect DP subtopic practice ranges, then refit before hovering
    await canvas.getByTestId("roadmap-center-current").click();
    await waitForReflowToSettle(page);
    await expect(canvas.getByTestId("subtopic-node-topic-25-linear-states")).toContainText(
      "#247–#253",
    );
    await expect(
      canvas.getByTestId("subtopic-node-topic-25-tree-graph-and-subset-states"),
    ).toContainText("#283–#288");
    await canvas.getByRole("button", { name: "Fit view" }).click();
    await waitForReflowToSettle(page);

    // Verify 7 parent branch edges + 6 dashed monochrome internal study path edges
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(7);
    const dpInternalEdges = canvas.locator('[data-edge-kind="internal-study-path"]');
    await expect(dpInternalEdges).toHaveCount(6);

    const internalEdgeStyles = await dpInternalEdges.evaluateAll((groups) =>
      groups.map((group) => {
        const path = group.querySelector<SVGPathElement>("path.react-flow__edge-path");
        const style = path ? getComputedStyle(path) : null;
        return {
          stroke: style?.stroke ?? "",
          dashArray: style?.strokeDasharray ?? "",
        };
      }),
    );
    for (const edge of internalEdgeStyles) {
      expect(edge.dashArray).not.toBe("none");
      expect(edge.dashArray.length).toBeGreaterThan(0);
      const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(edge.stroke);
      expect(match).not.toBeNull();
      expect(match![1]).toBe(match![2]);
      expect(match![2]).toBe(match![3]);
    }

    // Hovering a DP subtopic illuminates the DP branch + Recursion prerequisite without dimming siblings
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
    await expect(canvas.getByTestId("topic-node-topic-13")).toHaveAttribute(
      "data-trace-state",
      "prerequisite",
    );
    await page.locator("header").hover();

    // Pressing Escape on an expanded topic cleanly deselects back to Today
    const dpFlowNode = page.locator('.react-flow__node-topic[data-id="topic-25"]');
    await dpFlowNode.focus();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // 3. Fit the full roadmap, then expand Arrays (topic-1) simultaneously alongside Dynamic programming and verify zero DOM overlap after reflow
    await canvas.getByRole("button", { name: "fit view" }).click();
    await waitForReflowToSettle(page);
    const arraysToggle = canvas.getByTestId("topic-expand-toggle-topic-1");
    await arraysToggle.click();
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-1-"]')).toHaveCount(3);
    await waitForReflowToSettle(page);

    const arraysSubtopicTitles = await canvas
      .locator('[data-testid^="subtopic-node-topic-1-"] h3')
      .allTextContents();
    expect(arraysSubtopicTitles).toEqual([
      "Running state",
      "Index placement",
      "In-place ordering",
    ]);

    // Audit rendered DOM bounding boxes: zero overlaps across all 6 regions and all 35 cards (25 topics + 10 subtopics)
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
    expect(cardBoxes).toHaveLength(35);
    for (let i = 0; i < cardBoxes.length; i += 1) {
      for (let j = i + 1; j < cardBoxes.length; j += 1) {
        expect(boxesOverlap(cardBoxes[i], cardBoxes[j])).toBe(false);
      }
    }

    // 4. Fit the full roadmap, keyboard collapse Dynamic programming, and verify focus stays on the DP toggle button
    await canvas.getByRole("button", { name: "fit view" }).click();
    await waitForReflowToSettle(page);
    await dpToggle.focus();
    await expect(dpToggle).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dpToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(0);
    await waitForReflowToSettle(page);
    await expect(dpToggle).toBeFocused();

    // 5. Switch to Study path view: Arrays remains expanded; verify distinct Strings aria-labels, turn-around step expansion, and zero overlaps
    const studyPathTab = canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Study path" });
    await studyPathTab.click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await waitForReflowToSettle(page);
    await expect(canvas.locator('[data-parent-node-id="study-step-1"]')).toHaveCount(3);

    // Distinct accessible labels on Strings initial visit (Step 02) vs return visit (Step 09)
    await expect(canvas.getByTestId("study-step-expand-toggle-2")).toHaveAttribute(
      "aria-label",
      "Expand Step 02 Strings subtopics",
    );
    await expect(canvas.getByTestId("study-step-expand-toggle-9")).toHaveAttribute(
      "aria-label",
      "Expand Step 09 return to Strings subtopics",
    );

    // Expand DP (Step 26), then fit view and expand Strings (Steps 2 & 9) and serpentine turn-around Step 6 (Sliding window)
    await canvas.getByTestId("study-step-expand-toggle-26").click();
    await waitForReflowToSettle(page);
    await canvas.getByRole("button", { name: "fit view" }).click();
    await waitForReflowToSettle(page);
    await canvas.getByTestId("study-step-expand-toggle-2").click();
    await waitForReflowToSettle(page);
    await canvas.getByRole("button", { name: "fit view" }).click();
    await waitForReflowToSettle(page);
    await canvas.getByTestId("study-step-expand-toggle-6").click();
    await waitForReflowToSettle(page);

    // Arrays (3) + Strings Step 2 (3) + Sliding window Step 6 (2) + Strings Return Step 9 (1) + DP Step 26 (7) = 16 subtopics
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(16);
    await expect(canvas.locator('[data-parent-node-id="study-step-26"]')).toHaveCount(7);
    await expect(canvas.locator('[data-parent-node-id="study-step-9"]')).toHaveCount(1);
    await canvas.getByTestId("roadmap-center-current").click();
    await waitForReflowToSettle(page);
    await expect(canvas.locator('[data-parent-node-id="study-step-9"]')).toContainText("#101");
    await canvas.getByRole("button", { name: "Fit view" }).click();
    await waitForReflowToSettle(page);

    const studyPathCardBoxes = await readRenderedBoxes(
      page,
      '[data-testid^="study-step-node-"], [data-testid^="subtopic-node-"]',
    );
    expect(studyPathCardBoxes).toHaveLength(42);
    for (let i = 0; i < studyPathCardBoxes.length; i += 1) {
      for (let j = i + 1; j < studyPathCardBoxes.length; j += 1) {
        expect(boxesOverlap(studyPathCardBoxes[i], studyPathCardBoxes[j])).toBe(false);
      }
    }

    // Confirm no blind assessment leakage or runtime errors
    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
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
