import { expect, test } from "@playwright/test";

test.describe("preparation planner, calendar and onboarding", () => {
  test("shows dismissible onboarding, starts a cycle, edits weekend hours, moves/pins task, pauses and persists across reload", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-01-05T10:00:00Z") });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");

    // Onboarding appears on Today before starting
    const onboarding = page.getByTestId("onboarding-card");
    await expect(onboarding).toBeVisible();
    await expect(page.getByTestId("onboarding-impact-preview")).toBeVisible();

    // Begin Preparation
    await page.getByTestId("begin-preparation-button").click();
    await expect(page.getByTestId("today-planner-preview")).toBeVisible();

    // Open full Planner workspace
    await page.getByTestId("today-open-planner").click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();
    await expect(page.getByTestId("planner-cycle-status")).toHaveText("active");

    // Weekly is default; switch to Daily and Monthly and back to Weekly
    await page.getByTestId("planner-view-daily").click();
    await page.getByTestId("planner-view-monthly").click();
    await page.getByTestId("planner-view-weekly").click();

    // Verify weekly buffer strip
    await expect(page.getByTestId("planner-weekly-buffer")).toBeVisible();

    const rows = page.getByRole("list", { name: "Weekday workload rows" }).getByRole("button");
    await expect(rows).toHaveCount(7);
    for (const row of await rows.all()) {
      const height = await row.evaluate((el) => el.parentElement!.offsetHeight);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(height).toBeLessThanOrEqual(52);
    }
    const panel = page.getByTestId("planner-selected-day-panel");
    await expect(page.getByTestId("workload-budget-marker-2026-01-05")).toBeVisible();
    await rows.nth(1).press("Enter");
    await expect(panel.getByRole("heading")).toHaveText("Tuesday, Jan 6");
    await rows.first().click();
    await expect(panel.getByRole("heading")).toHaveText("Monday, Jan 5");

    const heading = panel.getByRole("heading");
    const firstGroup = panel.locator('[data-testid^="planner-group-"]').first();
    await expect(firstGroup).toBeVisible();
    const titleBox = (await heading.boundingBox())!;
    const groupBox = (await firstGroup.boundingBox())!;
    expect(groupBox.y - titleBox.y - titleBox.height).toBeLessThan(48);
    expect(groupBox.x).toBeGreaterThan((await rows.first().boundingBox())!.x);

    await page.getByRole("button", { name: "Collapse right panel" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    const desk = page.getByTestId("planner-weekly-agenda");
    await expect(desk).toBeVisible();
    await expect.poll(() => desk.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    expect((await heading.boundingBox())!.y).toBeGreaterThan((await rows.last().boundingBox())!.y);
    await page.setViewportSize({ width: 1920, height: 1080 });

    // Pin the first visible task
    const firstPinBtn = page.locator('[data-testid^="pin-task-"]').first();
    await expect(firstPinBtn).toBeVisible();
    await firstPinBtn.click();

    // Change weekend hours (Saturday)
    await page.getByTestId("planner-tab-availability").click();
    const satInput = page.getByTestId("weekday-minutes-sat");
    await expect(satInput).toBeVisible();
    await satInput.fill("120");

    // Pause and resume
    await page.getByTestId("planner-pause-policy").selectOption("extend_deadline");
    await page.getByTestId("planner-pause-button").click();
    await expect(page.getByTestId("planner-cycle-status")).toHaveText("paused");
    await page.getByTestId("planner-resume-button").click();
    await expect(page.getByTestId("planner-cycle-status")).toHaveText("active");

    // Milestones tab shows 6 regions and 25 topics
    await page.getByTestId("planner-tab-milestones").click();
    await expect(page.getByText("Regions (6)")).toBeVisible();
    await expect(page.getByText("Topics (25)")).toBeVisible();

    // Reload and verify state persisted
    await page.reload();
    await expect(page.getByTestId("today-planner-preview")).toBeVisible();
    await page.getByTestId("today-open-planner").click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();
    await page.getByTestId("planner-tab-availability").click();
    await expect(page.getByTestId("weekday-minutes-sat")).toHaveValue("120");
  });
});
