import { expect, test, type Page } from "@playwright/test";

interface CanvasTraceSnapshot {
  tracedTopic: string;
  activeTopics: string[];
  prerequisiteTopics: string[];
  dimmedTopics: string[];
  tracedEdges: string[];
  dimmedEdges: string[];
}

async function readCanvasTraceSnapshot(page: Page): Promise<CanvasTraceSnapshot> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="roadmap-canvas"]');
    const tracedTopic = canvas?.getAttribute("data-traced-topic") ?? "";

    const topicNodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-testid^="topic-node-"]'),
    );
    const activeTopics: string[] = [];
    const prerequisiteTopics: string[] = [];
    const dimmedTopics: string[] = [];

    for (const node of topicNodes) {
      const id = (node.getAttribute("data-testid") ?? "").replace("topic-node-", "");
      const state = node.getAttribute("data-trace-state");
      if (state === "active") {
        activeTopics.push(id);
      } else if (state === "prerequisite") {
        prerequisiteTopics.push(id);
      } else if (state === "dimmed") {
        dimmedTopics.push(id);
      }
    }

    const edgeNodes = Array.from(
      document.querySelectorAll<SVGGElement>('[data-testid^="roadmap-edge-"]'),
    );
    const tracedEdges: string[] = [];
    const dimmedEdges: string[] = [];

    for (const edge of edgeNodes) {
      const source = edge.getAttribute("data-source") ?? "";
      const target = edge.getAttribute("data-target") ?? "";
      const key = `${source}->${target}`;
      const state = edge.getAttribute("data-trace-state");
      if (state === "traced") {
        tracedEdges.push(key);
      } else if (state === "dimmed") {
        dimmedEdges.push(key);
      }
    }

    return {
      tracedTopic,
      activeTopics: activeTopics.sort(),
      prerequisiteTopics: prerequisiteTopics.sort(),
      dimmedTopics: dimmedTopics.sort(),
      tracedEdges: tracedEdges.sort(),
      dimmedEdges: dimmedEdges.sort(),
    };
  });
}

test.describe("Dependency roadmap exploration", () => {
  test("displays all 25 topics in the six agreed regions with rounded orthogonal connectors, traces identical prerequisites on hover and keyboard focus, and opens any topic freely", async ({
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

    // 1. Verify dotted monochrome canvas background and all 6 agreed regions
    await expect(canvas.locator("svg.react-flow__background pattern circle")).toHaveCount(1);

    const expectedRegions = [
      { slug: "foundations", name: "Foundations", count: "4 topics" },
      { slug: "array-techniques", name: "Array techniques", count: "6 topics" },
      { slug: "mathematical-foundations", name: "Mathematical foundations", count: "2 topics" },
      { slug: "linear-structures", name: "Linear structures", count: "3 topics" },
      {
        slug: "recursive-and-hierarchical-structures",
        name: "Recursive and hierarchical structures",
        count: "6 topics",
      },
      { slug: "advanced-algorithms", name: "Advanced algorithms", count: "4 topics" },
    ];

    await expect(canvas.locator('[data-testid^="roadmap-region-"]')).toHaveCount(6);
    for (const region of expectedRegions) {
      const regionBox = canvas.getByTestId(`roadmap-region-${region.slug}`);
      await expect(regionBox).toBeVisible();
      await expect(regionBox).toContainText(region.name);
      await expect(regionBox).toContainText(region.count);
    }

    // Verify all 25 topic nodes render and show accurate singular/plural grammar at detail scale
    const topicNodes = canvas.locator('[data-testid^="topic-node-"]');
    await expect(topicNodes).toHaveCount(25);
    await canvas.getByTestId("topic-node-topic-4").click();
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas.getByTestId("topic-node-topic-4")).toHaveAttribute(
      "data-zoom-scale",
      "detail",
    );
    await expect(canvas.getByTestId("topic-node-topic-4")).toContainText("6 problems · 1 subtopic");
    await expect(canvas.getByTestId("topic-node-topic-4")).not.toContainText("1 subtopics");
    await page.getByRole("button", { name: "Close topic details" }).click();
    await canvas.getByRole("button", { name: "Fit view" }).click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");

    // Verify all 28 rounded orthogonal monochrome connectors render with SVG paths
    const edgeGroups = canvas.locator('[data-testid^="roadmap-edge-"]');
    await expect(edgeGroups).toHaveCount(28);

    const connectorAudit = await edgeGroups.evaluateAll((groups) => {
      return groups.map((group) => {
        const path = group.querySelector<SVGPathElement>("path.react-flow__edge-path");
        const d = path?.getAttribute("d") ?? "";
        const stroke = path ? getComputedStyle(path).stroke : "";
        return { d, stroke };
      });
    });

    for (const connector of connectorAudit) {
      expect(connector.d.length).toBeGreaterThan(0);
      expect(connector.d).toContain("L");
      // Check monochrome rgb(r, g, b) where r === g === b
      const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(connector.stroke);
      expect(match).not.toBeNull();
      expect(match![1]).toBe(match![2]);
      expect(match![2]).toBe(match![3]);
    }
    // At least one multi-bend connector uses rounded quadratic Q corners
    expect(connectorAudit.some((connector) => connector.d.includes("Q"))).toBe(true);

    // 2. Trace prerequisites on hover for Binary search trees (topic-21)
    const bstNode = canvas.getByTestId("topic-node-topic-21");
    await bstNode.hover();

    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-21");
    const hoverTrace = await readCanvasTraceSnapshot(page);

    expect(hoverTrace.activeTopics).toEqual(["topic-21"]);
    expect(hoverTrace.prerequisiteTopics).toEqual([
      "topic-1",
      "topic-13",
      "topic-17",
      "topic-20",
      "topic-4",
      "topic-8",
    ]);
    expect(hoverTrace.dimmedTopics).toHaveLength(18);
    expect(hoverTrace.tracedEdges).toEqual([
      "topic-1->topic-17",
      "topic-1->topic-4",
      "topic-13->topic-20",
      "topic-17->topic-20",
      "topic-20->topic-21",
      "topic-4->topic-8",
      "topic-8->topic-21",
    ]);
    expect(hoverTrace.dimmedEdges).toHaveLength(21);

    // Verify traced connector stroke brightens to monochrome primary ink (#FAFAFA)
    await expect(
      canvas.locator(
        '[data-testid="roadmap-edge-edge-topic-20-to-topic-21"] path.react-flow__edge-path',
      ),
    ).toHaveCSS("stroke", "rgb(250, 250, 250)");

    // Leaving hover clears the trace cleanly
    await page.locator("header").hover();
    await expect(canvas).toHaveAttribute("data-traced-topic", "");
    const clearedHoverTrace = await readCanvasTraceSnapshot(page);
    expect(clearedHoverTrace.activeTopics).toEqual([]);
    expect(clearedHoverTrace.prerequisiteTopics).toEqual([]);
    expect(clearedHoverTrace.tracedEdges).toEqual([]);

    // Keyboard focus on a topic takes over even when the pointer is resting on another topic
    await canvas.getByTestId("topic-node-topic-2").hover();
    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-2");

    const bstFlowNode = page.locator('.react-flow__node[data-id="topic-21"]');
    await bstFlowNode.focus();
    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-21");

    const focusTrace = await readCanvasTraceSnapshot(page);
    expect(focusTrace).toEqual(hoverTrace);

    // Blurring keyboard focus clears the trace cleanly
    await page.getByRole("button", { name: "Collapse navigation rail" }).focus();
    await expect(canvas).toHaveAttribute("data-traced-topic", "");

    // 3. Open any topic regardless of prior completion (0% solved across the roadmap)
    const dpNode = canvas.getByTestId("topic-node-topic-25");
    await dpNode.click();

    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 25");
    await expect(detailPanel).toContainText("Advanced algorithms");
    await expect(detailPanel).toContainText("Dynamic programming");
    await expect(detailPanel).toContainText("13 Recursion");
    await expect(detailPanel).toContainText("0 / 42");
    await expect(detailPanel.locator('[data-testid^="subtopic-group-"]')).toHaveCount(7);
    await expect(detailPanel.locator('[data-testid^="question-row-"]')).toHaveCount(42);

    // Moving the pointer off after a mouse click clears tracing rather than leaving the canvas dimmed
    await page.locator("header").hover();
    await expect(canvas).toHaveAttribute("data-traced-topic", "");
    await expect(dpNode).toHaveAttribute("data-trace-state", "idle");

    // Hovering an unrelated topic while Topic 25 is selected dims Topic 25 cleanly
    await canvas.getByTestId("topic-node-topic-11").hover();
    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-11");
    await expect(dpNode).toHaveAttribute("data-trace-state", "dimmed");
    await page.locator("header").hover();

    // Switch directly to another advanced topic with unmet prerequisites (Disjoint sets)
    const dsuNode = canvas.getByTestId("topic-node-topic-24");
    await dsuNode.click();
    await expect(detailPanel).toContainText("Topic 24");
    await expect(detailPanel).toContainText("Disjoint sets");
    await expect(detailPanel).toContainText("23 Graphs");

    // Keyboard activation opens Binary search trees regardless of prior completion
    await bstFlowNode.focus();
    await page.keyboard.press("Enter");
    await expect(detailPanel).toContainText("Topic 21");
    await expect(detailPanel).toContainText("Binary search trees");
    await expect(detailPanel).toContainText("08 Binary search, 20 Binary trees");

    // Confirm rendered document text excludes blind assessments marker
    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);

    expect(runtimeErrors).toEqual([]);
  });
});
