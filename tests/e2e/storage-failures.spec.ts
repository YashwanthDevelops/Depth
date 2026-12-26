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
  await page.getByTestId("question-trigger-lc-485").click();
  return page.getByTestId("question-row-lc-485");
}

async function expectSessionOnlyAttempt(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("storage-recovery-notice")).toContainText("Session only");
  const row = await openAttempts(page);
  await row.getByRole("button", { name: "Solved with help" }).click();
  await expect(row).toHaveAttribute("data-attempt-count", "1");
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-persisted", "false");
  await page.reload();
  await openAttempts(page);
  await expect(row).toHaveAttribute("data-attempt-count", "0");
}

test("clearly distinguishes a new history from unavailable history", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("storage-recovery-notice")).toContainText("No attempts saved yet");

  await page.addInitScript(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (storeNames, mode, ...options) {
      const names = typeof storeNames === "string" ? [storeNames] : Array.from(storeNames);
      if (names.includes("attempts") && mode === "readonly") {
        throw new DOMException("Storage read failed", "UnknownError");
      }
      return transaction.call(this, storeNames, mode, ...options);
    };
  });
  await page.reload();
  await expect(page.getByTestId("storage-recovery-notice")).toContainText("reload when browser storage is available");
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-persisted", "false");
});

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

test("retries a failed viewport write when the viewport has not moved", async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    window.addEventListener("restore-viewport-writes", () => {
      IDBObjectStore.prototype.put = put;
    }, { once: true });
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.name === "preferences" && args[1] === "roadmap-viewport") {
        this.transaction.abort();
      }
      return request;
    };
  });
  await page.goto("/");
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");

  const fitView = page.getByRole("button", { name: "Fit view" });
  await fitView.click();
  await expect(page.getByText(/Roadmap preference save failed/)).toBeVisible();
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-persisted", "false");
  await page.evaluate(() => window.dispatchEvent(new Event("restore-viewport-writes")));
  await fitView.click();
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-persisted", "true");
  await page.reload();
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");
});

test("lets another tab upgrade IndexedDB without losing saved attempts or preferences", async ({ page, context }) => {
  await page.goto("/");
  const row = await openAttempts(page);
  await row.getByRole("button", { name: "Solved with help" }).click();
  await expect(page.getByTestId("depth-shell")).toHaveAttribute("data-attempts-persisted", "true");
  await page.getByRole("button", { name: "Fit view" }).click();
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-persisted", "true");

  const upgradeTab = await context.newPage();
  await upgradeTab.goto("/");
  const preserved = await upgradeTab.evaluate(async () => {
    const currentVersion = await new Promise<number>((resolve, reject) => {
      const req = indexedDB.open("depth-prototype-db");
      req.onsuccess = () => {
        const version = req.result.version;
        req.result.close();
        resolve(version);
      };
      req.onerror = () => reject(req.error);
    });
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("depth-prototype-db", currentVersion + 1);
      request.onupgradeneeded = () => request.result.createObjectStore("upgrade-marker");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction(["attempts", "preferences"], "readonly");
    const attempts = await new Promise<unknown[]>((resolve, reject) => {
      const request = transaction.objectStore("attempts").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const viewport = await new Promise<unknown>((resolve, reject) => {
      const request = transaction.objectStore("preferences").get("roadmap-viewport");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { attemptCount: attempts.length, hasViewport: viewport !== undefined };
  });
  expect(preserved).toEqual({ attemptCount: 1, hasViewport: true });
});
