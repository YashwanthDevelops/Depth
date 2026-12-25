import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`return visit credits only #101 and respects motion preference: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await page.getByRole("tab", { name: "Study path" }).click();
    await canvas.getByTestId("study-step-expand-toggle-9").click();
    await canvas.getByTestId("subtopic-node-study-step-9--topic-2-exact-matching").click();
    const step = canvas.getByTestId("study-step-node-9");
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-2-exact-matching");
    await step.evaluate((card) => {
      card.addEventListener("transitionstart", (event) => {
        if ((event as TransitionEvent).propertyName === "stroke-dashoffset") {
          card.dataset.ringMoved = "yes";
        }
      });
      card.addEventListener("animationstart", () => { card.dataset.completionPlayed = "yes"; });
    });
    await drawer.getByTestId("record-attempt-lc-1044-confident_and_optimal").click();
    await expect(step).toHaveAttribute("data-visual-status", "covered");
    await expect(step.getByTestId("progress-ring")).toHaveAttribute("aria-label", /1 of 1 covered, 1 independent/);
    await expect(canvas.getByTestId("study-step-node-2").getByTestId("progress-ring"))
      .toHaveAttribute("aria-label", /0 of 14 covered, 0 independent/);
    if (reducedMotion === "reduce") {
      await expect(step).not.toHaveAttribute("data-ring-moved", "yes");
      await expect(step).not.toHaveAttribute("data-completion-played", "yes");
      expect(await step.evaluate((card) => card.getAnimations({ subtree: true }).length)).toBe(0);
    } else {
      await expect(step).toHaveAttribute("data-ring-moved", "yes");
      await expect(step).toHaveAttribute("data-completion-played", "yes");
    }
  });
}

test("expanded branches share unique progress and advance the recommendation across reload", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.getByTestId("roadmap-canvas");
  const shell = page.getByTestId("depth-shell");
  const drawer = page.getByTestId("subtopic-question-drawer");
  const arrays = canvas.getByTestId("topic-node-topic-1");
  const running = canvas.getByTestId("subtopic-node-topic-1-running-state");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  await canvas.getByTestId("topic-expand-toggle-topic-1").click();
  await running.click();
  await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
  await drawer.getByTestId("record-attempt-lc-485-could_not_solve").click();
  await page.getByRole("button", { name: /Center current topic: Arrays/i }).click();
  await expect(arrays.getByRole("progressbar")).toHaveAccessibleName("Progress: 1 of 12 covered, 0 of 12 independent");
  await expect(arrays).toContainText("Recommended next · #2");
  await drawer.getByTestId("record-attempt-lc-485-confident_and_optimal").click();
  await expect(running.getByRole("progressbar")).toHaveAccessibleName("Progress: 1 of 7 covered, 1 of 7 independent");
  await expect(arrays).toContainText("Recommended next · #2");

  for (const slug of ["running-state", "index-placement", "in-place-ordering"]) {
    if (slug !== "running-state") {
      await canvas.getByTestId(`subtopic-node-topic-1-${slug}`).dispatchEvent("click");
    }
    await expect(drawer).toHaveAttribute("data-subtopic-id", `topic-1-${slug}`);
    const buttons = drawer.getByRole("button", { name: "Solved with help", exact: true });
    await expect(buttons.first()).toBeVisible();
    for (const button of await buttons.all()) await button.click();
  }
  await expect(arrays).toHaveAttribute("data-visual-status", "covered");
  await expect(arrays).toContainText("Cov 12/12");
  await expect(arrays).toContainText("Ind 1/12");
  await expect(canvas.getByTestId("topic-node-topic-2")).toContainText("Recommended next · #13");
  await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
  await page.getByRole("tab", { name: "Study path" }).click();
  const step = canvas.getByTestId("study-step-node-1");
  await expect(step).toHaveAttribute("data-visual-status", "covered");
  await expect(canvas.getByTestId("study-step-node-2")).toHaveAttribute("data-recommended", "true");
  await expect(canvas).toHaveAttribute("data-viewport-persisted", "true");
  await page.reload();
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  await expect(step).toHaveAttribute("data-visual-status", "covered");
  await expect(page.getByTestId("today-panel")).toContainText("Strings");
  await canvas.getByTestId("subtopic-node-study-step-1--topic-1-running-state").dispatchEvent("click");
  await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
  await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("1 / 7");
  await page.getByRole("button", { name: /Center current topic: Arrays/i }).click();
  await expect(step.getByRole("progressbar")).toHaveAccessibleName("Progress: 12 of 12 covered, 1 of 12 independent");
  await expect(canvas.getByTestId("study-step-node-2")).toContainText("Recommended next · #13");
});
