import { expect, test } from "@playwright/test";

test.describe("synthetic mock scheduling", () => {
  test("shows empty state, schedules 0/10/17 pairs, configures duration, handles last-block overflow and persists across reload", async ({
    page,
  }) => {
    await page.goto("/");

    // Open Mocks from left rail before starting a cycle -> empty state
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-empty")).toBeVisible();

    // Go to Planner and start a normal 90-day cycle
    await page.getByTestId("mocks-open-planner").click();
    const plannerOnboarding = page.getByTestId("planner-empty").getByTestId("onboarding-card");
    await expect(plannerOnboarding).toBeVisible();
    await plannerOnboarding.getByTestId("begin-preparation-button").click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();

    // Open Mocks view and verify 0 / 10 / 17 distribution and 60m budget breakdown
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-workspace")).toBeVisible();
    await expect(page.getByTestId("mocks-count-total")).toHaveText("27 / 27");
    await expect(page.getByTestId("mocks-count-phase-1")).toHaveText("0 / 0");
    await expect(page.getByTestId("mocks-count-phase-2")).toHaveText("10 / 10");
    await expect(page.getByTestId("mocks-count-phase-3")).toHaveText("17 / 17");
    await expect(page.getByTestId("mocks-count-overflow")).toHaveText("0 (0m)");
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("Review 60m");
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("New solving 90m");
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("Mock 60m");
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("Reflection 30m");

    // Capture Mock 01 initial date
    const mock01DateBefore = await page.getByTestId("mock-slot-date-01").innerText();
    expect(mock01DateBefore).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Mark Mock 01 completed to verify regeneration preserves completed slots
    await page.getByTestId("mock-complete-01").click();
    await expect(page.getByTestId("mock-slot-01")).toContainText("completed");

    // Configure mock duration to 90m -> New solving becomes 60m on a 240m day
    await page.getByTestId("mocks-duration-input").fill("90");
    await page.getByTestId("mocks-duration-apply").click();
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("New solving 60m");
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("Mock 90m");

    // Reset back to 60m for overflow check
    await page.getByTestId("mocks-duration-input").fill("60");
    await page.getByTestId("mocks-duration-apply").click();
    await expect(page.getByTestId("mocks-budget-breakdown")).toContainText("New solving 90m");

    // Remove availability in the last block by setting Sun/Sat/Fri/Thu/Wed to 0m in Planner
    // (Leaves only Mon/Tue = ~9 days in a 30-day block for 17 mocks -> guaranteed overflow!)
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Planner" }).click();
    await page.getByTestId("planner-tab-availability").click();
    for (const day of ["sun", "sat", "fri", "thu", "wed"]) {
      await page.getByTestId(`weekday-minutes-${day}`).fill("0");
    }

    // Reopen Mocks and verify overflow banner lists affected slots & minutes
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-overflow-banner")).toBeVisible();
    const overflowText = await page.getByTestId("mocks-count-overflow").innerText();
    expect(overflowText).not.toBe("0 (0m)");
    const phase3TextBeforeReload = await page.getByTestId("mocks-count-phase-3").innerText();
    const mock01DateAfterOverflow = await page.getByTestId("mock-slot-date-01").innerText();
    expect(mock01DateAfterOverflow).toBe(mock01DateBefore);

    // Reload and verify exact same reservations, counts, and overflow persist
    await page.reload();
    await expect(page.getByTestId("today-planner-preview")).toBeVisible();
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Mocks" }).click();
    await expect(page.getByTestId("mocks-workspace")).toBeVisible();
    await expect(page.getByTestId("mocks-overflow-banner")).toBeVisible();
    await expect(page.getByTestId("mocks-count-phase-3")).toHaveText(phase3TextBeforeReload);
    await expect(page.getByTestId("mocks-count-overflow")).toHaveText(overflowText);
    await expect(page.getByTestId("mock-slot-01")).toContainText("completed");
    await expect(page.getByTestId("mock-slot-date-01")).toHaveText(mock01DateBefore);
  });
});
