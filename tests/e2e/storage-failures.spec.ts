import { expect, test, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

async function openAttempts(page: Page, restored = false) {
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-hydrated", "true");
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");
  const branch = page.getByTestId("subtopic-node-topic-1-running-state");
  if (!restored) {
    await page.getByTestId("topic-expand-toggle-topic-1").click();
  }
  await branch.click();
  return page.getByTestId("question-row-lc-485");
}

async function expectSessionOnlyAttempt(page: Page) {
  await page.goto("/");
  const row = await openAttempts(page);
  await row.getByRole("button", { name: "Solved with help" }).click();
  await expect(row).toHaveAttribute("data-attempt-count", "1");
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-persisted", "false");
  await page.reload();
  await openAttempts(page);
  await expect(row).toHaveAttribute("data-attempt-count", "0");
}

test("missing IndexedDB keeps attempts usable without claiming durability", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await expectSessionOnlyAttempt(page);
});

test("denied IndexedDB access still hydrates the roadmap and attempts", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new DOMException("Storage denied", "SecurityError");
      },
    });
  });
  await expectSessionOnlyAttempt(page);
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");
});

test("a later save recovers an aborted attempt before reporting persistence", async ({ page }) => {
  await page.goto("/");
  const row = await openAttempts(page);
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
  await row.getByRole("button", { name: "Confident and optimal" }).click();
  await expect(row).toHaveAttribute("data-independent", "true");
  await row.getByRole("button", { name: "Solved with help" }).click();
  await expect(row).toHaveAttribute("data-attempt-count", "2");
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-persisted", "true");

  await page.reload();
  await openAttempts(page, true);
  await expect(row).toHaveAttribute("data-attempt-count", "2");
  await expect(row).toHaveAttribute("data-independent", "true");
  await expect(row).toHaveAttribute("data-latest-outcome", "solved_with_help");
});
