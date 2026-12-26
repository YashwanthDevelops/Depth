import { expect, test, type Page } from "@playwright/test";

async function waitForReady(page: Page) {
  await expect(
    page.locator('[data-testid="depth-shell"][data-attempts-hydrated="true"]'),
  ).toBeVisible();
}

test("open Analytics from desktop shell, inspect empty states, filter topic, correct outcome and undo removal", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(Date.parse("2026-04-10T10:00:00+05:30"));
  await page.goto("/");
  await waitForReady(page);

  // Open Analytics from the left rail
  await page.getByRole("button", { name: "Analytics", exact: true }).click();
  await expect(page.getByTestId("analytics-workspace")).toBeVisible();

  const readiness = page.getByRole("region", { name: "Readiness baseline" });
  await expect(readiness).toContainText("Waiting for evidence");
  await expect(readiness).toContainText("Independent mock questions");
  const first = readiness.getByRole("row", { name: /Independent first attempts/ });
  await expect(first).toContainText("0/0");

  // Verify empty states before any attempts exist
  await expect(page.getByTestId("analytics-kpi-coverage")).toContainText("0/");
  await expect(page.getByTestId("analytics-kpi-retention")).toContainText(
    "No eligible scheduled reviews yet",
  );
  await expect(page.getByTestId("analytics-help-usage")).toContainText(
    "No effective attempts recorded",
  );
  await expect(page.getByTestId("analytics-mistake-tags")).toContainText(
    "No mistake tags recorded",
  );
  await expect(page.getByTestId("analytics-mock-summary")).toContainText(
    "No saved mock assessments yet.",
  );

  // Record a real attempt on LC 485 (Max Consecutive Ones) in Arrays via Today drawer
  await page.getByTestId("today-open-question").click();
  const outcomeGroup = page.getByRole("group", {
    name: "Record attempt for Max Consecutive Ones",
  });
  await outcomeGroup.getByRole("button", { name: "Solved with help" }).click();

  // Verify Analytics updated live: 1 covered, 0 ever independent, missing time = 1
  await expect(page.getByTestId("analytics-kpi-coverage")).toContainText("1/");
  await expect(page.getByTestId("analytics-kpi-independent")).toContainText("0/");
  await expect(page.getByTestId("analytics-solve-time-easy")).toContainText(
    "Missing time: 1",
  );

  await expect(first).toContainText("0/1");
  await expect(readiness).toContainText("1 missing time");

  // Filter to topic-1 via topic scope selector
  await page.getByTestId("analytics-topic-select").selectOption("topic-1");
  await expect(page.getByTestId("analytics-drilldown")).toContainText(
    "Max Consecutive Ones",
  );

  // Drill down: change outcome from Solved with help -> Confident and optimal
  const card = page.getByTestId("analytics-question-lc-485");
  await expect(card).toBeVisible();
  const outcomeSelect = card.locator("select").first();
  await outcomeSelect.focus();
  await outcomeSelect.press("End");
  await expect(first).toContainText("1/1");

  // Counts immediately reconcile: Ever independent becomes 1/
  await expect(page.getByTestId("analytics-kpi-independent")).toContainText("1/");
  await expect(card).toContainText("Ever independent");

  // Soft-delete the attempt and verify undo restores it
  await card.getByRole("button", { name: /Remove attempt on/i }).click();
  await expect(page.getByTestId("analytics-kpi-coverage")).toContainText("0/");
  await expect(page.getByTestId("analytics-kpi-independent")).toContainText("0/");
  await expect(card).toContainText("Removed attempts");
  await expect(first).toContainText("0/0");

  await card.getByRole("button", { name: "Undo remove" }).click();
  await expect(page.getByTestId("analytics-kpi-coverage")).toContainText("1/");
  await expect(page.getByTestId("analytics-kpi-independent")).toContainText("1/");

  // Verify reconciliation with Revision
  await page.getByRole("button", { name: "Open Revision" }).click();
  await expect(page.getByTestId("revision-workspace")).toBeVisible();
  await page.getByTestId("revision-tab-upcoming").click();
  await expect(page.getByTestId("revision-row-lc-485")).toBeVisible();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute(
    "data-mastery",
    "practicing",
  );
});
