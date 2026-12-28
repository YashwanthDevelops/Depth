import { expect, test } from "@playwright/test";

test.describe("Depth launch and Arrays topic interaction", () => {
  test("launches in a dark desktop shell with Geist typography and displays real Arrays details on click and keyboard selection", async ({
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
    await expect(shell).toBeVisible();

    // Verify Incision graphite palette (#101115 canvas / body, #17181D header/sidebar, #ECEEF2 text) and Geist fonts
    const paletteAndFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const bodyStyle = getComputedStyle(document.body);
      const header = document.querySelector("header");
      const headerStyle = header ? getComputedStyle(header) : null;
      const monoEl = document.querySelector(".font-mono");
      const monoStyle = monoEl ? getComputedStyle(monoEl) : null;

      return {
        bodyBg: bodyStyle.backgroundColor,
        bodyColor: bodyStyle.color,
        bodyFont: bodyStyle.fontFamily,
        headerBg: headerStyle?.backgroundColor ?? "",
        monoFont: monoStyle?.fontFamily ?? "",
      };
    });

    expect(paletteAndFonts.bodyBg).toBe("rgb(16, 17, 21)");
    expect(paletteAndFonts.bodyColor).toBe("rgb(236, 238, 242)");
    expect(paletteAndFonts.headerBg).toBe("rgb(23, 24, 29)");
    expect(paletteAndFonts.bodyFont.toLowerCase()).toContain("geist");
    expect(paletteAndFonts.bodyFont.toLowerCase()).not.toContain("mono");
    expect(paletteAndFonts.monoFont.toLowerCase()).toContain("geist");
    expect(paletteAndFonts.monoFont.toLowerCase()).toContain("mono");
    expect(paletteAndFonts.monoFont).not.toBe(paletteAndFonts.bodyFont);

    // Verify shell chrome opens on Today panel (recommended question, queue, All Problems link) and compact left rail can expand and collapse
    const todayPanel = page.getByTestId("today-panel");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-recommended-card")).toBeVisible();
    await expect(todayPanel.getByRole("button", { name: "Open question" })).toBeVisible();
    await expect(todayPanel.getByTestId("today-all-problems-link")).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Roadmap" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Expand navigation rail" }).click();
    await expect(page.getByRole("button", { name: "Collapse navigation rail" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toContainText("Roadmap");
    await page.getByRole("button", { name: "Collapse navigation rail" }).click();
    await expect(page.getByRole("button", { name: "Expand navigation rail" })).toBeVisible();

    // Locate opens the overview card at detail scale. Fit returns to the ring.
    const arraysNode = page.getByTestId("topic-node-topic-1");
    await expect(arraysNode).toBeVisible();
    await expect(arraysNode).toHaveAttribute("data-zoom-scale", "overview");
    await page.getByTestId("roadmap-center-current").click();
    await expect(arraysNode).toHaveAttribute("data-zoom-scale", "detail");
    await expect(arraysNode.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");
    await expect(arraysNode).toContainText("Arrays");
    await expect(arraysNode).toContainText("0/12");
    await expect(arraysNode).toContainText("0%");
    await expect(arraysNode.getByRole("progressbar")).toBeVisible();

    await page.getByTestId("roadmap-fit-view").click();
    await expect(arraysNode).toHaveAttribute("data-zoom-scale", "overview");
    await expect(arraysNode.locator("svg circle")).toHaveCount(1);
    await expect(arraysNode.getByTestId("topic-overview-progress-topic-1")).toHaveText("0%");

    await page.getByTestId("roadmap-center-current").click();
    await expect(arraysNode).toHaveAttribute("data-zoom-scale", "detail");
    await expect(arraysNode).toContainText("Arrays");
    await expect(arraysNode).toContainText("0/12");
    await expect(arraysNode).toContainText("0%");
    await expect(arraysNode.getByRole("progressbar")).toBeVisible();

    // Select Arrays on the canvas by click and inspect its actual curriculum details
    await arraysNode.click();

    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 01");
    await expect(detailPanel).toContainText("Foundations");
    await expect(detailPanel).toContainText("Arrays");
    await expect(detailPanel).toContainText("Prerequisites");
    await expect(detailPanel).toContainText("None");

    // Verify subtopics appear in exact first-appearance order
    const subtopicHeadings = await detailPanel.locator("h3").allTextContents();
    expect(subtopicHeadings).toEqual([
      "Running state",
      "Index placement",
      "In-place ordering",
    ]);

    // Verify all 12 real Arrays questions and key curriculum records
    const questionRows = detailPanel.locator('[data-testid^="question-row-"]');
    await expect(questionRows).toHaveCount(12);

    const firstRow = detailPanel.getByTestId("question-row-lc-485");
    await expect(firstRow).toContainText("#1");
    await expect(firstRow).toContainText("LC 485");
    await expect(firstRow).toContainText("Max Consecutive Ones");
    await expect(firstRow).toContainText("Easy");
    await expect(firstRow).toContainText("Review");
    await expect(firstRow.getByRole("link", { name: "Max Consecutive Ones" })).toHaveAttribute(
      "href",
      "https://leetcode.com/problems/max-consecutive-ones/",
    );

    const hardRow = detailPanel.getByTestId("question-row-lc-41");
    await expect(hardRow).toContainText("#10");
    await expect(hardRow).toContainText("LC 41");
    await expect(hardRow).toContainText("First Missing Positive");
    await expect(hardRow).toContainText("Hard");

    const lastRow = detailPanel.getByTestId("question-row-lc-31");
    await expect(lastRow).toContainText("#12");
    await expect(lastRow).toContainText("LC 31");
    await expect(lastRow).toContainText("Next Permutation");
    await expect(lastRow).toContainText("Medium");

    // Closing the detail panel restores the Today panel
    await page.getByRole("button", { name: "Close topic details" }).click();
    await expect(todayPanel).toBeVisible();
    await expect(detailPanel).toHaveCount(0);

    // Keyboard activation on the focused React Flow node also selects Arrays
    const reactFlowNode = page.locator('.react-flow__node[data-id="topic-1"]');
    await reactFlowNode.focus();
    await page.keyboard.press("Enter");
    await expect(detailPanel).toBeVisible();

    expect(runtimeErrors).toEqual([]);
  });
});
