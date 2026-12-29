import { expect, test } from "@playwright/test";

test.describe("Branch inspection and prerequisite tracing (#73)", () => {
  test("desktop: opens branch in Today panel, traces prerequisites (320ms), supports rapid switching, manual pan interruption, and restores Today on close", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("today-panel")).toBeVisible();

    // Select a topic with prerequisites (topic-2)
    const topic2 = page.getByTestId("topic-node-topic-2");
    await expect(topic2).toBeVisible();
    await topic2.click();

    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(canvas).toBeVisible();

    // Verify prerequisite trace is active on selection with 320ms trace overlay
    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-2");
    const tracedEdgeOverlay = page
      .locator('[data-testid^="roadmap-edge-trace-"]')
      .first();
    await expect(tracedEdgeOverlay).toBeAttached();
    await expect(tracedEdgeOverlay).toHaveAttribute("data-trace-duration", "320");

    // Capture desktop evidence
    await page.screenshot({
      path: "design/evidence/73/branch-inspect-desktop-1440.png",
    });

    // Rapid switching: update open panel directly to topic-3
    const topic3 = page.getByTestId("topic-node-topic-3");
    await topic3.click();
    await expect(detailPanel).toBeVisible();
    await expect(canvas).toHaveAttribute("data-traced-topic", "topic-3");

    // Manual pan interruption via keyboard ArrowRight while inspecting
    await page.keyboard.press("ArrowRight");

    // Close inspector with Escape -> restores Today panel
    await page.keyboard.press("Escape");
    await expect(detailPanel).toBeHidden();
    await expect(page.getByTestId("today-panel")).toBeVisible();
  });

  test("mobile: opens branch in mobile inspector sheet and restores cleanly on close", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // On mobile, open navigation drawer and ensure Roadmap is active
    const mobileNavTrigger = page.getByTestId("mobile-nav-trigger");
    if (await mobileNavTrigger.isVisible()) {
      await mobileNavTrigger.click();
      const mobileNav = page.getByTestId("mobile-nav-drawer");
      await expect(mobileNav).toBeVisible();
      await mobileNav.getByRole("button", { name: "Roadmap" }).click();
      await expect(mobileNav).toHaveCount(0);
    }

    const canvas = page.getByTestId("roadmap-canvas");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true", {
      timeout: 15_000,
    });

    const topic2 = page.getByTestId("topic-node-topic-2");
    await expect(topic2).toBeVisible();
    await topic2.click();

    const mobileSheet = page.getByTestId("mobile-inspector-sheet");
    await expect(mobileSheet).toBeVisible();
    await expect(mobileSheet.getByTestId("topic-detail-panel")).toBeVisible();

    // Capture mobile evidence
    await page.screenshot({
      path: "design/evidence/73/branch-inspect-mobile-390.png",
    });

    // Close via Escape
    await page.keyboard.press("Escape");
    await expect(mobileSheet).toBeHidden();
  });
});
