import { expect, test } from "@playwright/test";

test.describe("Refined visual language", () => {
  test("applies the agreed palette, radii, 4px sizing scale, interaction states, and transition range", async ({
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

    // 1. Exact palette tokens, fonts, and shell/control dimensions
    const metrics = await page.evaluate(async () => {
      await document.fonts.ready;
      const body = getComputedStyle(document.body);
      const header = document.querySelector("header")!;
      const headerStyle = getComputedStyle(header);
      const rail = document.querySelector<HTMLElement>('[data-testid="primary-nav-rail"]')!;
      const railStyle = getComputedStyle(rail);
      const aside = document.querySelector<HTMLElement>('[data-testid="context-panel-aside"]')!;
      const asideStyle = getComputedStyle(aside);
      const topicCard = document.querySelector<HTMLElement>('[data-testid="topic-node-topic-1"]')!;
      const topicCardStyle = getComputedStyle(topicCard);
      const startButton = document.querySelector<HTMLElement>('[data-testid="today-start-session"]')!;
      const startButtonStyle = getComputedStyle(startButton);
      const secondaryTextEl = header.querySelector("span.text-ink-secondary")!;
      const secondaryTextStyle = getComputedStyle(secondaryTextEl);
      const monoEl = document.querySelector<HTMLElement>(".font-mono")!;
      const monoStyle = getComputedStyle(monoEl);

      return {
        bodyBg: body.backgroundColor,
        bodyColor: body.color,
        bodyFont: body.fontFamily,
        monoFont: monoStyle.fontFamily,
        headerBg: headerStyle.backgroundColor,
        headerBorder: headerStyle.borderBottomColor,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        railBg: railStyle.backgroundColor,
        railWidth: Math.round(rail.getBoundingClientRect().width),
        asideBg: asideStyle.backgroundColor,
        asideWidth: Math.round(aside.getBoundingClientRect().width),
        asideTransitionDuration: asideStyle.transitionDuration,
        cardBg: topicCardStyle.backgroundColor,
        cardRadius: topicCardStyle.borderRadius,
        cardTransitionDuration: topicCardStyle.transitionDuration,
        buttonBg: startButtonStyle.backgroundColor,
        buttonColor: startButtonStyle.color,
        buttonHeight: Math.round(startButton.getBoundingClientRect().height),
        buttonRadius: startButtonStyle.borderRadius,
        buttonTransitionDuration: startButtonStyle.transitionDuration,
        secondaryColor: secondaryTextStyle.color,
      };
    });

    expect(metrics.bodyBg).toBe("rgb(9, 11, 15)"); // #090B0F
    expect(metrics.bodyColor).toBe("rgb(230, 234, 240)"); // #E6EAF0
    expect(metrics.secondaryColor).toBe("rgb(146, 156, 171)"); // #929CAB
    expect(metrics.headerBg).toBe("rgb(13, 16, 21)"); // #0D1015
    expect(metrics.headerBorder).toBe("rgb(38, 45, 56)"); // #262D38
    expect(metrics.railBg).toBe("rgb(13, 16, 21)"); // #0D1015
    expect(metrics.asideBg).toBe("rgb(13, 16, 21)"); // #0D1015
    expect(metrics.cardBg).toBe("rgb(19, 23, 30)"); // #13171E
    expect(metrics.buttonBg).toBe("rgb(127, 162, 214)"); // #7FA2D6
    expect(metrics.buttonColor).toBe("rgb(9, 11, 15)"); // #090B0F on #7FA2D6

    expect(metrics.bodyFont.toLowerCase()).toContain("geist");
    expect(metrics.monoFont.toLowerCase()).toContain("geist");
    expect(metrics.monoFont.toLowerCase()).toContain("mono");

    // Agreed starting dimensions & radii (compact 56px icon rail by default)
    expect(metrics.headerHeight).toBe(52);
    expect(metrics.railWidth).toBe(56);
    expect(metrics.asideWidth).toBe(360);
    expect(metrics.buttonHeight).toBe(36);
    expect(metrics.buttonRadius).toBe("6px");
    expect(metrics.cardRadius).toBe("10px");

    // Transitions within 180-250ms range
    for (const rawDuration of [
      metrics.asideTransitionDuration,
      metrics.cardTransitionDuration,
      metrics.buttonTransitionDuration,
    ]) {
      const durationsMs = rawDuration
        .split(",")
        .map((part) => parseFloat(part.trim()) * 1000);
      for (const ms of durationsMs) {
        expect(ms).toBeGreaterThanOrEqual(180);
        expect(ms).toBeLessThanOrEqual(250);
      }
    }

    // Expanded rail is 208px
    await page.getByTestId("toggle-left-rail").click();
    await expect(page.getByTestId("primary-nav-rail")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
    await expect
      .poll(async () =>
        Math.round(
          (await page.getByTestId("primary-nav-rail").boundingBox())?.width ?? 0,
        ),
      )
      .toBe(208);

    // 2. Distinguish hover, selection, and keyboard focus
    const searchTrigger = page.getByTestId("command-palette-trigger");
    await expect(searchTrigger).toHaveCSS("background-color", "rgb(19, 23, 30)");
    await searchTrigger.hover();
    await expect(searchTrigger).toHaveCSS("background-color", "rgb(25, 30, 39)"); // #191E27 elevated hover

    // Select Arrays node -> muted blue border (#7FA2D6), keyboard focus -> separate visible #E6EAF0 outline ring
    const arraysCard = page.getByTestId("topic-node-topic-1");
    await arraysCard.click();
    await page.locator("header").hover();
    await expect(arraysCard).toHaveAttribute("data-selected", "true");
    await expect(arraysCard).toHaveCSS("border-top-color", "rgb(127, 162, 214)");

    // Keyboard focus via Tab displays distinct #E6EAF0 focus-visible outline
    const focusToggle = page.getByRole("button", { name: "Focus mode", exact: true });
    await searchTrigger.focus();
    await page.keyboard.press("Tab");
    await expect(focusToggle).toBeFocused();
    await expect(focusToggle).toHaveCSS("outline-style", "solid");
    await expect(focusToggle).toHaveCSS("outline-color", "rgb(230, 234, 240)");
    await expect(focusToggle).toHaveCSS("outline-width", "2px");

    // 3. Success green (#67B58B) on independent attempt + no horizontal overflow on long names in 360px drawer
    await page.getByRole("button", { name: "Close topic details" }).click();
    await page.getByTestId("today-start-session").click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();

    const independentBtn = drawer.getByTestId(
      "record-attempt-lc-485-independent_with_difficulty",
    );
    await independentBtn.click();
    await expect(independentBtn).toHaveCSS("color", "rgb(103, 181, 139)"); // #67B58B

    const hasHorizontalOverflow = await drawer.evaluate(
      (el) => el.scrollWidth > el.clientWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // 4. All Problems sequence table rows are 44px high
    await page.getByRole("button", { name: "All Problems" }).click();
    const firstRow = page.getByTestId("sequence-row-lc-485");
    await expect(firstRow).toBeVisible();
    const rowHeight = Math.round((await firstRow.boundingBox())?.height ?? 0);
    expect(rowHeight).toBeGreaterThanOrEqual(44);

    expect(runtimeErrors).toEqual([]);
  });

  test("disables transitions under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    await expect(page.getByTestId("today-start-session")).toHaveCSS(
      "transition-property",
      "none",
    );
    await expect(page.getByTestId("topic-node-topic-1")).toHaveCSS(
      "transition-property",
      "none",
    );
    await expect(page.getByTestId("context-panel-aside")).toHaveCSS(
      "transition-property",
      "none",
    );
  });
});
