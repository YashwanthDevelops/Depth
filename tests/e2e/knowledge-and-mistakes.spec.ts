import { expect, test } from "@playwright/test";

test.describe("Knowledge Base, rich editor and Mistake Journal (#37)", () => {
  test("captures a quick note in a session, expands it, compares approaches, follows backlink, restores version, searches and tracks mistakes", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("depth-shell")).toBeVisible();

    // Start a quick solve session from Today.
    await page.getByRole("button", { name: "Start session" }).click();
    await page.getByRole("button", { name: "Quick Start" }).click();
    await expect(page.getByTestId("solve-work")).toBeVisible();

    // Capture a quick note and tag a mistake.
    await page.getByPlaceholder("Add a note (N)").fill("Use HashMap to look up complement.");
    await page.locator("summary", { hasText: "Mistakes and reflection" }).click();
    await page.getByRole("button", { name: "Edge cases", exact: true }).click();

    // Expand quick note without losing attempt context.
    await page.getByTestId("expand-quick-note-button").click();
    await expect(page.getByTestId("knowledge-workspace")).toBeVisible();
    await expect(page.getByTestId("note-attempt-context")).toBeVisible();

    // Switch to Markdown mode and check content preserved.
    await page.getByTestId("editor-mode-markdown").click();
    await expect(page.getByTestId("markdown-textarea")).toHaveValue(
      /Use HashMap to look up complement\./,
    );

    // Create a named version snapshot.
    await page.getByRole("button", { name: /Versions/ }).click();
    await page.getByTestId("snapshot-label-input").fill("First insight");
    await page.locator("form").filter({ has: page.getByTestId("snapshot-label-input") }).getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("version-item").first()).toContainText("First insight");

    // Edit note body, then preview and restore the snapshot.
    await page.getByTestId("markdown-textarea").fill("Temporary draft content");
    await page.getByTestId("version-item").filter({ hasText: "First insight" }).click();
    await expect(page.getByTestId("version-preview-pane")).toBeVisible();
    await page.getByTestId("restore-version-button").click();
    await expect(page.getByTestId("markdown-textarea")).toHaveValue(
      /Use HashMap to look up complement\./,
    );

    // Add two approaches and compare them side by side.
    await page.getByTestId("add-approach-button").click();
    await expect(page.getByTestId("approach-card")).toHaveCount(1);
    await page.getByTestId("add-approach-button").click();
    await expect(page.getByTestId("approach-card")).toHaveCount(2);
    const cards = page.getByTestId("approach-card");
    await cards.nth(0).getByLabel("Approach title").fill("Two pointers (failed)");
    await cards.nth(0).getByLabel("Approach status").selectOption("unsuccessful");
    await cards.nth(1).getByLabel("Approach title").fill("HashMap one pass");
    await cards.nth(1).getByLabel("Approach status").selectOption("optimal");
    await cards.nth(1).getByRole("button", { name: "Mark preferred" }).click();
    await expect(cards.nth(1).getByRole("button", { name: "Preferred" })).toBeVisible();

    await page.getByLabel("Left approach to compare").selectOption({ index: 1 });
    await page.getByLabel("Right approach to compare").selectOption({ index: 2 });
    await expect(page.getByTestId("approach-comparison-view")).toBeVisible();

    // Create a second note linking back to the first note and follow the backlink.
    const firstTitle = await page.getByTestId("note-title-input").inputValue();
    await page.getByTestId("quick-capture-input").fill(`Follow-up referencing [[${firstTitle}]]`);
    await page.getByRole("button", { name: "Capture note" }).click();
    await expect(page.getByTestId("note-title-input")).toHaveValue(/Follow-up referencing/);

    // Go back to first note and verify backlink exists and navigates.
    await page.getByTestId("knowledge-note-item").filter({ hasText: "LC-" }).click();
    await page.getByRole("button", { name: /Backlinks/ }).click();
    await expect(page.getByTestId("backlink-item").first()).toBeVisible();
    await page.getByTestId("backlink-item").first().click();
    await expect(page.getByTestId("note-title-input")).toHaveValue(/Follow-up referencing/);

    // Find note via Command Palette search.
    await page.getByTestId("command-palette-trigger").click();
    await page.getByTestId("command-palette-input").fill("HashMap");
    await expect(page.locator('[data-option-kind="note"]').first()).toBeVisible();
    await page.keyboard.press("Escape");

    // Open Mistake Journal and confirm empty/ready state renders cleanly.
    await page.getByRole("button", { name: "Mistake Journal" }).click();
    await expect(page.getByTestId("mistake-journal-workspace")).toBeVisible();
  });
});
