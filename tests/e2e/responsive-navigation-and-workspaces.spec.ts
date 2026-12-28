import { expect, test } from "@playwright/test";

const VIEWPORT_MATRIX = [
  { width: 360, height: 800, tier: "mobile", nav: "mobile-sheet" },
  { width: 390, height: 844, tier: "mobile", nav: "mobile-sheet" },
  { width: 430, height: 932, tier: "mobile", nav: "mobile-sheet" },
  { width: 768, height: 1024, tier: "tablet", nav: "tablet-overlay" },
  { width: 1024, height: 768, tier: "desktop", nav: "desktop-rail" },
  { width: 1366, height: 768, tier: "desktop", nav: "desktop-rail" },
  { width: 1440, height: 900, tier: "desktop", nav: "desktop-rail" },
  { width: 1920, height: 1080, tier: "desktop", nav: "desktop-rail" },
] as const;

test.describe("Responsive navigation and workspaces (#68)", () => {
  test("avoids horizontal page overflow and selects the right nav presentation across all 8 viewports", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");

    for (const vp of VIEWPORT_MATRIX) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await expect(shell).toHaveAttribute("data-viewport-tier", vp.tier);
      await expect(shell).toHaveAttribute("data-nav-presentation", vp.nav);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `horizontal overflow at ${vp.width}px`,
      ).toBeLessThanOrEqual(overflow.innerWidth);

      if (vp.tier === "desktop") {
        await expect(page.getByTestId("primary-nav-rail")).toBeVisible();
        await expect(page.getByTestId("mobile-nav-trigger")).toBeHidden();
      } else {
        await expect(page.getByTestId("primary-nav-rail")).toBeHidden();
        const trigger = page.getByTestId("mobile-nav-trigger");
        await expect(trigger).toBeVisible();

        // 44px touch targets on mobile and tablet header controls
        const triggerBox = await trigger.boundingBox();
        expect(triggerBox?.width ?? 0).toBeGreaterThanOrEqual(44);
        expect(triggerBox?.height ?? 0).toBeGreaterThanOrEqual(44);

        const searchBox = await page
          .getByTestId("command-palette-trigger")
          .boundingBox();
        expect(searchBox?.width ?? 0).toBeGreaterThanOrEqual(44);
        expect(searchBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("completes the same navigation journey on desktop rail (1440px), tablet overlay (768px) and mobile sheet (390px) while restoring scroll position", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    // 1. Desktop rail (1440px)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const shell = page.getByTestId("depth-shell");
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(shell).toHaveAttribute("data-nav-presentation", "desktop-rail");

    await page
      .getByTestId("primary-nav-rail")
      .getByRole("button", { name: "All Problems" })
      .click();
    const desktopScroll = page.getByTestId("problems-scroll-container");
    await expect(desktopScroll).toBeVisible();
    const desktopTrigger = desktopScroll
      .locator("[data-problems-row-trigger]")
      .nth(10);
    await desktopTrigger.scrollIntoViewIfNeeded();
    const desktopAnchor = await desktopScroll.evaluate((el) => el.scrollTop);
    await desktopTrigger.click();
    await expect(page.getByTestId("subtopic-question-drawer")).toBeVisible();

    await page.screenshot({
      path: "design/evidence/68/desktop-rail-1440.png",
    });

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("subtopic-question-drawer")).toHaveCount(0);
    const desktopRestored = await desktopScroll.evaluate((el) => el.scrollTop);
    expect(Math.abs(desktopRestored - desktopAnchor)).toBeLessThanOrEqual(4);

    // 2. Tablet overlay (768px)
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(shell).toHaveAttribute("data-nav-presentation", "tablet-overlay");

    await page.getByTestId("mobile-nav-trigger").click();
    const tabletOverlay = page.getByTestId("mobile-nav-drawer");
    await expect(tabletOverlay).toBeVisible();
    await expect(tabletOverlay).toHaveAttribute(
      "data-nav-presentation",
      "tablet-overlay",
    );

    await page.screenshot({
      path: "design/evidence/68/tablet-overlay-768.png",
    });

    await tabletOverlay.getByRole("button", { name: "Roadmap" }).click();
    await expect(tabletOverlay).toHaveCount(0);
    await expect(page.getByTestId("roadmap-canvas")).toBeVisible();

    // 3. Mobile sheet (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(shell).toHaveAttribute("data-nav-presentation", "mobile-sheet");

    await page.getByTestId("mobile-nav-trigger").click();
    const mobileSheet = page.getByTestId("mobile-nav-drawer");
    await expect(mobileSheet).toBeVisible();
    await expect(mobileSheet).toHaveAttribute(
      "data-nav-presentation",
      "mobile-sheet",
    );

    // Verify 44px touch target inside mobile nav sheet
    const problemsSheetBtn = mobileSheet.getByRole("button", {
      name: "All Problems",
    });
    const sheetBtnBox = await problemsSheetBtn.boundingBox();
    expect(sheetBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.screenshot({
      path: "design/evidence/68/mobile-sheet-390.png",
    });

    await problemsSheetBtn.click();
    await expect(mobileSheet).toHaveCount(0);

    const mobileScroll = page.getByTestId("problems-scroll-container");
    await expect(mobileScroll).toBeVisible();
    const mobileTrigger = mobileScroll
      .locator("[data-problems-row-trigger]")
      .nth(10);
    await mobileTrigger.scrollIntoViewIfNeeded();
    const mobileAnchor = await mobileScroll.evaluate((el) => el.scrollTop);
    await mobileTrigger.click();
    await expect(page.getByTestId("mobile-inspector-sheet")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("mobile-inspector-sheet")).toHaveCount(0);
    const mobileRestored = await mobileScroll.evaluate((el) => el.scrollTop);
    expect(Math.abs(mobileRestored - mobileAnchor)).toBeLessThanOrEqual(4);
  });
});
