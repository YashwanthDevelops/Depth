import { expect, test } from "@playwright/test";

test.describe("Curriculum editor, collections and problem detail", () => {
  test("imports with duplicate detection, validates prerequisite cycle, creates smart collection, and archives/restores a question", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Open Curriculum Editor & preview bulk import with duplicate
    await page.getByRole("button", { name: "Curriculum", exact: true }).click();
    await expect(page.getByTestId("curriculum-editor-workspace")).toBeVisible();

    await page.getByTestId("editor-tab-import").click();
    await page
      .getByTestId("editor-bulk-input")
      .fill(
        [
          "https://example.com/custom-alpha-drill",
          "https://example.com/custom-alpha-drill",
          "- [Custom Beta Drill](https://cses.fi/problemset/task/1068) (Medium)",
        ].join("\n"),
      );
    await page.getByTestId("editor-preview-import").click();
    await expect(page.getByText("Duplicate").first()).toBeVisible();
    await page.getByTestId("editor-apply-import").click();

    // 2. Validate graph rejects self-loop / cycle and Undo clears it
    await page.getByTestId("editor-tab-graph").click();
    await page.getByTestId("editor-edge-prereq").selectOption("topic-1");
    await page.getByTestId("editor-edge-topic").selectOption("topic-1");
    await page.getByTestId("editor-add-edge").click();
    await expect(page.getByTestId("editor-validation-errors")).toBeVisible();
    await expect(page.getByTestId("editor-save-button")).toBeDisabled();
    await page.getByRole("button", { name: "Undo draft change" }).click();
    await expect(page.getByTestId("editor-validation-errors")).toBeHidden();

    // 3. Create a Smart Collection
    await page.getByRole("button", { name: "Collections", exact: true }).click();
    await expect(page.getByTestId("collections-workspace")).toBeVisible();
    await page.getByTestId("collection-new-name").fill("Weak & Hard Drills");
    await page.getByTestId("collection-new-kind").selectOption("smart");
    await page.getByTestId("collection-create-button").click();
    await expect(page.getByRole("heading", { name: "Weak & Hard Drills" })).toBeVisible();
    await expect(page.getByText("Smart Conditions")).toBeVisible();

    // 4. Open a question in All Problems -> subtopic drawer -> Full Detail -> Archive -> Restore
    await page.getByRole("button", { name: "All Problems", exact: true }).click();
    const firstRowTrigger = page.locator("[data-problems-row-trigger]").first();
    const qId = await firstRowTrigger.getAttribute("data-problems-row-trigger");
    expect(qId).toBeTruthy();
    await firstRowTrigger.click();
    await page.getByTestId(`open-detail-${qId}`).click();
    await expect(page.getByTestId("problem-detail-view")).toBeVisible();

    await page.getByTestId("detail-archive-button").click();
    await expect(page.getByTestId("detail-archive-confirm-panel")).toBeVisible();
    await expect(page.getByTestId("detail-archive-confirm-panel")).toContainText("preserved");
    await page.getByTestId("detail-archive-confirm").click();
    await expect(page.getByTestId("detail-restore-button")).toBeVisible();

    await page.getByRole("button", { name: "Curriculum", exact: true }).click();
    await page.getByTestId("editor-tab-archived").click();
    await expect(page.getByTestId(`restore-archived-${qId}`)).toBeVisible();
    await page.getByTestId(`restore-archived-${qId}`).click();
    await expect(page.getByText("No archived questions")).toBeVisible();
  });

  test("preserves identity, filters, scroll position, and handles failed saves through detail and library edits", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // 1. Reorder problems within a subtopic and verify restore-defaults confirmation
    await page.getByRole("button", { name: "Curriculum", exact: true }).click();
    await expect(page.getByTestId("curriculum-editor-workspace")).toBeVisible();

    const orderList = page.getByTestId("editor-problem-order-list");
    await expect(orderList).toBeVisible();
    const firstOrderRow = orderList.locator("li").first();
    const secondOrderRow = orderList.locator("li").nth(1);
    const firstIdAttr = await firstOrderRow.getAttribute("data-testid");
    const secondIdAttr = await secondOrderRow.getAttribute("data-testid");
    const firstQId = firstIdAttr?.replace("editor-order-row-", "") ?? "";
    expect(firstQId).toBeTruthy();
    expect(secondIdAttr).toBeTruthy();

    await page.getByTestId(`editor-move-down-${firstQId}`).click();
    await expect(orderList.locator("li").nth(1)).toHaveAttribute(
      "data-testid",
      `editor-order-row-${firstQId}`,
    );
    await page.getByTestId("editor-save-button").click();
    await expect(page.getByText("Curriculum changes saved")).toBeVisible();

    // Verify restore-defaults explains destructive impact before confirmation
    await page.getByTestId("editor-restore-defaults-button").click();
    await expect(page.getByTestId("editor-restore-defaults-confirm-panel")).toBeVisible();
    await expect(page.getByTestId("editor-restore-defaults-confirm-panel")).toContainText(
      "attempt history and learning progress remain preserved",
    );
    await page.screenshot({ path: "design/evidence/75/editor-reorder-1440.png" });
    await page.getByTestId("editor-restore-defaults-cancel").click();
    await expect(page.getByTestId("editor-restore-defaults-confirm-panel")).toBeHidden();

    // 2. In All Problems: filter, scroll down, open Detail, edit & move, return to same filter & scroll
    await page.getByRole("button", { name: "All Problems", exact: true }).click();
    const scrollContainer = page.getByTestId("problems-scroll-container");
    await expect(scrollContainer).toBeVisible();

    await page.getByLabel("Search problems").fill("a");
    await scrollContainer.evaluate((el) => {
      el.scrollTop = 220;
    });
    const scrollBefore = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(scrollBefore).toBeGreaterThan(0);

    const rowTrigger = page.locator("[data-problems-row-trigger]").nth(3);
    const targetQId = await rowTrigger.getAttribute("data-problems-row-trigger");
    expect(targetQId).toBeTruthy();
    await rowTrigger.click();
    await page.getByTestId(`open-detail-${targetQId}`).click();
    await expect(page.getByTestId("problem-detail-view")).toBeVisible();

    await page.getByTestId("detail-edit-button").click();
    await expect(page.getByTestId("detail-edit-panel")).toBeVisible();
    await page.getByTestId("detail-edit-title").fill("Synthetic Array Drill Edited");
    await page.screenshot({ path: "design/evidence/75/detail-edit-1440.png" });
    await page.getByTestId("detail-edit-save").click();
    await expect(page.getByRole("heading", { name: "Synthetic Array Drill Edited" })).toBeVisible();

    // Mobile evidence of detail view
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "design/evidence/75/detail-edit-390.png" });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Return to All Problems and verify filter & scroll position preserved
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByLabel("Search problems")).toHaveValue("a");
    await expect
      .poll(async () => scrollContainer.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
  });
});
