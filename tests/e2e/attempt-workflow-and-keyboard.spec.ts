import { expect, test, type Page } from "@playwright/test";

function attachRuntimeErrorListeners(page: Page): string[] {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(msg.text());
    }
  });
  return runtimeErrors;
}

test.describe("Reliable attempt recording, undo, and keyboard-driven practice", () => {
  test("recovers aborted writes with Retry without duplicates, restores existing history on Undo across views and reload, and advances only via explicit Next", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const todayPanel = page.getByTestId("today-panel");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // Open #1 (LC 485) from Today
    await todayPanel.getByTestId("today-open-question").click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();

    const row1 = drawer.getByTestId("question-row-lc-485");
    await expect(row1).toHaveAttribute("data-expanded", "true");

    // 1. Verify four labeled outcome controls in a 2x2 grid with unselected neutral state
    const outcomeGrid = row1.getByTestId("outcome-grid-lc-485");
    const couldNotSolve = outcomeGrid.getByTestId(
      "record-attempt-lc-485-could_not_solve",
    );
    const solvedWithHelp = outcomeGrid.getByTestId(
      "record-attempt-lc-485-solved_with_help",
    );
    const independentDiff = outcomeGrid.getByTestId(
      "record-attempt-lc-485-independent_with_difficulty",
    );
    const confidentOptimal = outcomeGrid.getByTestId(
      "record-attempt-lc-485-confident_and_optimal",
    );

    await expect(couldNotSolve).toHaveAttribute("aria-pressed", "false");
    await expect(solvedWithHelp).toHaveAttribute("aria-pressed", "false");
    await expect(independentDiff).toHaveAttribute("aria-pressed", "false");
    await expect(confidentOptimal).toHaveAttribute("aria-pressed", "false");

    // Record initial saved history on #1 ("Could not solve") -> stays on #1 (no auto-advance)
    await couldNotSolve.click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(row1).toHaveAttribute("data-expanded", "true");
    await expect(row1).toHaveAttribute("data-attempt-count", "1");
    await expect(couldNotSolve).toHaveAttribute("aria-pressed", "true");
    await expect(couldNotSolve).toHaveAttribute("data-selected", "true");

    const feedback1 = row1.getByTestId("attempt-feedback-lc-485");
    await expect(feedback1).toHaveAttribute("data-feedback-status", "saved");
    await expect(feedback1).toContainText("Saved");
    await expect(feedback1.getByTestId("undo-attempt-lc-485")).toBeVisible();
    await expect(feedback1.getByTestId("next-question-lc-485")).toBeVisible();

    // 2. Abort the next IndexedDB write with existing saved history present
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

    await confidentOptimal.click();
    await expect(feedback1).toHaveAttribute("data-feedback-status", "failed");
    await expect(feedback1).toContainText("Could not save attempt");
    await expect(shell).toHaveAttribute("data-attempts-persisted", "false");
    const retryBtn = feedback1.getByTestId("retry-attempt-lc-485");
    await expect(retryBtn).toBeVisible();

    // 3. Click Retry -> reuses exact attempt identity (no duplicate), transitions to Saved, stays on #1
    await retryBtn.click();
    await expect(feedback1).toHaveAttribute("data-feedback-status", "saved");
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(row1).toHaveAttribute("data-expanded", "true");
    await expect(row1).toHaveAttribute("data-attempt-count", "2");
    await expect(row1).toHaveAttribute("data-independent", "true");
    await expect(confidentOptimal).toHaveAttribute("aria-pressed", "true");
    await expect(couldNotSolve).toHaveAttribute("aria-pressed", "false");

    const storedAfterRetry = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open("depth-prototype-db", 2);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = db.transaction("attempts", "readonly");
      const all = await new Promise<unknown[]>((resolve, reject) => {
        const req = tx.objectStore("attempts").getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return all.length;
    });
    expect(storedAfterRetry).toBe(2);

    // 4. Undo removes only the retried attempt and preserves existing saved history ("Could not solve")
    await feedback1.getByTestId("undo-attempt-lc-485").click();
    await expect(feedback1).toHaveAttribute("data-feedback-status", "undone");
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(row1).toHaveAttribute("data-attempt-count", "1");
    await expect(row1).toHaveAttribute("data-latest-outcome", "could_not_solve");
    await expect(row1).toHaveAttribute("data-independent", "false");
    await expect(couldNotSolve).toHaveAttribute("aria-pressed", "true");
    await expect(confidentOptimal).toHaveAttribute("aria-pressed", "false");
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("0 / 7");

    // 5. Record again on #1, then advance explicitly via Next to #2 (LC 674)
    await solvedWithHelp.click();
    await expect(feedback1).toHaveAttribute("data-feedback-status", "saved");
    await feedback1.getByTestId("next-question-lc-485").click();

    const row2 = drawer.getByTestId("question-row-lc-121");
    await expect(row2).toHaveAttribute("data-expanded", "true");
    await expect(row1).toHaveAttribute("data-expanded", "false");

    // Record on #2 under the Unattempted filter -> stays on #2 with Saved/Undo/Next visible, then Undo restores #2 to unattempted
    await drawer.getByTestId("drawer-filter-unattempted").click();
    await expect(row2).toHaveAttribute("data-expanded", "true");
    await row2.getByTestId("record-attempt-lc-121-confident_and_optimal").click();
    await expect(row2).toHaveAttribute("data-expanded", "true");
    await expect(row2.getByTestId("attempt-feedback-lc-121")).toHaveAttribute(
      "data-feedback-status",
      "saved",
    );
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("2 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("1 / 7");

    await row2.getByTestId("undo-attempt-lc-121").click();
    await expect(row2.getByTestId("attempt-feedback-lc-121")).toHaveAttribute(
      "data-feedback-status",
      "undone",
    );
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(row2).toHaveAttribute("data-covered", "false");
    await expect(row2).toHaveAttribute("data-attempt-count", "0");
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("0 / 7");

    // Close drawer -> Today reflects restored queue (#2 is recommended again) and counts
    await page.keyboard.press("Escape");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-covered-summary")).toContainText("1/288 covered");
    await expect(todayPanel.getByTestId("today-queue-summary")).toContainText("287 remaining");
    await expect(todayPanel.getByTestId("today-recommended-card")).toHaveAttribute(
      "data-practice-number",
      "2",
    );

    // Reload -> verifies Undo persisted cleanly across reload and across All Problems
    await page.reload();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(todayPanel.getByTestId("today-covered-summary")).toContainText("1/288 covered");
    await expect(todayPanel.getByTestId("today-recommended-card")).toHaveAttribute(
      "data-practice-number",
      "2",
    );

    await todayPanel.getByTestId("today-all-problems-link").click();
    await expect(page.getByTestId("summary-this-pass")).toContainText("1 / 288");
    await expect(page.getByTestId("sequence-row-lc-121")).toHaveAttribute(
      "data-latest-outcome",
      "none",
    );

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("completes a full keyboard-only practice journey from Today and focus mode with reduced motion while protecting text entry, native controls, and repeated keys", async ({
    page,
    context,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });

    await context.route("https://leetcode.com/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><head><title>Mock LeetCode</title></head><body>Mock</body></html>",
      });
    });

    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const todayPanel = page.getByTestId("today-panel");
    const rightAside = page.getByTestId("context-panel-aside");

    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-reduced-motion", "true");
    await expect(rightAside).toHaveCSS("transition-property", "none");

    // 1. Enter Focus mode, then press T -> Today becomes visible and focused
    await page.keyboard.press("f");
    await expect(rightAside).toBeHidden();

    await page.keyboard.press("t");
    await expect(rightAside).toBeVisible();
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-open-question")).toBeFocused();

    // 2. Use J/K in Today to move down to #2 and back up to #1, then Enter to open #1
    await page.keyboard.press("j");
    await expect(todayPanel.getByTestId("today-queue-item-lc-121")).toBeFocused();
    await page.keyboard.press("k");
    await expect(todayPanel.getByTestId("today-open-question")).toBeFocused();
    await page.keyboard.press("Enter");

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    const row1 = drawer.getByTestId("question-row-lc-485");
    await expect(row1).toHaveAttribute("data-expanded", "true");

    // 3. Press Enter while drawer (not a native control) has focus -> opens LeetCode in a new tab
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      page.keyboard.press("Enter"),
    ]);
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe("https://leetcode.com/problems/max-consecutive-ones/");
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await popup.close();

    // 4. Press 4 to record "Confident and optimal" -> stays on #1, marks selected
    await page.keyboard.press("4");
    await expect(row1).toHaveAttribute("data-expanded", "true");
    await expect(row1).toHaveAttribute("data-attempt-count", "1");
    await expect(row1).toHaveAttribute("data-latest-outcome", "confident_and_optimal");
    await expect(
      row1.getByTestId("record-attempt-lc-485-confident_and_optimal"),
    ).toHaveAttribute("aria-pressed", "true");

    // 5. Repeated key presses are ignored (no duplicate attempt recorded)
    await page.evaluate(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "4",
          repeat: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(row1).toHaveAttribute("data-attempt-count", "1");

    // 6. Native control Enter protection: focusing question trigger and pressing Enter collapses the row instead of opening LeetCode
    const trigger1 = drawer.getByTestId("question-trigger-lc-485");
    await trigger1.focus();
    await page.keyboard.press("Enter");
    await expect(row1).toHaveAttribute("data-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(row1).toHaveAttribute("data-expanded", "true");

    // 7. J/K navigates between questions inside the drawer
    await page.keyboard.press("j");
    const row2 = drawer.getByTestId("question-row-lc-121");
    await expect(row2).toHaveAttribute("data-expanded", "true");
    await expect(row1).toHaveAttribute("data-expanded", "false");
    await page.keyboard.press("k");
    await expect(row1).toHaveAttribute("data-expanded", "true");

    // 8. Text entry protection: typing 1-4 and j/k in search input does not trigger practice shortcuts
    await page.keyboard.press("/");
    const searchInput = page.getByTestId("command-palette-input");
    await expect(searchInput).toBeFocused();
    await page.keyboard.type("1j2k");
    await expect(searchInput).toHaveValue("1j2k");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("command-palette-dialog")).toHaveCount(0);
    await expect(row1).toHaveAttribute("data-attempt-count", "1");
    await expect(row1).toHaveAttribute("data-expanded", "true");

    // 9. Escape dismisses the drawer and restores focus to Today's Open question button
    await page.keyboard.press("Escape");
    await expect(todayPanel).toBeVisible();
    await expect(todayPanel.getByTestId("today-open-question")).toBeFocused();

    // 10. Question destination from Focus mode via / search becomes visible immediately
    await page.keyboard.press("f");
    await expect(rightAside).toBeHidden();
    await page.keyboard.press("/");
    await expect(searchInput).toBeFocused();
    await page.keyboard.type("Two Sum");
    await page.keyboard.press("Enter");

    await expect(rightAside).toBeVisible();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("question-row-lc-1")).toHaveAttribute(
      "data-expanded",
      "true",
    );

    // Escape closes the drawer and restores focus to the command palette trigger
    await page.keyboard.press("Escape");
    await expect(todayPanel).toBeVisible();
    await expect(page.getByTestId("command-palette-trigger")).toBeFocused();

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});
