import { expect, test } from "@playwright/test";

test.describe("timed mock runner", () => {
  test("runs an isolated two-question mock, persists across reload, prevents resume after submit, and honors pause policy", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    // Start a preparation cycle in Planner
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-empty")).toBeVisible();
    await page.getByTestId("mocks-open-planner").click();
    await page.getByTestId("planner-empty").getByTestId("onboarding-card").getByTestId("begin-preparation-button").click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();

    // Open Mocks and verify duration & pause policy shown before start, prompts NOT revealed
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-workspace")).toBeVisible();
    await expect(page.getByTestId("mock-slot-01")).toContainText("60m");
    await expect(page.getByTestId("mock-slot-01")).toContainText("Pause disabled");
    await expect(page.getByTestId("mock-slot-01")).not.toContainText("Fictional Problem 01-A");
    await expect(page.getByTestId("mock-slot-01")).not.toContainText("parcel weights");

    // Start Mock 01
    await page.getByTestId("mock-start-01").click();
    await expect(page.getByTestId("mock-runner")).toBeVisible();

    // Verify full isolation: no primary navigation, no search/command palette trigger, no companion views
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
    await expect(page.getByTestId("command-palette-trigger")).toHaveCount(0);
    await expect(page.getByTestId("mock-active-question-title")).toHaveText("Fictional Problem 01-A");
    await expect(page.getByTestId("mock-pause-button")).toBeDisabled();
    await expect(page.getByTestId("mock-pause-button")).toContainText("Pause disabled");

    // Global shortcut Ctrl+K must NOT open command palette during mock
    await page.keyboard.press("Control+k");
    await expect(page.getByTestId("command-palette")).toHaveCount(0);

    // Capture shared countdown and verify Q1 starts Untouched
    await expect(page.getByTestId("mock-question-status-1")).toHaveText("Untouched");
    await expect(page.getByTestId("mock-question-status-2")).toHaveText("Untouched");

    // Switch to Q2 via keyboard (focus + Enter) -> Q1 stays Untouched
    await page.getByTestId("mock-question-tab-2").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("mock-active-question-title")).toHaveText("Fictional Problem 01-B");
    await expect(page.getByTestId("mock-question-status-1")).toHaveText("Untouched");
    await expect(page.getByTestId("mock-question-status-2")).toHaveText("Untouched");

    // Record work on Q2 -> Q2 becomes Attempted, Q1 remains Untouched
    await page.getByTestId("mock-active-work-input").fill("BFS over the grid with visited set.");
    await expect(page.getByTestId("mock-question-status-2")).toHaveText("Attempted");
    await expect(page.getByTestId("mock-question-status-1")).toHaveText("Untouched");

    // Capture deadline text, reload, and verify active mock, work, and statuses persist
    const headerMetaBeforeReload = await page.getByTestId("mock-runner").locator("header").innerText();
    await page.waitForTimeout(250);
    await page.reload();
    await expect(page.getByTestId("mock-runner")).toBeVisible();
    await expect(page.getByTestId("mock-active-question-title")).toHaveText("Fictional Problem 01-B");
    await expect(page.getByTestId("mock-active-work-input")).toHaveValue("BFS over the grid with visited set.");
    await expect(page.getByTestId("mock-question-status-1")).toHaveText("Untouched");
    await expect(page.getByTestId("mock-question-status-2")).toHaveText("Attempted");
    const headerMetaAfterReload = await page.getByTestId("mock-runner").locator("header").innerText();
    expect(headerMetaAfterReload).toContain("Pause disabled");
    expect(headerMetaAfterReload).toContain("60m");
    // Same deadline minute preserved across reload
    const deadlineMatch = headerMetaBeforeReload.match(/Deadline\s+[^\s·]+/);
    if (deadlineMatch) {
      expect(headerMetaAfterReload).toContain(deadlineMatch[0]);
    }

    // Submit early -> durable summary shown, cannot restart/resume
    await page.getByTestId("mock-submit-button").click();
    await page.getByTestId("mock-submit-confirm").click();
    await expect(page.getByTestId("mock-submission-summary")).toBeVisible();
    await expect(page.getByTestId("mock-submission-outcome")).toHaveText("submitted");
    await expect(page.getByTestId("mock-submission-q-1")).toContainText("Untouched");
    await expect(page.getByTestId("mock-submission-q-2")).toContainText("Attempted");
    await expect(page.getByTestId("mock-start-01")).toHaveCount(0);
    await expect(page.getByTestId("mock-view-result-01")).toBeVisible();

    // Reload after submission -> still shows durable result, never resumes
    await page.reload();
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mock-runner")).toHaveCount(0);
    await expect(page.getByTestId("mock-submission-summary")).toBeVisible();
    await expect(page.getByTestId("mock-submission-outcome")).toHaveText("submitted");
    await expect(page.getByTestId("mock-start-01")).toHaveCount(0);
    await expect(page.getByTestId("mock-view-result-01")).toBeVisible();

    // Enable pause policy before starting Mock 02 -> pause & resume work
    await page.getByTestId("mocks-pause-policy-toggle").check();
    await expect(page.getByTestId("mock-slot-02")).toContainText("Pause allowed");
    await page.getByTestId("mock-start-02").click();
    await expect(page.getByTestId("mock-runner")).toBeVisible();
    await expect(page.getByTestId("mock-pause-button")).toBeEnabled();
    await page.getByTestId("mock-pause-button").click();
    await expect(page.getByTestId("mock-shared-countdown")).toContainText("Paused");
    await expect(page.getByTestId("mock-active-work-input")).toBeDisabled();
    await page.getByTestId("mock-resume-button").click();
    await expect(page.getByTestId("mock-active-work-input")).toBeEnabled();
    await page.getByTestId("mock-submit-button").click();
    await page.getByTestId("mock-submit-confirm").click();
    await expect(page.getByTestId("mock-submission-summary")).toBeVisible();
  });
});
