import { expect, test } from "@playwright/test";

test.describe("Offline experience, backups and data management", () => {
  test("displays storage health, supports JSON & ZIP export, attachment, validation, restore, and separated destructive actions", async ({
    page,
    context,
  }) => {
    await page.goto("/");

    // Navigate to Data & Backups workspace from primary rail
    const navButton = page.getByRole("button", { name: "Data & Backups" });
    await expect(navButton).toBeVisible();
    await navButton.click();

    await expect(page.getByTestId("data-backup-workspace")).toBeVisible();
    await expect(page.getByTestId("storage-durability-badge")).toContainText("Durable");
    await expect(page.getByTestId("storage-location")).toContainText("IndexedDB");
    await expect(page.getByTestId("storage-counts-grid")).toBeVisible();

    // Manifest is reachable and valid
    const manifestResponse = await page.request.get("/manifest.webmanifest");
    expect(manifestResponse.ok()).toBe(true);
    const manifest = (await manifestResponse.json()) as {
      name?: string;
      display?: string;
      icons?: unknown[];
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.name).toContain("Depth");
    expect(Array.isArray(manifest.icons) && manifest.icons.length).toBeGreaterThan(0);

    // Service worker file is served
    const swResponse = await page.request.get("/sw.js");
    expect(swResponse.ok()).toBe(true);

    // Upload a local offline attachment
    const attachmentInput = page.getByTestId("attachment-file-input");
    await attachmentInput.setInputFiles({
      name: "study-note.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Offline attachment content for round-trip verification."),
    });
    await expect(page.getByTestId("backup-notice")).toContainText('Saved local attachment "study-note.txt"');
    await expect(page.getByText("study-note.txt", { exact: true })).toBeVisible();

    // Export versioned JSON backup and verify last export updates
    const jsonDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("export-json-btn").click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toMatch(/^depth-backup-.*\.json$/);
    await expect(page.getByTestId("last-export-value")).not.toContainText("Never");

    // Export complete ZIP bundle with attachment
    const zipDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("export-zip-btn").click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toMatch(/^depth-bundle-.*\.zip$/);
    await expect(page.getByTestId("backup-notice")).toContainText("1 attachment(s)");
    const zipPath = await zipDownload.path();
    expect(zipPath).toBeTruthy();

    // Invalid restore file is rejected without touching existing data
    await page.getByTestId("restore-file-input").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"format":"wrong","schemaVersion":99}'),
    });
    await expect(page.getByTestId("restore-errors")).toBeVisible();
    await expect(page.getByText("study-note.txt", { exact: true })).toBeVisible();

    // Valid ZIP bundle shows preview counts and requires confirmation checkbox before restore
    await page.getByTestId("restore-file-input").setInputFiles(zipPath!);
    await expect(page.getByTestId("restore-preview")).toContainText("Valid backup ready to preview");
    const restoreBtn = page.getByTestId("restore-confirm-btn");
    await expect(restoreBtn).toBeDisabled();
    await page.getByTestId("restore-confirm-checkbox").check();
    await expect(restoreBtn).toBeEnabled();

    // All 5 destructive actions are separated and present
    await expect(page.getByTestId("action-workspace-reset")).toBeVisible();
    await expect(page.getByTestId("action-archive-cycle")).toBeVisible();
    await expect(page.getByTestId("action-experimental-cleanup")).toBeVisible();
    await expect(page.getByTestId("action-progress-reset")).toBeVisible();
    await expect(page.getByTestId("action-full-delete")).toBeVisible();

    // Full delete requires typing DELETE
    await page.getByTestId("action-full-delete").click();
    await expect(page.getByTestId("destructive-confirm-dialog")).toBeVisible();
    await expect(page.getByTestId("confirm-destructive-btn")).toBeDisabled();
    await page.getByTestId("full-delete-confirm-input").fill("DELETE");
    await expect(page.getByTestId("confirm-destructive-btn")).toBeEnabled();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("destructive-confirm-dialog")).toBeHidden();

    // Offline indicator responds to connectivity loss and reconnection
    await context.setOffline(true);
    await expect(page.getByTestId("offline-indicator")).toBeVisible();
    await expect(page.getByTestId("connection-status")).toContainText("Offline mode");
    await context.setOffline(false);
    await expect(page.getByTestId("offline-indicator")).toBeHidden();
    await expect(page.getByTestId("connection-status")).toContainText("Online");
  });
});
