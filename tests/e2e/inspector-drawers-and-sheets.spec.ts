import { expect, test } from "@playwright/test";

test.describe("Inspector drawers, overlays and bottom sheets (#66)", () => {
  test("desktop: opens item from scrolled list in non-modal resizable panel, dismisses stacked layers one at a time with Escape, handles rapid switches and reduced motion, and returns to scroll anchor and focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");

    // Navigate to All Problems
    await page
      .getByTestId("primary-nav-rail")
      .getByRole("button", { name: "All Problems" })
      .click();
    const scrollContainer = page.getByTestId("problems-scroll-container");
    await expect(scrollContainer).toBeVisible();

    // Scroll down to a lower list item and capture scroll anchor
    await scrollContainer.evaluate((el) => {
      el.scrollTop = 420;
    });
    const scrollBefore = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(scrollBefore).toBeGreaterThanOrEqual(300);

    // Find a visible row trigger inside the scrolled viewport
    const rowTriggers = scrollContainer.locator("[data-problems-row-trigger]");
    const targetTrigger = rowTriggers.nth(12);
    await targetTrigger.scrollIntoViewIfNeeded();
    const anchorScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
    const targetQuestionId = await targetTrigger.getAttribute("data-problems-row-trigger");
    expect(targetQuestionId).toBeTruthy();

    // Rapid switch: open one item, immediately switch to our target item
    await rowTriggers.nth(10).click();
    await targetTrigger.click();

    // Desktop uses non-modal resizable panel (not mobile bottom sheet)
    const desktopAside = page.getByTestId("context-panel-aside");
    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(desktopAside).toBeVisible();
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-expanded-question-id", targetQuestionId!);
    await expect(page.getByTestId("mobile-inspector-sheet")).toHaveCount(0);
    await expect(page.getByTestId("right-panel-resize-handle")).toBeVisible();

    // Reduced motion is honored on the inspector wrapper
    await expect(
      desktopAside.locator('[data-motion-effective="reduced"]').first(),
    ).toBeVisible();

    // Non-modal desktop panel does NOT trap focus (can focus outside in main list)
    await page.getByTestId("command-palette-trigger").focus();
    await expect(page.getByTestId("command-palette-trigger")).toBeFocused();

    // Capture desktop evidence
    await page.screenshot({
      path: "design/evidence/66/inspector-desktop-1440.png",
    });

    // Stack Command Palette modal on top of the open drawer
    await page.keyboard.press("Control+k");
    const palette = page.getByTestId("command-palette-dialog");
    await expect(palette).toBeVisible();

    // 1st Escape: dismisses only Command Palette, leaving drawer open
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
    await expect(drawer).toBeVisible();

    // 2nd Escape: dismisses drawer and returns to exact scroll anchor and focus
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);

    const restoredTrigger = scrollContainer.locator(
      `[data-problems-row-trigger="${targetQuestionId}"]`,
    );
    await expect(restoredTrigger).toBeFocused();
    const scrollAfter = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollAfter - anchorScrollTop)).toBeLessThanOrEqual(4);
  });

  test("mobile: opens item from scrolled list in modal bottom sheet with focus trap, dismisses stacked layers one at a time with Escape, and returns to scroll anchor and focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");

    // Open mobile navigation drawer and go to All Problems
    await page.getByTestId("mobile-nav-trigger").click();
    const mobileNav = page.getByTestId("mobile-nav-drawer");
    await expect(mobileNav).toBeVisible();
    await mobileNav.getByRole("button", { name: "All Problems" }).click();
    await expect(mobileNav).toHaveCount(0);

    const scrollContainer = page.getByTestId("problems-scroll-container");
    await expect(scrollContainer).toBeVisible();

    // Scroll down and select a record
    const rowTriggers = scrollContainer.locator("[data-problems-row-trigger]");
    const targetTrigger = rowTriggers.nth(12);
    await targetTrigger.scrollIntoViewIfNeeded();
    const anchorScrollTop = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(anchorScrollTop).toBeGreaterThan(0);
    const targetQuestionId = await targetTrigger.getAttribute("data-problems-row-trigger");
    expect(targetQuestionId).toBeTruthy();

    await targetTrigger.click();

    // Mobile renders a modal bottom sheet with close control and reduced-motion attribute
    const sheet = page.getByTestId("mobile-inspector-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("role", "dialog");
    await expect(sheet).toHaveAttribute("aria-modal", "true");
    await expect(sheet).toHaveAttribute("data-motion-effective", "reduced");
    await expect(sheet.getByTestId("close-subtopic-drawer")).toBeVisible();
    await expect(page.getByTestId("right-panel-resize-handle")).toBeHidden();

    // Verify focus is trapped inside the modal bottom sheet on Shift+Tab
    const closeBtn = sheet.getByTestId("close-subtopic-drawer");
    await closeBtn.focus();
    await expect(closeBtn).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    const focusInsideSheetAfterShiftTab = await sheet.evaluate((el) =>
      el.contains(document.activeElement),
    );
    expect(focusInsideSheetAfterShiftTab).toBe(true);

    // Capture mobile evidence
    await page.screenshot({
      path: "design/evidence/66/inspector-mobile-390.png",
    });

    // Stack Command Palette on top of mobile bottom sheet
    await page.keyboard.press("Control+k");
    const palette = page.getByTestId("command-palette-dialog");
    await expect(palette).toBeVisible();

    // 1st Escape: dismisses Command Palette, mobile sheet remains open
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
    await expect(sheet).toBeVisible();

    // 2nd Escape: dismisses mobile bottom sheet and restores scroll anchor + focus
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    const restoredTrigger = scrollContainer.locator(
      `[data-problems-row-trigger="${targetQuestionId}"]`,
    );
    await expect(restoredTrigger).toBeFocused();
    const scrollAfter = await scrollContainer.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollAfter - anchorScrollTop)).toBeLessThanOrEqual(4);
  });
});
