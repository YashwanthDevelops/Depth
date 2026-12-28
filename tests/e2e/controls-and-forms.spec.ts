import { expect, test } from "@playwright/test";

test.describe("Redesign 06: Unified controls, forms, and keyboard behavior", () => {
  test("verifies 110ms press feedback, keyboard-only completion, accessible errors, value preservation, and retry", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByTestId("depth-shell")).toBeVisible();
    await page.getByRole("button", { name: /^Knowledge/ }).first().click();
    await expect(page.getByTestId("knowledge-workspace")).toBeVisible();

    const input = page.getByTestId("quick-capture-input");
    const submit = page.getByTestId("quick-capture-submit");
    await expect(input).toBeVisible();
    await expect(submit).toBeVisible();

    // 1. Verify 110ms press feedback transition duration on shared Button
    const duration = await submit.evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duration).toContain("0.11s");

    // 2. Keyboard-only validation error on empty submit
    await input.focus();
    await expect(input).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(input).toHaveAttribute("aria-invalid", "true");
    const alert = page.locator("#knowledge-quick-capture-error");
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toContainText("Enter a note title or thought before saving.");

    // 3. Simulate one storage write failure to verify accessible error, value preservation, and retry
    await page.evaluate(() => {
      const origPut = IDBObjectStore.prototype.put;
      let failOnce = true;
      IDBObjectStore.prototype.put = function (...args) {
        if (failOnce && this.name === "notes") {
          failOnce = false;
          throw new DOMException("Simulated storage quota failure", "QuotaExceededError");
        }
        return origPut.apply(this, args);
      };
    });

    const syntheticNote = "Synthetic invariant: sliding window shrink condition";
    await input.fill(syntheticNote);
    await expect(alert).toHaveCount(0);
    await page.keyboard.press("Enter");

    const errorStatus = page.getByTestId("quick-capture-status-error");
    await expect(errorStatus).toBeVisible();
    await expect(errorStatus).toHaveAttribute("role", "alert");
    // Entered value must be preserved on error
    await expect(input).toHaveValue(syntheticNote);

    await page.screenshot({
      path: "design/evidence/65/quick-capture-desktop-error.png",
      fullPage: false,
    });

    // 4. Retry via keyboard on Retry button -> succeeds and clears input
    const retryButton = page.getByTestId("quick-capture-retry-button");
    await expect(retryButton).toBeVisible();
    await retryButton.focus();
    await page.keyboard.press("Enter");

    const successStatus = page.getByTestId("quick-capture-status-success");
    await expect(successStatus).toBeVisible();
    await expect(successStatus).toContainText("Note saved to your library.");
    await expect(input).toHaveValue("");

    await page.screenshot({
      path: "design/evidence/65/quick-capture-desktop-success.png",
      fullPage: false,
    });
  });

  test("captures mobile viewport evidence for unified form controls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("depth-shell")).toBeVisible();
    const mobileMenu = page.getByRole("button", { name: /Open navigation|Navigation|Menu/i }).first();
    if (await mobileMenu.isVisible()) {
      await mobileMenu.click();
    }
    await page.getByRole("button", { name: /^Knowledge/ }).first().click();
    await expect(page.getByTestId("knowledge-workspace")).toBeVisible();

    const input = page.getByTestId("quick-capture-input");
    await expect(input).toBeVisible();
    await input.fill("Synthetic mobile note: two-pointer boundary check");
    await input.press("Enter");

    await expect(page.getByTestId("quick-capture-status-success")).toBeVisible();
    await page.screenshot({
      path: "design/evidence/65/quick-capture-mobile-success.png",
      fullPage: false,
    });
  });
});
