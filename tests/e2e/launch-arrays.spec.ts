import { expect, test } from "@playwright/test";

test.describe("Depth launch and Arrays topic interaction", () => {
  test("launches in a dark desktop shell with Geist typography and displays real Arrays details on selection", async ({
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

    // Verify dark desktop palette (#080808 canvas / body, #121212 header & panel surfaces)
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

    expect(paletteAndFonts.bodyBg).toBe("rgb(8, 8, 8)");
    expect(paletteAndFonts.bodyColor).toBe("rgb(250, 250, 250)");
    expect(paletteAndFonts.headerBg).toBe("rgb(18, 18, 18)");
    expect(paletteAndFonts.bodyFont.toLowerCase()).toContain("geist");
    expect(paletteAndFonts.monoFont.toLowerCase()).toContain("geist");

    // Verify shell chrome opens on Today panel and left rail can collapse
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByRole("navigation")).toContainText("Roadmap");

    await page.getByRole("button", { name: "Collapse navigation rail" }).click();
    await expect(page.getByRole("button", { name: "Expand navigation rail" })).toBeVisible();
    await page.getByRole("button", { name: "Expand navigation rail" }).click();

    // Verify real Arrays node is rendered on the React Flow canvas
    const arraysNode = page.getByTestId("topic-node-topic-1");
    await expect(arraysNode).toBeVisible();
    await expect(arraysNode).toContainText("01");
    await expect(arraysNode).toContainText("Foundations");
    await expect(arraysNode).toContainText("Arrays");
    await expect(arraysNode).toContainText("12 problems · 3 subtopics");

    // Select Arrays on the canvas and inspect its actual curriculum details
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
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(detailPanel).toHaveCount(0);

    expect(runtimeErrors).toEqual([]);
  });
});
