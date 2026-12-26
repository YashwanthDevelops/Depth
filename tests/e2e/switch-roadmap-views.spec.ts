import { expect, test } from "@playwright/test";

test.describe("Roadmap dependency and study path view switching", () => {
  test("starts in dependency view, highlights the next recommended topic, retains selection across switches, and follows numeric study order including the return to Strings at position 101", async ({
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

    // 1. Starts in dependency view by default with WAI-ARIA tablist/tabpanel semantics
    const viewSwitcher = canvas.getByTestId("roadmap-view-switcher");
    const dependencyTab = viewSwitcher.getByRole("tab", { name: "Dependency" });
    const studyPathTab = viewSwitcher.getByRole("tab", { name: "Study path" });

    await expect(canvas).toHaveAttribute("role", "tabpanel");
    await expect(canvas).toHaveAttribute("data-view-mode", "dependency");
    await expect(dependencyTab).toHaveAttribute("aria-selected", "true");
    await expect(dependencyTab).toHaveAttribute("tabindex", "0");
    await expect(studyPathTab).toHaveAttribute("aria-selected", "false");
    await expect(studyPathTab).toHaveAttribute("tabindex", "-1");

    // Highlights only Arrays (topic-1) as the next recommended topic (visually and via aria-label)
    await expect(
      canvas.locator('[data-testid^="topic-node-"][data-recommended="true"]'),
    ).toHaveCount(1);
    const arraysDepNode = canvas.getByTestId("topic-node-topic-1");
    await expect(arraysDepNode).toHaveAttribute("data-recommended", "true");
    await expect(arraysDepNode).toHaveAttribute("data-visual-status", "recommended");
    await expect(page.locator('.react-flow__node[data-id="topic-1"]')).toHaveAttribute(
      "aria-label",
      /recommended next/i,
    );
    await expect(page.getByTestId("today-panel")).toContainText("Arrays");

    // 2. Select Binary search (topic-8) in dependency view and switch to study path via keyboard ArrowRight
    await canvas.getByTestId("topic-node-topic-8").click();
    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 08");
    await expect(detailPanel).toContainText("Binary search");
    await expect(canvas.getByTestId("topic-node-topic-8")).toHaveAttribute("data-selected", "true");

    // Keep the pointer off the graph so a step appearing under it cannot
    // trigger hover tracing while we check keyboard selection colors.
    await page.mouse.move(0, 0);
    await dependencyTab.focus();
    await page.keyboard.press("ArrowRight");

    await expect(studyPathTab).toBeFocused();
    await expect(studyPathTab).toHaveAttribute("aria-selected", "true");
    await expect(studyPathTab).toHaveAttribute("tabindex", "0");
    await expect(dependencyTab).toHaveAttribute("aria-selected", "false");
    await expect(dependencyTab).toHaveAttribute("tabindex", "-1");
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    // Selection is retained across the switch both in the drawer and on the study path canvas
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 08");
    await expect(detailPanel).toContainText("Binary search");
    await expect(canvas.getByTestId("study-step-node-8")).toHaveAttribute("data-selected", "true");
    await expect(canvas.getByTestId("study-step-node-8")).toHaveAttribute(
      "data-topic-id",
      "topic-8",
    );

    // 3. Study path renders 26 sequential steps and 25 monochrome orthogonal connectors in numeric order 1..288
    const stepNodes = canvas.locator('[data-testid^="study-step-node-"]');
    await expect(stepNodes).toHaveCount(26);

    const stepEdges = canvas.locator('[data-testid^="roadmap-edge-"]');
    await expect(stepEdges).toHaveCount(25);
    await expect(
      stepEdges.first().locator("path.react-flow__edge-path"),
    ).toHaveCSS("stroke", "rgb(54, 64, 80)");

    await expect
      .poll(async () => {
        const audit = await stepEdges.evaluateAll((groups) =>
          groups.map((group) => {
            const path = group.querySelector<SVGPathElement>("path.react-flow__edge-path");
            const d = path?.getAttribute("d") ?? "";
            const stroke = path ? getComputedStyle(path).stroke : "";
            const selectedPath = group.getAttribute("data-selected-path") === "true";
            return { d, stroke, selectedPath };
          }),
        );
        return {
          selectedCount: audit.filter((c) => c.selectedPath).length,
          allMatch: audit.every(
            (c) =>
              c.d.length > 0 &&
              c.d.includes("L") &&
              c.stroke === (c.selectedPath ? "rgb(127, 162, 214)" : "rgb(54, 64, 80)"),
          ),
        };
      })
      .toEqual({ selectedCount: 2, allMatch: true });

    const stepAudit = await stepNodes.evaluateAll((nodes) =>
      nodes
        .map((node) => {
          const stepNumber = Number(node.getAttribute("data-step-number"));
          const [start, end] = (node.getAttribute("data-practice-range") ?? "0-0")
            .split("-")
            .map(Number);
          return {
            stepNumber,
            topicId: node.getAttribute("data-topic-id") ?? "",
            start,
            end,
            isReturnVisit: node.getAttribute("data-return-visit") === "true",
            isRecommended: node.getAttribute("data-recommended") === "true",
          };
        })
        .sort((a, b) => a.stepNumber - b.stepNumber),
    );

    // Verify contiguous numeric practice order from #1 to #288 with zero gaps or double counting
    expect(stepAudit[0].start).toBe(1);
    expect(stepAudit[stepAudit.length - 1].end).toBe(288);
    let totalCounted = 0;
    for (let index = 0; index < stepAudit.length; index += 1) {
      const current = stepAudit[index];
      expect(current.stepNumber).toBe(index + 1);
      expect(current.end).toBeGreaterThanOrEqual(current.start);
      totalCounted += current.end - current.start + 1;
      if (index > 0) {
        expect(current.start).toBe(stepAudit[index - 1].end + 1);
      }
    }
    expect(totalCounted).toBe(288);

    // Verify only Step 1 (Arrays, #1-#12) is recommended next (visually and via aria-label)
    expect(stepAudit.filter((step) => step.isRecommended).map((step) => step.stepNumber)).toEqual([
      1,
    ]);
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");
    const arraysStudyStep = canvas.getByTestId("study-step-node-1");
    await expect(arraysStudyStep).toContainText("Step 01");
    await expect(arraysStudyStep).toContainText("#1–#12");
    await expect(arraysStudyStep).toContainText("Arrays");
    await expect(arraysStudyStep.getByTestId("study-step-next-badge-1")).toHaveText("Next");
    await expect(page.locator('.react-flow__node[data-id="study-step-1"]')).toHaveAttribute(
      "aria-label",
      /recommended next/i,
    );

    // Multi-word topic titles wrap cleanly without ellipsis truncation
    const prefixSumsTitle = canvas.getByTestId("study-step-node-7").locator("h2");
    await expect(prefixSumsTitle).toHaveText("Prefix sums and range updates");
    await expect(prefixSumsTitle).not.toHaveCSS("text-overflow", "ellipsis");

    // Verify Strings initial visit (#13-#26, 14 problems) and delayed return at position #101 (1 problem)
    const stringsInitialStep = canvas.getByTestId("study-step-node-2");
    await expect(stringsInitialStep).toHaveAttribute("data-topic-id", "topic-2");
    await expect(stringsInitialStep).toHaveAttribute("data-return-visit", "false");
    await expect(stringsInitialStep).toContainText("Step 02");
    await expect(stringsInitialStep).toContainText("#13–#26");
    await expect(stringsInitialStep).toContainText("Strings");
    await expect(stringsInitialStep).toContainText("0/14");

    const binarySearchStep = canvas.getByTestId("study-step-node-8");
    await expect(binarySearchStep).toContainText("Step 08");
    await expect(binarySearchStep).toContainText("#86–#100");
    await expect(binarySearchStep).toContainText("Binary search");

    const stringsReturnStep = canvas.getByTestId("study-step-node-9");
    await expect(stringsReturnStep).toHaveAttribute("data-topic-id", "topic-2");
    await expect(stringsReturnStep).toHaveAttribute("data-return-visit", "true");
    await expect(stringsReturnStep).toHaveAttribute("data-practice-range", "101-101");
    await expect(stringsReturnStep).toContainText("Step 09");
    await expect(stringsReturnStep).toContainText("#101");
    await expect(stringsReturnStep).toContainText("Strings");
    await expect(stringsReturnStep).toContainText("Return");
    await expect(stringsReturnStep).toContainText("After #100 · Binary search");
    await expect(stringsReturnStep).toContainText("0/1");
    await expect(stringsReturnStep).toContainText("0%");

    const matricesStep = canvas.getByTestId("study-step-node-10");
    await expect(matricesStep).toContainText("Step 10");
    await expect(matricesStep).toContainText("#102–#110");
    await expect(matricesStep).toContainText("Matrices");

    // Return to fitted overview before testing cross-canvas hover/click interactions
    await canvas.getByRole("button", { name: "Fit view" }).click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");

    // Verify sequential connectors wire Binary search -> Return to Strings (#101) -> Matrices
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-8-to-study-step-9"),
    ).toHaveAttribute("data-source", "study-step-8");
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-8-to-study-step-9"),
    ).toHaveAttribute("data-target", "study-step-9");
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-9-to-study-step-10"),
    ).toHaveAttribute("data-source", "study-step-9");
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-9-to-study-step-10"),
    ).toHaveAttribute("data-target", "study-step-10");

    // Hovering and keyboard-focusing the return step both trace its immediate sequence neighbors
    await stringsReturnStep.hover();
    await expect(canvas).toHaveAttribute("data-traced-node", "study-step-9");
    await expect(stringsReturnStep).toHaveAttribute("data-trace-state", "active");
    await expect(binarySearchStep).toHaveAttribute("data-trace-state", "neighbor");
    await expect(matricesStep).toHaveAttribute("data-trace-state", "neighbor");
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-8-to-study-step-9"),
    ).toHaveAttribute("data-trace-state", "traced");
    await expect(
      canvas.getByTestId("roadmap-edge-edge-study-step-9-to-study-step-10"),
    ).toHaveAttribute("data-trace-state", "traced");
    await page.locator("header").hover();
    await expect(canvas).toHaveAttribute("data-traced-node", "");

    // Keyboard focus traces the study step and Enter opens the return-to-Strings (#101) topic
    const stringsReturnFlowNode = page.locator('.react-flow__node[data-id="study-step-9"]');
    await stringsReturnFlowNode.focus();
    await expect(canvas).toHaveAttribute("data-traced-node", "study-step-9");
    await expect(stringsReturnStep).toHaveAttribute("data-trace-state", "active");
    await expect(binarySearchStep).toHaveAttribute("data-trace-state", "neighbor");
    await expect(matricesStep).toHaveAttribute("data-trace-state", "neighbor");

    await page.keyboard.press("Enter");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 02");
    await expect(detailPanel).toContainText("Strings");
    await expect(detailPanel.getByTestId("question-row-lc-1044")).toContainText("#101");
    await expect(detailPanel.getByTestId("question-row-lc-1044")).toContainText(
      "After #100 · Binary search",
    );
    await expect(stringsReturnStep).toHaveAttribute("data-selected", "true");
    await expect(stringsInitialStep).toHaveAttribute("data-selected", "true");

    // Clicking the initial Strings step while Strings is already selected keeps Strings open
    await stringsInitialStep.click();
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 02");
    await expect(detailPanel).toContainText("Strings");

    // Keyboard ArrowLeft on the active Study path tab switches back to Dependency view and retains Strings selection
    await studyPathTab.focus();
    await page.keyboard.press("ArrowLeft");

    await expect(dependencyTab).toBeFocused();
    await expect(dependencyTab).toHaveAttribute("aria-selected", "true");
    await expect(canvas).toHaveAttribute("data-view-mode", "dependency");
    await expect(canvas.getByTestId("topic-node-topic-2")).toHaveAttribute("data-selected", "true");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 02");
    await expect(detailPanel).toContainText("Strings");

    // Confirm no blind assessment leakage or runtime errors
    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});
