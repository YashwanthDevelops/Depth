import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (root: Page | Locator, name: string) =>
  root.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Practice workspace" });

async function waitForReady(page: Page) {
  await expect(
    page.locator('[data-testid="depth-shell"][data-attempts-hydrated="true"]'),
  ).toBeVisible();
}

function istMs(date: string, time = "10:00:00"): number {
  return Date.parse(`${date}T${time}+05:30`);
}

test("controlled clock: same-day failure then success, 04:00 boundary, blind reveal in companion, mastery -> weakening -> recovery, and attempt edit after reload", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });

  // Day 1: 2026-04-01 03:30 IST is STILL study day 2026-03-31 (before 04:00 boundary)
  await page.clock.setFixedTime(istMs("2026-04-01", "03:30:00"));
  await page.goto("/");
  await waitForReady(page);

  // Press R to open Revision workspace via keyboard
  await page.keyboard.press("r");
  await expect(page.getByTestId("revision-workspace")).toBeVisible();
  await expect(page.getByTestId("revision-study-day")).toContainText("2026-03-31");

  // Advance past 04:00 IST boundary -> study day rolls over to 2026-04-01
  await page.clock.setFixedTime(istMs("2026-04-01", "10:00:00"));
  await page.reload();
  await waitForReady(page);
  await page.keyboard.press("r");
  await expect(page.getByTestId("revision-study-day")).toContainText("2026-04-01");

  // Record same-day failure then confident success on LC 485 via Today drawer -> weakest (failure = 1d) governs!
  await page.getByTestId("today-open-question").click();
  const outcomeGroup = page.getByRole("group", {
    name: "Record attempt for Max Consecutive Ones",
  });
  await outcomeGroup.getByRole("button", { name: "Could not solve" }).click();
  await outcomeGroup.getByRole("button", { name: "Confident and optimal" }).click();

  // Check Revision -> Upcoming: LC 485 should be due 2026-04-02 (1 day, Learning)
  await page.getByTestId("revision-tab-upcoming").click();
  const row485 = page.getByTestId("revision-row-lc-485");
  await expect(row485).toBeVisible();
  await expect(row485).toHaveAttribute("data-due-date", "2026-04-02");
  await expect(row485).toHaveAttribute("data-mastery", "learning");

  // Advance to 2026-04-03 (1 day overdue) -> LC 485 appears in Overdue & Due and roadmap shows due badge
  await page.clock.setFixedTime(istMs("2026-04-03", "10:00:00"));
  await page.reload();
  await waitForReady(page);
  await expect(page.getByTestId("topic-due-badge-topic-1")).toContainText("1 due");

  await page.keyboard.press("r");
  await page.getByTestId("revision-tab-overdue").click();
  await expect(page.getByTestId("revision-row-lc-485")).toBeVisible();
  await expect(page.getByTestId("revision-row-lc-485")).toContainText("1d overdue");

  // Start Blind Revision session and verify concealment in both main view and companion window
  await page.getByTestId("revision-start-blind").click();
  await expect(page.getByTestId("blind-mode-badge")).toBeVisible();
  await expect(page.getByTestId("solve-pattern-hidden")).toBeVisible();
  await expect(page.getByTestId("solve-question-meta")).not.toContainText("Easy");
  await expect(dialog(page)).not.toContainText("Target 15:00");

  // Open separate companion window -> blind concealment holds in companion too
  const popupPromise = page.waitForEvent("popup");
  await button(page, "Separate window").click();
  const companion = await popupPromise;
  await expect(companion.getByTestId("blind-mode-badge")).toBeVisible();
  await expect(companion.getByTestId("solve-pattern-hidden")).toBeVisible();
  await expect(companion.locator("body")).not.toContainText("Target 15:00");

  // Explicitly reveal pattern in companion -> suggests assistance level 2, synced to main view
  await companion.getByTestId("reveal-pattern").click();
  await expect(companion.getByTestId("suggested-assistance-notice")).toContainText("2");
  await expect(page.getByTestId("solve-pattern-info")).toContainText("Arrays");
  await companion.close();

  // Correct assistance back to None (0) and record Independent with difficulty -> baseline/practicing, due +7d (2026-04-10)
  await dialog(page).getByLabel("Assistance").selectOption("0");
  await button(dialog(page), "Independent with difficulty").click();
  await button(dialog(page), "Back to workspace").click();

  // Verify recalculated schedule & mastery progression via Revision workspace
  await page.getByTestId("revision-tab-upcoming").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-due-date", "2026-04-10");
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-mastery", "practicing");

  // Early practice on 2026-04-06 leaves 2026-04-10 due date intact
  await page.clock.setFixedTime(istMs("2026-04-06", "10:00:00"));
  await page.reload();
  await waitForReady(page);
  await page.keyboard.press("r");
  await page.getByTestId("revision-tab-upcoming").click();
  await page.getByTestId("revision-row-lc-485").getByRole("button", { name: "Revise" }).click();
  await button(dialog(page), "Confident and optimal").click();
  await button(dialog(page), "Back to workspace").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-due-date", "2026-04-10");

  // Complete 3 more scheduled reviews after the 2026-04-03 baseline: 2026-04-10 (14d), 2026-04-24 (30d), 2026-05-24 (60d -> Mastered!)
  for (const reviewDate of ["2026-04-10", "2026-04-24", "2026-05-24"]) {
    await page.clock.setFixedTime(istMs(reviewDate, "10:00:00"));
    await page.reload();
    await waitForReady(page);
    await page.keyboard.press("r");
    await page.getByTestId("revision-tab-due").click();
    await page.getByTestId("revision-start-blind").click();
    await button(dialog(page), "Confident and optimal").click();
    await button(dialog(page), "Back to workspace").click();
  }

  await page.getByTestId("revision-tab-mastered").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-mastery", "mastered");

  // Fail on next due date (2026-07-23) -> Weakened (preserving past mastery), then recover with 2 independent reviews
  await page.clock.setFixedTime(istMs("2026-07-23", "10:00:00"));
  await page.reload();
  await waitForReady(page);
  await page.keyboard.press("r");
  await page.getByTestId("revision-tab-due").click();
  await page.getByTestId("revision-start-blind").click();
  await button(dialog(page), "Could not solve").click();
  await button(dialog(page), "Back to workspace").click();

  await page.getByTestId("revision-tab-weakened").click();
  await expect(page.getByTestId("revision-row-lc-485")).toContainText("Past mastery");

  // Recover with 2 independent reviews: 2026-07-24 (+7d -> 07-31) and 2026-07-31 -> Mastered again!
  for (const recDate of ["2026-07-24", "2026-07-31"]) {
    await page.clock.setFixedTime(istMs(recDate, "10:00:00"));
    await page.reload();
    await waitForReady(page);
    await page.keyboard.press("r");
    await page.getByTestId("revision-tab-due").click();
    await page.getByTestId("revision-start-blind").click();
    await button(dialog(page), "Independent with difficulty").click();
    await button(dialog(page), "Back to workspace").click();
  }

  await page.getByTestId("revision-tab-mastered").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-mastery", "mastered");

  // Edit the latest attempt to "Could not solve" -> recalculates back to Weakened and persists across reload!
  await page.getByTestId("revision-row-lc-485").getByRole("button", { name: /Inspect/ }).click();
  const detail = page.getByTestId("revision-detail-lc-485");
  await detail.getByRole("button", { name: "Edit" }).first().click();
  await detail.getByLabel("Edit outcome").selectOption("could_not_solve");
  await detail.getByRole("button", { name: "Save correction" }).click();

  await page.getByTestId("revision-tab-weakened").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-mastery", "weakened");

  // Reload and verify recalculated queue persists
  await page.reload();
  await waitForReady(page);
  await page.keyboard.press("r");
  await page.getByTestId("revision-tab-weakened").click();
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-mastery", "weakened");
  await expect(page.getByTestId("revision-row-lc-485")).toHaveAttribute("data-due-date", "2026-08-01");
});
