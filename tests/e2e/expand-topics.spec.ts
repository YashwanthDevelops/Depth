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

async function waitForReflowToSettle(page: Page): Promise<void> {
  // Wait for CSS transform transitions (180ms) and fitView animation (200ms) to settle
  await page.waitForTimeout(320);
}

test.describe("Expand topics and explore internal learning paths", () => {
  test("expands and collapses single- and multi-step topics, exposes all seven Dynamic Programming groups with non-blocking internal study paths, reflows adjacent branches without overlap, and retains focus", async ({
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

    // Collapse Sorting cleanly
    await sortingToggle.click();
    await expect(sortingToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(0);
    await expect(canvas.locator('[data-edge-kind="subtopic-branch"]')).toHaveCount(0);

    // 2. Keyboard expand Dynamic Programming (topic-25) and verify focus retention + all 7 DP groups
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

    // Focus stays retained on the selected branch's toggle control after async ELK reflow
    await expect(dpToggle).toBeFocused();
    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Dynamic programming");

    // Verify explicit non-blocking internal study path caption and all 7 DP groups in visual top-to-bottom order
    await expect(canvas.getByTestId("internal-path-label-topic-25")).toContainText(
      "Internal study path",
    );
    await expect(canvas.getByTestId("internal-path-label-topic-25")).toContainText(
      "Suggested order, non-blocking",
    );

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
    expect(dpSubtopicAudit[0].text).toContain("#247–#253");
    expect(dpSubtopicAudit[6].text).toContain("#283–#288");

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

    // Selecting a DP subtopic keeps Dynamic programming selected and highlights that subtopic group in the drawer
    await canvas.getByTestId("subtopic-node-topic-25-trading-states").click();
    await expect(detailPanel).toContainText("Dynamic programming");
    await expect(detailPanel.getByTestId("subtopic-group-topic-25-trading-states")).toHaveAttribute(
      "data-selected-subtopic",
      "true",
    );

    // 3. Expand Arrays (topic-1) simultaneously alongside Dynamic programming and verify zero DOM overlap after reflow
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

    // 4. Keyboard collapse Dynamic programming and verify focus stays on the DP toggle button
    await dpToggle.focus();
    await expect(dpToggle).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dpToggle).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(0);
    await waitForReflowToSettle(page);
    await expect(dpToggle).toBeFocused();

    // 5. Switch to Study path view: Arrays remains expanded; expand Dynamic programming + Strings and verify zero DOM overlaps
    const studyPathTab = canvas
      .getByTestId("roadmap-view-switcher")
      .getByRole("tab", { name: "Study path" });
    await studyPathTab.click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await expect(canvas.locator('[data-parent-node-id="study-step-1"]')).toHaveCount(3);

    await canvas.getByTestId("study-step-expand-toggle-26").click();
    await canvas.getByTestId("study-step-expand-toggle-2").click();
    await waitForReflowToSettle(page);

    // Arrays (3) + Strings Step 2 (3) + Strings Return Step 9 (1) + DP Step 26 (7) = 14 subtopics
    await expect(canvas.locator('[data-testid^="subtopic-node-"]')).toHaveCount(14);
    await expect(canvas.locator('[data-parent-node-id="study-step-26"]')).toHaveCount(7);
    await expect(canvas.locator('[data-parent-node-id="study-step-9"]')).toHaveCount(1);
    await expect(canvas.locator('[data-parent-node-id="study-step-9"]')).toContainText("#101");

    const studyPathCardBoxes = await readRenderedBoxes(
      page,
      '[data-testid^="study-step-node-"], [data-testid^="subtopic-node-"]',
    );
    expect(studyPathCardBoxes).toHaveLength(40);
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
});
