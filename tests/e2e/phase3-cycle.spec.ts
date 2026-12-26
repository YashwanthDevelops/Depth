import { expect, test } from "@playwright/test";

test("a phase-two deadline survives reload and released work reopens offline on day 90", async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const at = (day: number, minute = 0) => page.clock.setFixedTime(Date.UTC(2026, 3, day, 7, minute));
  const byId = (id: string) => page.getByTestId(id);
  const navigate = (name: string) => page.getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name }).press("Enter");

  await at(1);
  await page.goto("/");
  await byId("begin-preparation-button").press("Enter");
  await expect(byId("today-planner-preview")).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await at(31);
  await page.reload();
  await navigate("Mocks");
  await byId("mock-start-01").press("Enter");
  await byId("mock-active-work-input").fill("Fictional partial solution");
  await expect(byId("mock-question-status-1")).toHaveText("Attempted");
  await at(31, 61);
  await page.reload();
  await navigate("Mocks");
  await expect(byId("mock-submission-summary")).toContainText("Ended at deadline");
  await byId("mock-assessment-start").press("Enter");
  await byId("mock-assess-q-1-outcome-could_not_solve").press("Enter");
  await byId("mock-assessment-save").press("Enter");
  await expect(byId("mock-assessment-saved")).toBeVisible();
  await at(61);
  await page.reload();
  await navigate("Revision");
  await byId("revision-tab-all").click();
  await expect(byId("mock-review-item-mock-01-a")).toBeVisible();
  await at(90);
  await context.setOffline(true);
  await page.reload();
  await expect(byId("offline-indicator")).toBeVisible();
  await navigate("Revision");
  await byId("revision-tab-all").click();
  await expect(byId("mock-review-item-mock-01-a")).toBeVisible();
  await expect(byId("mock-review-item-mock-01-b")).toHaveCount(0);
  await navigate("Analytics");
  await expect(page.getByLabel("Report period").locator("option")).toHaveCount(12);
});
