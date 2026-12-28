import { expect, test } from "@playwright/test";

test.describe("forecast and recovery options", () => {
  test("shows forecast summary on Today and planner, explains pace fallback, cancels preview safely, applies recovery and persists across reload", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-01-05T10:00:00.000Z") });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    // Start a fresh 90-day preparation cycle
    await page.getByTestId("begin-preparation-button").click();
    await expect(page.getByTestId("today-planner-preview")).toBeVisible();
    await expect(page.getByTestId("today-forecast-summary")).toBeVisible();

    // Open Planner and inspect forecast panel
    await page.getByTestId("today-open-planner").click();
    await expect(page.getByTestId("planner-forecast-panel")).toBeVisible();
    await expect(page.getByTestId("forecast-projected-finish")).toBeVisible();
    await expect(page.getByTestId("forecast-target-gap")).toBeVisible();
    await expect(page.getByTestId("forecast-overflow")).toBeVisible();

    // Expand baseline pace explanation
    await page.getByTestId("forecast-pace-toggle").click();
    await expect(page.getByTestId("forecast-pace-details")).toBeVisible();
    await expect(page.getByTestId("forecast-pace-easy")).toContainText("15m solve + 5m refl");
    await expect(page.getByTestId("forecast-pace-medium")).toContainText("30m solve + 10m refl");
    await expect(page.getByTestId("forecast-pace-hard")).toContainText("45m solve + 15m refl");

    // Capture initial projected finish and task count/ids
    const beforeProjected = await page.getByTestId("forecast-projected-finish").textContent();

    // Open recovery preview, then cancel with Escape — plan stays intact
    await page.getByTestId("forecast-preview-recovery-button").click();
    await expect(page.getByTestId("forecast-recovery-preview")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("forecast-recovery-preview")).toBeHidden();
    expect(await page.getByTestId("forecast-projected-finish").textContent()).toBe(beforeProjected);

    // Open recovery preview again, cancel with Cancel button — plan stays intact
    await page.getByTestId("forecast-preview-recovery-button").click();
    await expect(page.getByTestId("forecast-recovery-preview")).toBeVisible();
    await page.getByTestId("recovery-cancel-button").click();
    await expect(page.getByTestId("forecast-recovery-preview")).toBeHidden();
    expect(await page.getByTestId("forecast-projected-finish").textContent()).toBe(beforeProjected);

    // Verify infeasible explanation when all weekday minutes are set to 0
    await page.getByTestId("planner-tab-availability").click();
    const weekdayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
    for (const day of weekdayKeys) {
      await page.getByTestId(`weekday-minutes-${day}`).fill("0");
    }
    await page.getByTestId("planner-tab-calendar").click();
    await expect(page.getByTestId("forecast-status-badge")).toHaveText("No feasible finish");
    await expect(page.getByTestId("forecast-infeasible-reason")).toBeVisible();

    // Restore realistic weekday hours (60m/day to create a late forecast with recovery options)
    await page.getByTestId("planner-tab-availability").click();
    for (const day of weekdayKeys) {
      await page.getByTestId(`weekday-minutes-${day}`).fill("60");
    }
    await page.getByTestId("planner-tab-calendar").click();
    await expect(page.getByTestId("forecast-status-badge")).toHaveText("Behind target");

    // Advance 2 days so scheduled work from Jan 5 and Jan 6 is missed
    await page.clock.setFixedTime(new Date("2026-01-07T10:00:00.000Z"));
    await page.reload();
    await page.getByTestId("today-open-planner").click();
    await expect(page.getByTestId("planner-forecast-panel")).toBeVisible();
    await expect(page.getByTestId("forecast-missed-badge")).toBeVisible();

    // Capture the first task of the missed week, as recovery can change its date.
    await page.getByTestId("planner-day-2026-01-05").getByRole("button").click();
    const firstTaskLocator = page.locator('[data-testid^="planner-task-"]').first();
    await expect(firstTaskLocator).toBeVisible();
    const firstTaskTestId = await firstTaskLocator.getAttribute("data-testid");
    expect(firstTaskTestId).toBeTruthy();

    // Apply "Extend target" recovery option after confirmation
    await page.getByTestId("forecast-preview-recovery-button").click();
    await expect(page.getByTestId("forecast-recovery-preview")).toBeVisible();
    const extendOption = page.getByTestId("recovery-option-extend_deadline");
    await expect(extendOption).toBeEnabled();
    await extendOption.click();
    await page.getByTestId("recovery-confirm-button").click();
    await expect(page.getByTestId("forecast-recovery-preview")).toBeHidden();
    await expect(page.getByTestId("forecast-status-badge")).toHaveText("On track");
    await expect(page.getByTestId("forecast-missed-badge")).toBeHidden();

    // Reload and verify revised forecast, task identities, and budget persisted
    await page.reload();
    await page.getByTestId("today-open-planner").click();
    await expect(page.getByTestId("planner-forecast-panel")).toBeVisible();
    await expect(page.getByTestId("forecast-status-badge")).toHaveText("On track");
    await page.getByTestId("planner-view-monthly").click();
    await expect(page.getByTestId(firstTaskTestId!)).toBeVisible();
    await page.getByTestId("planner-tab-availability").click();
    await expect(page.getByTestId("weekday-minutes-mon")).toHaveValue("60");
  });
});
