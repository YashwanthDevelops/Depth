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
      const startButton = document.querySelector<HTMLElement>('[data-testid="today-open-question"]')!;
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

    expect(metrics.bodyBg).toBe("rgb(16, 17, 21)"); // #101115
    expect(metrics.bodyColor).toBe("rgb(236, 238, 242)"); // #ECEEF2
    expect(metrics.secondaryColor).toBe("rgb(171, 176, 187)"); // #ABB0BB
    expect(metrics.headerBg).toBe("rgb(23, 24, 29)"); // #17181D
    expect(metrics.headerBorder).toBe("rgb(43, 45, 52)"); // #2B2D34
    expect(metrics.railBg).toBe("rgb(23, 24, 29)"); // #17181D
    expect(metrics.asideBg).toBe("rgb(23, 24, 29)"); // #17181D
    expect(metrics.cardBg).toBe("rgb(23, 24, 29)"); // #17181D
    expect(metrics.buttonBg).toBe("rgb(233, 235, 239)"); // #E9EBEF neutral primary
    expect(metrics.buttonColor).toBe("rgb(16, 17, 21)"); // #101115 on #E9EBEF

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
    await expect(searchTrigger).toHaveCSS("background-color", "rgb(23, 24, 29)"); // #17181D
    await searchTrigger.hover();
    await expect(searchTrigger).toHaveCSS("background-color", "rgb(34, 36, 43)"); // #22242B elevated hover

    // Select Arrays node -> muted blue border (#7FA2D6), keyboard focus -> separate visible #ECEEF2 outline ring
    const arraysCard = page.getByTestId("topic-node-topic-1");
    await arraysCard.click();
    await page.locator("header").hover();
    await expect(arraysCard).toHaveAttribute("data-selected", "true");
    await expect(arraysCard).toHaveCSS("border-top-color", "rgb(127, 162, 214)");

    // Keyboard focus via Tab displays distinct #ECEEF2 focus-visible outline
    const focusToggle = page.getByRole("button", { name: "Focus mode", exact: true });
    await searchTrigger.focus();
    await page.keyboard.press("Tab");
    await expect(focusToggle).toBeFocused();
    await expect(focusToggle).toHaveCSS("outline-style", "solid");
    await expect(focusToggle).toHaveCSS("outline-color", "rgb(236, 238, 242)");
    await expect(focusToggle).toHaveCSS("outline-width", "2px");

    // 3. Vivid success green (#65DFA1) on independent attempt + no horizontal overflow on long names in 360px drawer
    await page.getByRole("button", { name: "Close topic details" }).click();
    await page.getByTestId("today-open-question").click();
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();

    const independentBtn = drawer.getByTestId(
      "record-attempt-lc-485-independent_with_difficulty",
    );
    await independentBtn.click();
    await expect(independentBtn).toHaveCSS("color", "rgb(101, 223, 161)"); // #65DFA1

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

    await expect(page.getByTestId("today-open-question")).toHaveCSS(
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

  for (const viewport of [
    { label: "1920x1080 desktop", width: 1920, height: 1080 },
    { label: "390px mobile", width: 390, height: 844 },
  ]) {
    test(`establishes Incision identity and compact Today baseline at ${viewport.label}`, async ({
      page,
    }) => {
      const runtimeErrors: string[] = [];
      page.on("pageerror", (error) => runtimeErrors.push(error.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          runtimeErrors.push(msg.text());
        }
      });

      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/");

      const todayPanel = page.getByTestId("today-panel");
      await expect(todayPanel).toBeVisible();

      // Single Incision silhouette + W1 wordmark in shell header
      await expect(page.getByTestId("incision-mark")).toHaveCount(1);
      await expect(page.getByTestId("depth-wordmark")).toBeVisible();
      await expect(page.getByTestId("depth-wordmark")).toContainText("Depth");
      await expect(page.locator('[data-testid="incision-mark"] path')).toHaveAttribute(
        "d",
        "M4 5H26C37 5 44 13 44 24S37 43 26 43H19L23 34H26C38 34 38 14 26 14H14L4 24ZM4 30L16 18H25L14 43H4Z",
      );

      // Graphite #101115 Today canvas, #17181D grouped queue surface, quiet #2B2D34 border
      await expect(todayPanel).toHaveCSS("background-color", "rgb(16, 17, 21)");
      const queueGroup = todayPanel.getByTestId("today-queue-group");
      await expect(queueGroup).toHaveCSS("background-color", "rgb(23, 24, 29)");
      await expect(queueGroup).toHaveCSS("border-top-color", "rgb(43, 45, 52)");

      // Neutral primary action (#E9EBEF fill, #101115 ink)
      const primaryAction = todayPanel.getByTestId("today-open-question");
      await expect(primaryAction).toBeVisible();
      await expect(primaryAction).toHaveCSS("background-color", "rgb(233, 235, 239)");
      await expect(primaryAction).toHaveCSS("color", "rgb(16, 17, 21)");

      // Compact 34-38px queue rows
      const firstQueueRow = todayPanel.locator("[data-today-queue-item]").first();
      await expect(firstQueueRow).toBeVisible();
      const rowHeight = Math.round((await firstQueueRow.boundingBox())?.height ?? 0);
      expect(rowHeight).toBeGreaterThanOrEqual(34);
      expect(rowHeight).toBeLessThanOrEqual(38);

      // Labeled vivid data (Easy #65DFA1 + Review #84D5EF)
      const recommendedCard = todayPanel.getByTestId("today-recommended-card");
      await expect(
        recommendedCard.getByTestId("difficulty-indicator-easy"),
      ).toHaveCSS("color", "rgb(101, 223, 161)");
      await expect(
        recommendedCard.locator('[data-prior-experience="true"]'),
      ).toHaveCSS("color", "rgb(132, 213, 239)");

      // No horizontal overflow at target viewport
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow).toBe(false);

      expect(runtimeErrors).toEqual([]);
    });
  }
});

for (const width of [1920, 390]) {
  test(`Appearance retains themes and follows System at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const open = page.getByRole("button", { name: "Appearance", exact: true });
    await expect(open).toBeInViewport();
    const progress = page.getByRole("button", { name: /Practice progress/ });
    if (width === 1920) {
      await page.getByTestId("today-open-question").click();
      await page.getByTestId("record-attempt-lc-485-independent_with_difficulty").click();
      await expect(progress).toContainText("1 / 288");
    }
    await open.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByText("Appearance", { exact: true }).filter({ visible: true })).toBeVisible();
    await open.click();
    await expect(page.getByRole("radio", { name: "Dark", exact: true })).toBeChecked();
    for (const [name, color] of [
      ["Light", "rgb(246, 247, 249)"],
      ["Pure Black", "rgb(0, 0, 0)"],
      ["Dark", "rgb(16, 17, 21)"],
      ["System", "rgb(246, 247, 249)"],
    ]) {
      const choice = page.getByRole("radio", { name, exact: true });
      await choice.check();
      await expect(page.locator("body")).toHaveCSS("background-color", color);
      await page.reload();
      await open.press("Enter");
      await expect(choice).toBeChecked();
      const dialog = page.getByRole("dialog", { name: "Appearance" });
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(choice).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(choice).toBeFocused();
      await expect(choice.locator("..")).toHaveCSS("outline-style", "solid");
      const reset = dialog.getByRole("button", { name: "Reset appearance" });
      await expect(reset).toBeEnabled({ enabled: name !== "Dark" });
      if (name === "Dark") await expect(reset).toHaveAccessibleDescription("Dark is already the default.");
      const contrast = await dialog.evaluate(element => {
        function luminance(rgb: string) {
          const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map(channel => {
            const c = channel / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }
        const style = getComputedStyle(element);
        const a = luminance(style.color);
        const b = luminance(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      await dialog.screenshot({ path: test.info().outputPath(`theme-${width}-${name}.png`) });
      await expect(page.locator("body")).toHaveCSS("background-color", color);
    }
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 17, 21)");
    await page.getByRole("button", { name: "Reset appearance" }).click();
    await expect(page.getByRole("button", { name: "Reset appearance" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    if (width === 1920) await expect(progress).toContainText("1 / 288");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 17, 21)");
  });
}
