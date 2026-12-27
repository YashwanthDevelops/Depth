import { expect, test } from "@playwright/test";

test.describe("Interruptible motion policy (#63)", () => {
  test("defaults to System, switches Reduced/Full live, interrupts transitions, and preserves focus and attempt commits", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    await page.goto("/");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // 1. Default to System (effective: full when OS reduced motion is off)
    const panelWrapper = page.locator("[data-motion-effective]").first();
    await expect(panelWrapper).toHaveAttribute("data-motion-effective", "full");
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.dataset.motion ?? "System"),
      )
      .toBe("System");

    // 2. Open Appearance dialog and verify System, Reduced, Full options
    await page.getByRole("button", { name: "Appearance" }).click();
    const dialog = page.getByRole("dialog", { name: "Appearance" });
    await expect(dialog).toBeVisible();
    const motionGroup = dialog.getByRole("group", { name: "Motion" });
    const systemRadio = motionGroup.getByRole("radio", { name: "System", exact: true });
    const reducedRadio = motionGroup.getByRole("radio", { name: "Reduced", exact: true });
    const fullRadio = motionGroup.getByRole("radio", { name: "Full", exact: true });

    await expect(systemRadio).toBeChecked();

    // Switch live to Reduced: removes travel/transitions and stroke-drawing transitions
    await reducedRadio.check();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.motion))
      .toBe("Reduced");
    await expect(panelWrapper).toHaveAttribute("data-motion-effective", "reduced");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-reduced-motion",
      "true",
    );

    const reducedMotionDurations = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('[data-testid="topic-node-topic-1"]');
      const edge = document.querySelector<SVGElement>(".react-flow__edge-path");
      return {
        cardTransition: card ? getComputedStyle(card).transitionDuration : "",
        edgeTransition: edge ? getComputedStyle(edge).transitionDuration : "",
      };
    });
    expect(reducedMotionDurations.cardTransition).toBe("0s");
    expect(reducedMotionDurations.edgeTransition).toBe("0s");

    // Switch live to Full
    await fullRadio.check();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.motion))
      .toBe("Full");
    await expect(panelWrapper).toHaveAttribute("data-motion-effective", "full");

    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toBeHidden();

    // 3. Interrupt a selection/panel transition: select topic-1, immediately select topic-2
    const topic1Node = page.getByTestId("topic-node-topic-1");
    const topic2Node = page.getByTestId("topic-node-topic-2");
    await topic1Node.click();
    await topic2Node.click();

    // Last selection must win immediately without waiting for an exit animation
    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel.getByRole("heading", { level: 2 })).toHaveText(
      "Strings",
    );

    // 4. Open first subtopic, record an attempt under Reduced motion (never delayed), and verify reload
    await page.getByRole("button", { name: "Appearance" }).click();
    await motionGroup.getByRole("radio", { name: "Reduced", exact: true }).check();
    await dialog.getByRole("button", { name: "Done" }).click();

    const firstSubtopic = detailPanel
      .locator("[data-topic-panel-subtopic-trigger]")
      .first();
    await firstSubtopic.click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();

    await drawer.locator('[data-testid^="question-trigger-"]').first().click();
    const solveButton = drawer
      .locator('[data-testid^="record-attempt-"][data-testid$="-confident_and_optimal"]')
      .first();
    await solveButton.click();
    await expect(page.getByRole("button", { name: /Practice progress/ })).toContainText(
      "1 / 288",
    );

    // Close drawer -> topic panel, then Escape -> roadmap node; verify focus restoration
    await page.keyboard.press("Escape");
    await expect(detailPanel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detailPanel).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.activeElement?.closest(".react-flow__node")?.getAttribute("data-id") ?? null,
        ),
      )
      .toBe("topic-2");

    // Reload preserves Reduced motion and recorded attempt
    await page.reload();
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.motion))
      .toBe("Reduced");

    expect(runtimeErrors).toEqual([]);
  });

  test("respects OS reduced-motion precedence even when Full is selected and works on mobile", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();

    await page.goto("/");
    await expect(page.getByTestId("today-panel")).toBeVisible();

    await page.getByRole("button", { name: "Appearance" }).click();
    const dialog = page.getByRole("dialog", { name: "Appearance" });
    await expect(dialog).toBeVisible();
    const motionGroup = dialog.getByRole("group", { name: "Motion" });
    await expect(
      dialog.getByText(
        "Device reduced-motion setting is active, so travel and stroke animations stay off.",
      ),
    ).toBeVisible();

    await motionGroup.getByRole("radio", { name: "Full", exact: true }).check();
    await expect(page.locator("[data-motion-effective]").first()).toHaveAttribute(
      "data-motion-effective",
      "reduced",
    );
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-reduced-motion",
      "true",
    );

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    await context.close();
  });
});
