import { expect, test } from "@playwright/test";

test("study reminders fall back after permission revocation and fire once", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      value: class {
        static permission = "default";
        static async requestPermission() {
          return (this.permission = "granted");
        }
      },
    });
  });
  await page.clock.setFixedTime(new Date("2026-01-05T03:29Z"));
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Planner" })
    .click();
  await page
    .getByTestId("planner-empty")
    .getByTestId("begin-preparation-button")
    .click();
  await expect(page.getByTestId("planner-workspace")).toBeVisible();
  await page.getByRole("button", { name: "Reminders", exact: true }).click();
  await page.getByLabel("Enable reminders").check();
  await expect(page.getByText(/Next delivery/)).toContainText("Asia/Kolkata");
  expect(await page.evaluate(() => Notification.permission)).toBe("default");
  await page
    .getByRole("button", { name: "Enable browser notifications" })
    .click();
  await page.evaluate(
    () => Object.assign(Notification, { permission: "denied" }) && true,
  );
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  await page.clock.setFixedTime(new Date("2026-01-05T03:30Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/in-app only/i)).toBeVisible();
  await page.getByRole("button", { name: "Open Study" }).click();
  await expect(page.getByTestId("today-open-question")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("today-open-question")).toBeVisible();
  await expect(page.getByText("Open Study")).toHaveCount(0);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date("2026-01-05T03:30Z"));
  await other.goto("/");
  await expect(other.getByTestId("today-open-question")).toBeVisible();
  await expect(other.getByText("Open Study")).toHaveCount(0);
});

test("a moved mock opens the schedule and a due review opens Revision", async ({
  page,
}) => {
  const at = async (day: string) => {
    await page.clock.setFixedTime(new Date(day + "T03:30Z"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  };
  await page.clock.setFixedTime(new Date("2026-01-05T03:20Z"));
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: "Planner" }).click();
  await page
    .getByTestId("planner-empty")
    .getByTestId("begin-preparation-button")
    .click();
  await expect(page.getByTestId("planner-workspace")).toBeVisible();
  await page.getByRole("button", { name: "Reminders", exact: true }).click();
  await page.getByLabel("Enable reminders").check();
  await page.getByLabel("Study", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Test reminder" }).click();
  await expect(
    page.getByText("Test reminder received in Depth."),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Reminder settings" })
    .getByText("Close")
    .click();
  await nav.getByRole("button", { name: "Mocks" }).click();
  const slot = page.getByTestId("mock-slot-01");
  for (const day of ["2026-01-05", "2026-01-07"]) {
    await slot.locator('input[type="date"]').fill(day);
    await page.getByTestId("mock-move-01").click();
    await expect(page.getByTestId("mock-slot-date-01")).toHaveText(day);
  }
  await at("2026-01-05");
  await page.getByTestId("today-open-question").click();
  await page
    .getByRole("button", { name: "Could not solve", exact: true })
    .first()
    .click();
  await expect(page.getByText("Open Mock", { exact: true })).toHaveCount(0);
  await at("2026-01-06");
  await page.getByRole("button", { name: "Open Due review" }).click();
  await expect(page.getByTestId("revision-workspace")).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-01-07T03:20Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByTestId("revision-start-guided").click();
  const practice = page.getByRole("dialog", { name: "Practice workspace" });
  await practice
    .getByRole("button", { name: "Independent with difficulty" })
    .click();
  await practice.getByRole("button", { name: "Back to workspace" }).click();
  await expect(page.getByTestId("revision-start-guided")).toBeDisabled();
  await at("2026-01-07");
  await expect(
    page.getByRole("button", { name: "Open Mock", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open Due review" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Open Mock", exact: true }).click();
  await expect(page.getByTestId("mocks-workspace")).toBeVisible();
});
