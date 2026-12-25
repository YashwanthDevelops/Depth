import { expect, test } from "@playwright/test";

test.describe("Record attempts and persist local progress", () => {
  test("offers all four outcomes, deduplicates coverage, counts only unaided successes for independent progress, keeps prior experience separate, and restores saved results from IndexedDB after reopening", async ({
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
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(shell).toBeVisible();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // Select and expand Arrays, then open the Running state subtopic drawer (7 questions, 3 prior solves)
    await canvas.getByTestId("topic-node-topic-1").click();
    await canvas.getByTestId("topic-expand-toggle-topic-1").click();
    await canvas.getByTestId("subtopic-node-topic-1-running-state").click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");

    // Previous experience alone advances neither coverage nor independent progress
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("0 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("0 / 7");
    await expect(drawer.getByTestId("drawer-prior-summary")).toContainText("3");
    await expect(drawer.getByTestId("drawer-prior-summary")).toContainText("Separate");

    // Verify all four required outcomes are offered on a prior-solve question (#1 LC 485)
    const maxConsecutiveRow = drawer.getByTestId("question-row-lc-485");
    await expect(maxConsecutiveRow).toHaveAttribute("data-prior-review", "true");
    await expect(maxConsecutiveRow.locator('[data-status-symbol="unattempted"]')).toBeVisible();
    await expect(maxConsecutiveRow.locator('[data-prior-experience="true"]')).toBeVisible();
    await drawer.getByTestId("question-trigger-lc-485").click();
    await expect(maxConsecutiveRow).toHaveAttribute("data-expanded", "true");
    await expect(maxConsecutiveRow).toContainText("Prior solve · awaiting review");
    await expect(maxConsecutiveRow).toContainText("Not attempted this pass");

    const outcomeGroup = maxConsecutiveRow.getByRole("group", {
      name: "Record attempt for Max Consecutive Ones",
    });
    const couldNotSolveBtn = outcomeGroup.getByRole("button", { name: "Could not solve" });
    const solvedWithHelpBtn = outcomeGroup.getByRole("button", { name: "Solved with help" });
    const independentDiffBtn = outcomeGroup.getByRole("button", {
      name: "Independent with difficulty",
    });
    const confidentOptimalBtn = outcomeGroup.getByRole("button", {
      name: "Confident and optimal",
    });

    await expect(couldNotSolveBtn).toBeVisible();
    await expect(solvedWithHelpBtn).toBeVisible();
    await expect(independentDiffBtn).toBeVisible();
    await expect(confidentOptimalBtn).toBeVisible();

    // 1. Record "Could not solve" on prior-solve LC 485 -> coverage 1/7, independent 0/7, prior stays separate
    await couldNotSolveBtn.click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("0 / 7");
    await expect(drawer.getByTestId("drawer-prior-summary")).toContainText("3");
    await expect(maxConsecutiveRow).toHaveAttribute("data-covered", "true");
    await expect(maxConsecutiveRow).toHaveAttribute("data-independent", "false");
    await expect(maxConsecutiveRow).toHaveAttribute("data-latest-outcome", "could_not_solve");
    await expect(maxConsecutiveRow.locator('[data-status-symbol="could_not_solve"]').first()).toBeVisible();
    await expect(maxConsecutiveRow).toHaveAttribute("data-attempt-count", "1");
    await expect(maxConsecutiveRow).toContainText("Review");
    await expect(maxConsecutiveRow).toContainText("Prior solve · kept separate from this pass");
    await expect(couldNotSolveBtn).toHaveAttribute("data-latest", "true");

    // 2. Record "Solved with help" on the SAME question LC 485 -> coverage stays 1/7 (no double counting!), independent stays 0/7
    await solvedWithHelpBtn.click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("0 / 7");
    await expect(maxConsecutiveRow).toHaveAttribute("data-latest-outcome", "solved_with_help");
    await expect(maxConsecutiveRow.locator('[data-status-symbol="solved_with_help"]').first()).toBeVisible();
    await expect(maxConsecutiveRow).toHaveAttribute("data-attempt-count", "2");
    await expect(maxConsecutiveRow.getByTestId("question-status-lc-485")).toContainText(
      "Solved with help",
    );
    await expect(maxConsecutiveRow.getByTestId("question-status-lc-485")).toContainText(
      "2 attempts",
    );

    // 3. Record "Independent with difficulty" via keyboard Enter on LC 485 -> coverage stays 1/7, independent becomes 1/7
    await independentDiffBtn.focus();
    await page.keyboard.press("Enter");
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("1 / 7");
    await expect(maxConsecutiveRow).toHaveAttribute("data-independent", "true");
    await expect(maxConsecutiveRow).toHaveAttribute(
      "data-latest-outcome",
      "independent_with_difficulty",
    );
    await expect(
      maxConsecutiveRow.locator('[data-status-symbol="independent_with_difficulty"]').first(),
    ).toBeVisible();
    await expect(maxConsecutiveRow).toHaveAttribute("data-attempt-count", "3");

    // 4. Record "Confident and optimal" on a non-prior question (#4 LC 53 Maximum Subarray) -> coverage 2/7, independent 2/7
    const maxSubarrayRow = drawer.getByTestId("question-row-lc-53");
    await expect(maxSubarrayRow).toHaveAttribute("data-prior-review", "false");
    await drawer.getByTestId("question-trigger-lc-53").click();
    await expect(maxSubarrayRow).toHaveAttribute("data-expanded", "true");
    await expect(maxConsecutiveRow).toHaveAttribute("data-expanded", "false");
    await maxSubarrayRow
      .getByRole("button", { name: "Confident and optimal" })
      .click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("2 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("2 / 7");
    await expect(maxSubarrayRow).toHaveAttribute("data-latest-outcome", "confident_and_optimal");
    await expect(
      maxSubarrayRow.locator('[data-status-symbol="confident_and_optimal"]').first(),
    ).toBeVisible();

    // 5. Record "Solved with help" on a third question (#5 LC 152 Maximum Product Subarray) -> coverage 3/7, independent stays 2/7
    const maxProductRow = drawer.getByTestId("question-row-lc-152");
    await drawer.getByTestId("question-trigger-lc-152").click();
    await maxProductRow.getByRole("button", { name: "Solved with help" }).click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("3 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("2 / 7");
    await expect(maxProductRow).toHaveAttribute("data-covered", "true");
    await expect(maxProductRow).toHaveAttribute("data-independent", "false");

    // Verify TopicDetailPanel reflects the same saved progress immediately upon closing drawer
    await page.keyboard.press("Escape");
    const topicPanel = page.getByTestId("topic-detail-panel");
    await expect(topicPanel).toBeVisible();
    await expect(topicPanel.getByTestId("topic-coverage-summary")).toContainText("3 / 12");
    await expect(topicPanel.getByTestId("topic-independent-summary")).toContainText("2 / 12");
    await expect(topicPanel.getByTestId("topic-prior-summary")).toContainText("5");

    // Verify All Problems reflects the exact same shared progress and keeps all 30 prior solves separate
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "All Problems" }).click();
    await expect(page.getByTestId("summary-this-pass")).toContainText("3 / 288");
    await expect(page.getByTestId("summary-independent")).toContainText("2 independent");
    await expect(page.getByTestId("summary-prior-solves")).toContainText("30");
    await expect(page.getByTestId("summary-prior-solves")).toContainText("Not credited");

    await expect(page.getByTestId("sequence-row-lc-485")).toHaveAttribute(
      "data-latest-outcome",
      "independent_with_difficulty",
    );
    await expect(page.getByTestId("sequence-row-lc-485")).toContainText("Review");
    await expect(page.getByTestId("sequence-row-lc-53")).toHaveAttribute(
      "data-latest-outcome",
      "confident_and_optimal",
    );
    await expect(page.getByTestId("sequence-row-lc-152")).toHaveAttribute(
      "data-latest-outcome",
      "solved_with_help",
    );

    // 6. Reopen Depth (full page reload) and verify every saved attempt & progress count restores from IndexedDB
    await page.reload();

    await expect(shell).toBeVisible();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // Reopen Arrays -> Running state drawer and confirm all restored outcomes, counts, and prior separation
    await expect(canvas.getByTestId("topic-expand-toggle-topic-1")).toHaveAttribute("aria-expanded", "true");
    await canvas.getByTestId("subtopic-node-topic-1-running-state").click();

    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("3 / 7");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("2 / 7");
    await expect(drawer.getByTestId("drawer-prior-summary")).toContainText("3");

    const restoredLc485 = drawer.getByTestId("question-row-lc-485");
    await expect(restoredLc485).toHaveAttribute("data-covered", "true");
    await expect(restoredLc485).toHaveAttribute("data-independent", "true");
    await expect(restoredLc485).toHaveAttribute(
      "data-latest-outcome",
      "independent_with_difficulty",
    );
    await expect(restoredLc485).toHaveAttribute("data-attempt-count", "3");
    await drawer.getByTestId("question-trigger-lc-485").click();
    await expect(restoredLc485).toContainText("3 attempts");
    await expect(restoredLc485).toContainText("Review");
    await expect(restoredLc485).toContainText("Prior solve · kept separate from this pass");

    const restoredLc53 = drawer.getByTestId("question-row-lc-53");
    await expect(restoredLc53).toHaveAttribute("data-latest-outcome", "confident_and_optimal");
    await expect(restoredLc53).toHaveAttribute("data-attempt-count", "1");

    const restoredLc152 = drawer.getByTestId("question-row-lc-152");
    await expect(restoredLc152).toHaveAttribute("data-latest-outcome", "solved_with_help");
    await expect(restoredLc152).toHaveAttribute("data-attempt-count", "1");

    // Confirm restored counts in All Problems after reload as well
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "All Problems" }).click();
    await expect(page.getByTestId("summary-this-pass")).toContainText("3 / 288");
    await expect(page.getByTestId("summary-independent")).toContainText("2 independent");
    await expect(page.getByTestId("summary-prior-solves")).toContainText("30");

    // Switch to By topic view and verify restored topic & subtopic counts
    await page.getByRole("tab", { name: "By topic" }).click();
    const arraysTopicCard = page.getByTestId("curriculum-topic-topic-1");
    await expect(arraysTopicCard).toContainText("3/12 this pass");
    await expect(arraysTopicCard).toContainText("2 independent");
    await expect(arraysTopicCard).toContainText("5 prior");

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });

  test("upgrades an existing v1 IndexedDB database cleanly without losing saved viewport preferences while persisting new attempts", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    // Use a lightweight same-origin route to seed a clean v1 depth-prototype-db before the app opens it
    await page.route("**/__seed-v1-db", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><body>seed</body></html>",
      });
    });

    await page.goto("/__seed-v1-db");

    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const openReq = window.indexedDB.open("depth-prototype-db", 1);
        openReq.onupgradeneeded = () => {
          const db = openReq.result;
          if (!db.objectStoreNames.contains("preferences")) {
            db.createObjectStore("preferences");
          }
        };
        openReq.onsuccess = () => {
          const db = openReq.result;
          const tx = db.transaction("preferences", "readwrite");
          tx.objectStore("preferences").put(
            {
              viewMode: "study-path",
              viewports: {
                "study-path": { x: -40, y: 20, zoom: 0.9 },
              },
              updatedAt: "2026-12-25T09:00:00.000Z",
            },
            "roadmap-viewport",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        openReq.onerror = () => reject(openReq.error);
      });
    });

    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    // Saved v1 study-path preference is preserved across the v1 -> v2 upgrade
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    // Record an attempt in the upgraded v2 database and verify it restores on reload alongside the study-path view
    await canvas.getByTestId("study-step-expand-toggle-1").click();
    await canvas.getByTestId("subtopic-node-study-step-1--topic-1-index-placement").click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await drawer.getByTestId("question-trigger-lc-41").click();
    await drawer
      .getByTestId("question-row-lc-41")
      .getByRole("button", { name: "Confident and optimal" })
      .click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

    await page.reload();
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");

    await expect(canvas.getByTestId("study-step-expand-toggle-1")).toHaveAttribute("aria-expanded", "true");
    await canvas.getByTestId("subtopic-node-study-step-1--topic-1-index-placement").click();
    await expect(drawer.getByTestId("drawer-coverage-summary")).toContainText("1 / 3");
    await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("1 / 3");
    await expect(drawer.getByTestId("question-row-lc-41")).toHaveAttribute(
      "data-latest-outcome",
      "confident_and_optimal",
    );

    expect(runtimeErrors).toEqual([]);
  });
});
