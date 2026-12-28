import { expect, test, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

async function openRevision(page: Page) {
  await expect(page.getByTestId("depth-shell")).toHaveAttribute(
    "data-attempts-hydrated",
    "true",
  );
  await page.getByRole("button", { name: /^Revision/ }).first().click();
  await expect(page.getByTestId("revision-workspace")).toBeVisible();
}

async function recordSingleAttempt(page: Page) {
  await expect(page.getByTestId("depth-shell")).toHaveAttribute(
    "data-attempts-hydrated",
    "true",
  );
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
    "data-viewport-hydrated",
    "true",
  );
  await page.getByTestId("topic-expand-toggle-topic-1").click();
  await page.getByTestId("subtopic-node-topic-1-running-state").click();
  await page.getByTestId("question-trigger-lc-485").click();
  const row = page.getByTestId("question-row-lc-485");
  await row.getByRole("button", { name: "Confident and optimal" }).click();
  await expect(row).toHaveAttribute("data-attempt-count", "1");
}

test("distinguishes first use, filtered empty, caught up, stale offline, and reconnect", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await openRevision(page);

  // 1. First use
  await expect(page.getByTestId("revision-workspace")).toHaveAttribute(
    "data-queue-state",
    "first-use",
  );
  await expect(page.getByTestId("revision-empty-first-use")).toContainText(
    "No reviews scheduled yet",
  );
  await page.screenshot({
    path: "design/evidence/67/revision-first-use-desktop.png",
  });

  // 2. Filtered empty -> Clear filters
  await page.getByLabel("Filter revision questions").fill("zzzz-no-match");
  await expect(page.getByTestId("revision-empty-filtered")).toContainText(
    "No reviews match these filters",
  );
  await page.getByTestId("revision-clear-filters").click();
  await expect(page.getByTestId("revision-empty-first-use")).toBeVisible();

  // 3. Return to Today, record an attempt, then verify Caught up in Revision Due tab
  await page.getByTestId("revision-return-today").click();
  await recordSingleAttempt(page);
  await openRevision(page);
  await expect(page.getByTestId("revision-workspace")).toHaveAttribute(
    "data-queue-state",
    "caught-up",
  );
  await expect(page.getByTestId("revision-empty-caught-up")).toContainText(
    "All caught up",
  );
  await page.screenshot({
    path: "design/evidence/67/revision-caught-up-desktop.png",
  });

  // 4. Offline with saved copy (stale) + Reconnect
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.getByTestId("revision-stale-banner")).toBeVisible();
  await expect(page.getByTestId("revision-stale-banner")).toContainText(
    "Viewing a saved copy",
  );
  await expect(page.getByTestId("revision-stale-banner")).toContainText(
    "Last updated at",
  );
  await page.screenshot({
    path: "design/evidence/67/revision-offline-stale-desktop.png",
  });

  // Mobile evidence for stale/offline state
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "design/evidence/67/revision-offline-stale-mobile.png",
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  await expect(page.getByTestId("revision-reconnect")).toBeVisible();
  await page.getByTestId("revision-reconnect").click();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("revision-stale-banner")).toBeHidden();
});

test("failure without cache never turns unknown counts into zero and recovers on retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const win = window as unknown as { __failAttemptsRead?: boolean };
    win.__failAttemptsRead = true;
    const origTransaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (storeNames, mode, ...rest) {
      const names =
        typeof storeNames === "string" ? [storeNames] : Array.from(storeNames);
      if (
        win.__failAttemptsRead &&
        names.includes("attempts") &&
        mode === "readonly"
      ) {
        throw new DOMException("Storage read failed", "UnknownError");
      }
      return origTransaction.call(this, storeNames, mode, ...rest);
    };
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await openRevision(page);

  await expect(page.getByTestId("revision-workspace")).toHaveAttribute(
    "data-queue-state",
    "failed-no-cache",
  );
  await expect(page.getByTestId("revision-workspace")).toHaveAttribute(
    "data-counts-known",
    "false",
  );
  await expect(page.getByTestId("revision-failed-no-cache")).toContainText(
    "Couldn't load your reviews",
  );
  // Unknown counts must render as em-dash, never 0
  await expect(page.getByTestId("revision-summary-counts")).toContainText(
    "Due —",
  );
  await expect(page.getByTestId("revision-tab-due")).toContainText("—");
  await page.screenshot({
    path: "design/evidence/67/revision-failed-no-cache-desktop.png",
  });

  // Recover on retry
  await page.evaluate(() => {
    (window as unknown as { __failAttemptsRead?: boolean }).__failAttemptsRead =
      false;
  });
  await page.getByTestId("revision-retry-load").click();
  await expect(page.getByTestId("revision-failed-no-cache")).toBeHidden();
  await expect(page.getByTestId("revision-workspace")).toHaveAttribute(
    "data-counts-known",
    "true",
  );
  await expect(page.getByTestId("revision-empty-first-use")).toBeVisible();
});

test("failed save keeps queue usable and recovers on retry", async ({
  page,
}) => {
  await page.goto("/");
  await recordSingleAttempt(page);

  // Force next attempt write to fail
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.name === "attempts") {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
      }
      return request;
    };
  });

  const row = page.getByTestId("question-row-lc-485");
  await row.getByRole("button", { name: "Solved with help" }).click();

  await openRevision(page);
  await expect(page.getByTestId("revision-failed-save")).toBeVisible();
  await expect(page.getByTestId("revision-failed-save")).toContainText(
    "Couldn't save your latest changes",
  );
  await page.getByTestId("revision-retry-save").click();
  await expect(page.getByTestId("revision-failed-save")).toBeHidden();
});
