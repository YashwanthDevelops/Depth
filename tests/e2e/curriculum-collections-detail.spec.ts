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
    await expect(page.getByTestId("detail-restore-button")).toBeVisible();

    await page.getByRole("button", { name: "Curriculum", exact: true }).click();
    await page.getByTestId("editor-tab-archived").click();
    await expect(page.getByTestId(`restore-archived-${qId}`)).toBeVisible();
    await page.getByTestId(`restore-archived-${qId}`).click();
    await expect(page.getByText("No archived questions")).toBeVisible();
  });
});
