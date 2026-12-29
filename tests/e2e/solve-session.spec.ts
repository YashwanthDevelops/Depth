import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Practice workspace" });

test("60-minute session recovers across reload and retains outcomes, skips and daily time", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const start = new Date(2026, 10, 7, 10).getTime();
  const at = (minutes: number) => page.clock.setFixedTime(start + minutes * 60000);
  await at(0);
  await page.goto("/");
  await button(page, "Start session").click();
  await expect(page.getByLabel("Session length")).toHaveValue("60");
  await button(page, "Quick Start").click();
  await button(page, "Start timer").click();
  await expect(button(page, "Pause")).toBeVisible();
  await button(page, "Focus").click();
  await expect(dialog(page)).not.toContainText(" active / ");
  await expect(dialog(page)).not.toContainText("Session queue");
  await expect(button(page, "Skip")).toBeVisible();
  await expect(page.getByTestId("solve-outcomes-grid").getByRole("button")).toHaveCount(4);
  await dialog(page).locator("summary").filter({ hasText: "Mistakes and reflection" }).click();
  await button(page, "Edge cases").click();
  await expect(button(page, "Edge cases")).toHaveAttribute("aria-pressed", "true");
  await at(10);
  await page.getByLabel("Assistance").selectOption("2");
  await page.getByLabel("Quick note").fill("Check boundaries");
  await button(page, "Solved with help").click();
  await button(page, "Exit focus").click();
  await expect(dialog(page)).toContainText("1 recorded");
  await button(page, "Start timer").click();
  await expect(button(page, "Pause")).toBeVisible();
  await at(15);
  await button(page, "Skip").click();
  await button(page, "Start timer").click();
  await expect(button(page, "Pause")).toBeVisible();
  await at(20);
  await page.reload();
  await at(30);
  await button(page, "Resume session").click();
  await expect(dialog(page)).toContainText("15:00");
  await button(page, "Confident and optimal").click();
  await button(page, "End session").click();
  await expect(dialog(page)).toContainText("50% independent");
  await expect(dialog(page)).toContainText("30:00 active");
  await expect(dialog(page)).toContainText("Assistance 2");
  await expect(dialog(page)).toContainText("Check boundaries");
  await expect(dialog(page)).toContainText("Skipped at 05:00");
  await dialog(page).getByRole("button", { name: "Today", exact: true }).click();
  await expect(dialog(page)).toContainText("30:00 active");
  await expect(dialog(page)).toContainText("2 covered");
});

test("keyboard and companion control one session across tabs and closing the popup keeps it active", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([page.goto("/"), other.goto("/")]);
  await button(page, "Start session").click();
  await button(other, "Start session").click();
  await button(page, "Quick Start").click();
  await expect(dialog(other).getByText("Resume session")).toBeVisible();
  await expect(button(other, "Quick Start")).toHaveCount(0);
  await page.bringToFront();
  await dialog(page).focus();
  await page.keyboard.press("Space");
  await expect(button(page, "Pause")).toBeVisible();
  const popup = page.waitForEvent("popup");
  await button(page, "Separate window").click();
  const companion = await popup;
  await button(companion, "Pause").click();
  await expect(button(page, "Start timer").or(button(page, "Resume timer"))).toBeVisible();
  await companion.getByLabel("Quick note").fill("from window");
  await expect(page.getByLabel("Quick note")).toHaveValue("from window");
  await companion.close();
  await button(page, "Confident and optimal").click();
  await dialog(other).getByText("Resume session").click();
  await expect(dialog(other)).toContainText("LC 121");
  await button(other, "End session").click();
  await expect(dialog(page)).toContainText("1 recorded");
  await expect(dialog(page)).toContainText("from window");
});

test("custom direct practice retains settings and recovers from an aborted outcome transaction", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Start session").click();
  await dialog(page).getByRole("combobox", { name: "Source" }).selectOption("Custom");
  await expect(button(page, "Quick Start")).toBeDisabled();
  await dialog(page).getByRole("button", { name: "Max Consecutive Ones", exact: true }).click();
  await page.getByLabel("Session length").selectOption("0");
  await dialog(page)
    .getByRole("combobox", { name: "Timer", exact: true })
    .selectOption("Countdown");
  await button(page, "Quick Start").click();
  await expect(page.getByTestId("problem-time")).toHaveText("15:00");
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "attempts") {
        IDBObjectStore.prototype.add = add;
        this.transaction.abort();
      }
      return request;
    };
  });
  await button(page, "Give up without viewing solution").click();
  await expect(dialog(page).getByRole("alert")).toContainText("unsaved");
  await dialog(page).getByRole("button", { name: "Retry session" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
  await page.reload();
  await button(page, "Start session").click();
  await expect(page.getByLabel("Session length")).toHaveValue("0");
  await expect(dialog(page).getByRole("combobox", { name: "Timer", exact: true })).toHaveValue(
    "Countdown",
  );
  await button(page, "History").click();
  await expect(dialog(page)).toContainText("1 recorded");
  await expect(dialog(page)).toContainText("Gave up without viewing a solution");
});

test("a direct practice launch starts the timer and the floating companion can pause it", async ({
  page,
  context,
}) => {
  await context.route("https://leetcode.com/**", (route) => route.fulfill({ body: "Practice" }));
  await page.goto("/");
  await page.getByTestId("today-open-question").click();
  const launch = context.waitForEvent("page");
  await page.getByTestId("open-leetcode-lc-485").click();
  await (await launch).close();
  await button(page, "Resume session").click();
  await expect(button(page, "Pause")).toBeVisible();
  await expect(dialog(page)).toContainText("1 left");
  const reopened = context.waitForEvent("page");
  await dialog(page).getByRole("link", { name: "Open on LeetCode" }).click();
  await (await reopened).close();
  await expect(button(page, "Pause")).toBeVisible();
  await expect(dialog(page)).toContainText("1 left");
  await button(page, "Floating companion").click();
  const floating = await page.evaluate(() =>
    Boolean(
      (window as Window & { documentPictureInPicture?: { window: Window | null } })
        .documentPictureInPicture?.window,
    ),
  );
  if (floating) {
    await page.evaluate(() => {
      const win = (window as Window & { documentPictureInPicture?: { window: Window } })
        .documentPictureInPicture!.window;
      const pause = [...win.document.querySelectorAll("button")].find(
        (b) => b.textContent === "Pause",
      );
      if (!pause) throw new Error("No pause control in floating window");
      pause.click();
      win.close();
    });
  } else {
    await expect.poll(() => context.pages().length).toBe(2);
    const popup = context.pages().find((p) => p !== page)!;
    await button(popup, "Pause").click();
    await popup.close();
  }
  test
    .info()
    .annotations.push({
      type: "companion",
      description: floating ? "Document PiP" : "Window fallback",
    });
  await expect(button(page, "Resume timer").or(button(page, "Start timer"))).toBeVisible();
  await button(page, "End session").click();
  await expect(dialog(page)).toContainText("Session history");
});

test("launching another queued problem switches the active timer without counting the previous problem twice", async ({
  page,
  context,
}) => {
  await context.route("https://leetcode.com/**", (route) => route.fulfill({ body: "Practice" }));
  const now = new Date(2026, 10, 7, 10).getTime();
  await page.clock.setFixedTime(now);
  await page.goto("/");
  await button(page, "Start session").click();
  await button(page, "Quick Start").click();
  await button(page, "Start timer").click();
  await button(page, "Back to workspace").click();
  await page.clock.setFixedTime(now + 5 * 60000);
  await page.getByTestId("today-queue-item-lc-121").click();
  const launch = context.waitForEvent("page");
  await page.getByTestId("open-leetcode-lc-121").click();
  await (await launch).close();
  await expect(dialog(page)).toContainText("LC 121");
  await page.clock.setFixedTime(now + 7 * 60000);
  await expect(page.getByTestId("problem-time")).toHaveText("02:00");
  await expect(dialog(page)).toContainText("07:00 active");
});

test("background drawer shortcuts stay inactive during a session and companion survives dialog navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("today-open-question").click();
  await expect(page.getByTestId("open-leetcode-lc-485")).toBeVisible();
  await button(page, "Practice in session").click();
  await expect(dialog(page)).toContainText("LC 485");
  await dialog(page).focus();
  await page.keyboard.press("1");
  await expect(dialog(page)).toContainText("LC 485");
  await expect(button(page, "Start timer")).toBeVisible();
  const popup = page.waitForEvent("popup");
  await button(page, "Separate window").click();
  const companion = await popup;
  await button(page, "Back to workspace").click();
  expect(companion.isClosed()).toBe(false);
  await button(companion, "Start timer").click();
  await expect(button(companion, "Pause")).toBeVisible();
  await button(companion, "End session").click();
});

test("session summary celebrates a real coverage milestone once, never replays on reload, and links to Journal and Today", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await button(page, "Start session").click();
  await dialog(page).getByRole("combobox", { name: "Source" }).selectOption("Custom");
  await dialog(page).getByRole("button", { name: "Rotate Array", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Next Permutation", exact: true }).click();
  await button(page, "Quick Start").click();
  await button(page, "Solved with help").click();
  await button(page, "Confident and optimal").click();

  const summary = dialog(page).getByTestId("latest-session-summary");
  const milestone = summary.getByTestId("coverage-milestone-banner");
  await expect(milestone).toBeVisible();
  await expect(milestone).toContainText("In-place ordering");
  await expect(milestone).toContainText("2/2 covered");
  await expect(milestone).toContainText("0/2 mastered");
  await expect(milestone).toHaveAttribute("data-milestone-duration-ms", "460");
  await expect(milestone).toHaveAttribute("data-milestone-animated", "true");

  await summary.getByRole("button", { name: "Timeline", exact: true }).click();
  await expect(summary.getByRole("button", { name: "Timeline", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await summary.getByRole("button", { name: "Ledger", exact: true }).click();

  await page.screenshot({ path: "design/evidence/71/summary-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "design/evidence/71/summary-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Reloading must not replay the milestone animation while preserving equivalent static feedback.
  await page.reload();
  await button(page, "Start session").click();
  await button(page, "History").click();
  const reloadedMilestone = dialog(page)
    .getByTestId("latest-session-summary")
    .getByTestId("coverage-milestone-banner");
  await expect(reloadedMilestone).toBeVisible();
  await expect(reloadedMilestone).toContainText("2/2 covered");
  await expect(reloadedMilestone).toHaveAttribute("data-milestone-animated", "false");

  // Route back to Today works directly from the summary.
  await dialog(page).getByTestId("latest-session-summary").getByRole("button", { name: "Back to Today" }).click();
  await expect(dialog(page)).toBeHidden();

  // Journal access works directly from the summary.
  await button(page, "Start session").click();
  await button(page, "History").click();
  await dialog(page).getByTestId("latest-session-summary").getByRole("button", { name: "Journal" }).click();
  await expect(dialog(page)).toBeHidden();
});
