import { expect, test, type Page } from "@playwright/test";

function attachRuntimeErrorListeners(page: Page): string[] {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(msg.text());
    }
  });
  return runtimeErrors;
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`return visit credits only #101 across both views and respects motion preference: ${reducedMotion}`, async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    await page.getByRole("tab", { name: "Study path" }).click();
    await canvas.getByTestId("study-step-expand-toggle-9").click();
    await canvas.getByTestId("subtopic-node-study-step-9--topic-2-exact-matching").click();
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(canvas).toHaveAttribute("data-zoom-scale", "detail");

    const step = canvas.getByTestId("study-step-node-9");
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-2-exact-matching");

    await step.evaluate((card) => {
      card.addEventListener("transitionstart", (event) => {
        const prop = (event as TransitionEvent).propertyName;
        if (prop === "stroke-dashoffset" || prop === "width") {
          card.dataset.progressMoved = "yes";
        }
      });
      card.addEventListener("animationstart", () => {
        card.dataset.completionPlayed = "yes";
      });
    });

    await drawer.getByTestId("question-trigger-lc-1044").click();
    await drawer.getByTestId("record-attempt-lc-1044-confident_and_optimal").click();
    await expect(step).toHaveAttribute("data-visual-status", "covered");
    await expect(step.getByRole("progressbar")).toHaveAccessibleName(
      "Progress: 1 of 1 covered, 1 of 1 independent",
    );
    await expect(canvas.getByTestId("study-step-node-2").getByRole("progressbar")).toHaveAccessibleName(
      "Progress: 0 of 14 covered, 0 of 14 independent",
    );

    if (reducedMotion === "reduce") {
      await expect(step).not.toHaveAttribute("data-progress-moved", "yes");
      await expect(step).not.toHaveAttribute("data-completion-played", "yes");
      expect(await step.evaluate((card) => card.getAnimations({ subtree: true }).length)).toBe(0);
    } else {
      await expect(step).toHaveAttribute("data-progress-moved", "yes");
      await expect(step).toHaveAttribute("data-completion-played", "yes");
    }

    // Switching to Dependency view reflects #101 once on Strings (1 of 15) without double counting
    await page.getByRole("tab", { name: "Dependency" }).click();
    const stringsTopic = canvas.getByTestId("topic-node-topic-2");
    await expect(stringsTopic).toHaveAttribute("data-visual-status", "active");
    const ring = stringsTopic.getByTestId("progress-ring");
    await expect(ring.getByTestId("progress-ring-coverage-arc")).toBeVisible();
    await expect(ring.getByTestId("progress-ring-mastery-arc")).toBeVisible();
    await canvas.getByTestId("roadmap-center-current").click();
    await expect(stringsTopic.getByRole("progressbar")).toHaveAccessibleName(
      "Progress: 1 of 15 covered, 1 of 15 independent",
    );

    // Switching back to Study path does not replay completion pulse on already-covered Step 9
    await page.getByRole("tab", { name: "Study path" }).click();
    await expect(step).toHaveAttribute("data-visual-status", "covered");
    await expect(step).not.toHaveAttribute("data-completion-pulse", "true");

    expect(runtimeErrors).toEqual([]);
  });
}

test("expanded branches share unique progress and advance the recommendation across both views and reload", async ({
  page,
}) => {
  const runtimeErrors = attachRuntimeErrorListeners(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const canvas = page.getByTestId("roadmap-canvas");
  const shell = page.getByTestId("depth-shell");
  const drawer = page.getByTestId("subtopic-question-drawer");
  const arrays = canvas.getByTestId("topic-node-topic-1");
  const strings = canvas.getByTestId("topic-node-topic-2");
  const running = canvas.getByTestId("subtopic-node-topic-1-running-state");

  await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

  // Expand Arrays and open its first subtopic drawer via real click
  await canvas.getByTestId("topic-expand-toggle-topic-1").click();
  await running.click();
  await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");

  // Record a failed attempt, then an independent retry on #1: no double counting, advances to #2
  await drawer.getByTestId("question-trigger-lc-485").click();
  await drawer.getByTestId("record-attempt-lc-485-could_not_solve").click();
  await page.getByTestId("roadmap-center-current").click();
  await expect(arrays.getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 1 of 12 covered, 0 of 12 independent",
  );
  await expect(arrays.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");

  await drawer.getByTestId("record-attempt-lc-485-confident_and_optimal").click();
  await expect(running.getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 1 of 7 covered, 1 of 7 independent",
  );
  await expect(arrays.getByTestId("topic-next-badge-topic-1")).toHaveText("Next");

  // Record attempts across all three Arrays subtopics (re-clicking #1 does not double count)
  for (const slug of ["running-state", "index-placement", "in-place-ordering"]) {
    if (slug !== "running-state") {
      await canvas.getByTestId(`subtopic-node-topic-1-${slug}`).click();
    }
    await expect(drawer).toHaveAttribute("data-subtopic-id", `topic-1-${slug}`);
    const rowTriggers = drawer.locator('[data-testid^="question-trigger-"]');
    const rowCount = await rowTriggers.count();
    for (let i = 0; i < rowCount; i += 1) {
      const trigger = rowTriggers.nth(i);
      if ((await trigger.getAttribute("aria-expanded")) !== "true") {
        await trigger.click();
      }
      await drawer.getByRole("button", { name: "Solved with help", exact: true }).click();
    }
  }

  await page.getByTestId("roadmap-center-current").click();
  await expect(arrays).toHaveAttribute("data-visual-status", "covered");
  await expect(arrays).toContainText("12/12");
  await expect(arrays).toContainText("100%");
  await expect(strings.getByTestId("topic-next-badge-topic-2")).toHaveText("Next");

  // Detail cards remain free of vertical overflow after progress & recommendation badges render
  for (const card of [arrays, strings, running]) {
    const fitsVertically = await card.evaluate((el) => el.scrollHeight <= el.clientHeight + 1);
    expect(fitsVertically).toBe(true);
  }

  await expect(shell).toHaveAttribute("data-attempts-persisted", "true");

  // Switch to Study path and verify shared counts and recommendation
  await page.getByRole("tab", { name: "Study path" }).click();
  await expect(canvas).toHaveAttribute("data-zoom-scale", "overview");
  await canvas.getByTestId("roadmap-center-current").click();
  const step1 = canvas.getByTestId("study-step-node-1");
  const step2 = canvas.getByTestId("study-step-node-2");
  await expect(step1).toHaveAttribute("data-visual-status", "covered");
  await expect(step2).toHaveAttribute("data-recommended", "true");
  await expect(canvas).toHaveAttribute("data-viewport-persisted", "true");

  // Reload and verify persistence across BOTH Study path and Dependency views
  await page.reload();
  await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  await expect(step1).toHaveAttribute("data-visual-status", "covered");
  await expect(step1).not.toHaveAttribute("data-completion-pulse", "true");
  await expect(page.getByTestId("today-panel")).toContainText("Strings");
  await expect(page.getByTestId("today-panel")).toContainText("#13");

  await canvas.getByTestId("subtopic-node-study-step-1--topic-1-running-state").click();
  await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-1-running-state");
  await expect(drawer.getByTestId("drawer-independent-summary")).toContainText("1 / 7");
  await page.getByTestId("roadmap-center-current").click();
  await expect(step1.getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 12 of 12 covered, 1 of 12 independent",
  );
  await expect(step2.getByTestId("study-step-next-badge-2")).toHaveText("Next");

  // Switch back to Dependency view after reload to confirm full cross-view consistency
  await page.getByRole("tab", { name: "Dependency" }).click();
  await expect(arrays).toHaveAttribute("data-visual-status", "covered");
  await expect(arrays.getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 12 of 12 covered, 1 of 12 independent",
  );
  await expect(strings).toHaveAttribute("data-recommended", "true");

  const visibleBodyText = await page.locator("body").innerText();
  expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
  expect(runtimeErrors).toEqual([]);
});
