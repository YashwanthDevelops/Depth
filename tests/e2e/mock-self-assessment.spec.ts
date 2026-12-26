import { expect, test } from "@playwright/test";

test.describe("mock self-assessment and Revision release", () => {
  test("interrupts and resumes assessment with one untouched item, releases only attempted items, preserves practice totals, and repeats with two attempted items", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const nav = page.getByRole("navigation", { name: "Primary navigation" });

    // Record baseline practice totals in Revision (no mock items yet)
    await nav.getByRole("button", { name: "Revision" }).click();
    await expect(page.getByTestId("revision-workspace")).toBeVisible();
    await expect(page.getByTestId("revision-mock-reviews")).toHaveCount(0);
    const baselineRevisionSummary = await page
      .getByTestId("revision-workspace")
      .locator("p")
      .first()
      .innerText();
    expect(baselineRevisionSummary).toContain("Coverage 0/");
    expect(baselineRevisionSummary).toContain("Independent 0");
    expect(baselineRevisionSummary).toContain("Mastered 0");

    // Start a preparation cycle
    await nav.getByRole("button", { name: "Mocks" }).click();
    await page.getByTestId("mocks-open-planner").click();
    await page
      .getByTestId("planner-empty")
      .getByTestId("onboarding-card")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();

    // Run Mock 01 with Q1 attempted and Q2 untouched
    await nav.getByRole("button", { name: "Mocks" }).click();
    await page.getByTestId("mock-start-01").click();
    await expect(page.getByTestId("mock-runner")).toBeVisible();
    await page
      .getByTestId("mock-active-work-input")
      .fill("Binary search on parcel day count.");
    await expect(page.getByTestId("mock-question-status-1")).toHaveText("Attempted");
    await expect(page.getByTestId("mock-question-status-2")).toHaveText("Untouched");
    await page.getByTestId("mock-submit-button").click();
    await page.getByTestId("mock-submit-confirm").click();
    await expect(page.getByTestId("mock-submission-summary")).toBeVisible();

    // Start self-assessment; Q2 stays untouched & concealed
    await page.getByTestId("mock-assessment-start").click();
    await expect(page.getByTestId("mock-self-assessment-panel")).toBeVisible();
    await expect(page.getByTestId("mock-assess-q-1")).toHaveAttribute(
      "data-attempted",
      "true",
    );
    await expect(page.getByTestId("mock-assess-q-2")).toHaveAttribute(
      "data-attempted",
      "false",
    );
    await expect(page.getByTestId("mock-assess-q-2")).toContainText("Untouched");
    await expect(page.getByTestId("mock-assess-q-2")).not.toContainText("sensor readings");
    await expect(page.getByTestId("mock-assess-q-2").getByRole("button")).toHaveCount(0);

    // Select outcome & note for Q1, then interrupt and reload
    await page.getByTestId("mock-assess-q-1-outcome-could_not_solve").focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByTestId("mock-assess-q-1-outcome-could_not_solve"),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByTestId("mock-assess-q-1-note")
      .fill("Missed upper bound initialization.");
    await page.getByTestId("mock-assessment-pair-note").fill("Spent too long on Q1.");
    await page.getByTestId("mock-assessment-interrupt").click();
    await expect(page.getByTestId("mock-self-assessment-panel")).toHaveCount(0);

    await page.reload();
    await nav.getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mock-resume-assessment-01")).toBeVisible();
    await page.getByTestId("mock-resume-assessment-01").click();
    await expect(
      page.getByTestId("mock-assess-q-1-outcome-could_not_solve"),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mock-assess-q-1-note")).toHaveValue(
      "Missed upper bound initialization.",
    );
    await expect(page.getByTestId("mock-assessment-pair-note")).toHaveValue(
      "Spent too long on Q1.",
    );

    // Save assessment -> 1 history entry, Q1 released, Q2 concealed
    await page.getByTestId("mock-assessment-save").click();
    await expect(page.getByTestId("mock-assessment-saved")).toBeVisible();
    await expect(page.getByTestId("mock-saved-q-1")).toContainText("Released to Revision");
    await expect(page.getByTestId("mock-saved-q-2")).toContainText("Untouched · concealed");
    await expect(page.getByTestId("mock-history-list")).toBeVisible();
    await expect(page.getByTestId("mock-history-entry-01")).toContainText(
      "1 attempted, 1 untouched",
    );

    // Check Revision: switch to All/Upcoming (newly released mock item is scheduled in the future)
    await nav.getByRole("button", { name: "Revision" }).click();
    await expect(page.getByTestId("revision-mock-reviews")).toBeVisible();
    await page.getByTestId("revision-tab-all").click();
    await expect(page.getByTestId("mock-review-item-mock-01-a")).toBeVisible();
    await expect(page.getByTestId("mock-review-item-mock-01-b")).toHaveCount(0);
    await page.getByTestId("mock-review-toggle-mock-01-a").click();
    await page
      .getByTestId("mock-review-record-mock-01-a-independent_with_difficulty")
      .click();
    await expect(page.getByTestId("mock-review-item-mock-01-a")).toContainText(
      "1 ordinary review",
    );
    await expect(page.getByTestId("mock-review-item-mock-01-a")).toContainText(
      "Mock initial: Could not solve",
    );

    const revisionSummaryAfterMock1 = await page
      .getByTestId("revision-workspace")
      .locator("p")
      .first()
      .innerText();
    expect(revisionSummaryAfterMock1).toBe(baselineRevisionSummary);

    // Verify original mock assessment result in Mocks was NOT rewritten
    await nav.getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mock-saved-q-1")).toContainText("Could not solve");

    // Repeat with Mock 02 where BOTH questions are attempted
    await page.getByTestId("mock-start-02").click();
    await expect(page.getByTestId("mock-runner")).toBeVisible();
    await page.getByTestId("mock-active-work-input").fill("Sliding window on badge scans.");
    await page.getByTestId("mock-question-tab-2").click();
    await page.getByTestId("mock-active-work-input").fill("Topological sort with Kahn BFS.");
    await page.getByTestId("mock-submit-button").click();
    await page.getByTestId("mock-submit-confirm").click();

    await page.getByTestId("mock-assessment-start").click();
    await page.getByTestId("mock-assess-q-1-outcome-independent_with_difficulty").click();
    await page.getByTestId("mock-assess-q-2-outcome-confident_and_optimal").click();
    await page.getByTestId("mock-assessment-save").click();
    await expect(page.getByTestId("mock-history-entry-02")).toContainText(
      "2 attempted, 0 untouched",
    );

    // Revision now has 3 released mock items (1 from Mock 01, 2 from Mock 02); practice totals unchanged
    await nav.getByRole("button", { name: "Revision" }).click();
    await page.getByTestId("revision-tab-all").click();
    await expect(page.getByTestId("mock-review-item-mock-01-a")).toBeVisible();
    await expect(page.getByTestId("mock-review-item-mock-01-b")).toHaveCount(0);
    await expect(page.getByTestId("mock-review-item-mock-02-a")).toBeVisible();
    await expect(page.getByTestId("mock-review-item-mock-02-b")).toBeVisible();

    const finalRevisionSummary = await page
      .getByTestId("revision-workspace")
      .locator("p")
      .first()
      .innerText();
    expect(finalRevisionSummary).toBe(baselineRevisionSummary);
  });
});
