import { expect, test } from "@playwright/test";

test("focus mode keeps hidden panels out of tab order and restores the expanded rail", async ({ page }) => {
  await page.goto("/");
  const canvas = page.getByTestId("roadmap-canvas");
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  const rail = page.getByTestId("primary-nav-rail");
  const panel = page.getByTestId("context-panel-aside");
  const toggle = page.getByRole("button", { name: "Focus mode", exact: true });
  await page.getByTestId("toggle-left-rail").click();
  await expect(rail).toHaveAttribute("data-collapsed", "false");
  await page.keyboard.press("f");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(rail).toBeHidden();
  await expect(panel).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(canvas.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(rail).toBeVisible();
  await expect(rail).toHaveAttribute("data-collapsed", "false");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-collapsed", "false");
  await expect(panel).toHaveCSS("transition-property", "width");
});

test("keyboard journey restores the study camera and shared progress with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.getByTestId("roadmap-canvas");
  const dependency = page.getByRole("tab", { name: "Dependency" });
  const study = page.getByRole("tab", { name: "Study path" });
  const viewport = canvas.locator(".react-flow__viewport");
  const camera = () => viewport.evaluate((node) => getComputedStyle(node).transform);
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  await expect(canvas).toHaveAttribute("data-reduced-motion", "true");
  await expect(page.getByTestId("context-panel-aside")).toHaveCSS("transition-property", "none");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("focus mode");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("primary-nav-rail")).toBeHidden();
  const expand = canvas.getByTestId("topic-expand-toggle-topic-1");
  await expand.press("Enter");
  await expect(canvas.getByTestId("subtopic-node-topic-1-running-state")).toBeVisible();
  await expect(dependency).toHaveCSS("transition-property", "none");
  await dependency.press("ArrowRight");
  await expect(study).toBeFocused();
  await expect(study).toHaveCSS("transition-property", "none");
  await page.keyboard.press("t");
  const start = page.getByRole("button", { name: "Start Session" });
  await expect(start).toBeVisible();
  const initial = await camera();
  await canvas.getByRole("button", { name: "Zoom in" }).press("Enter");
  await expect.poll(camera).not.toBe(initial);
  const saved = await camera();
  await start.press("Enter");
  await page.getByTestId("record-attempt-lc-485-could_not_solve").press("Enter");
  await expect(page.getByTestId("question-row-lc-485")).toHaveAttribute("data-covered", "true");
  await page.keyboard.press("Escape");
  await expect(start).toBeFocused();
  await page.reload();
  await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
  await expect(study).toHaveAttribute("aria-selected", "true");
  await expect.poll(camera).toBe(saved);
  const progress = /1 of 12 covered, 0 independent/;
  await expect(canvas.getByTestId("study-step-node-1").getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 1 of 12 covered, 0 of 12 independent",
  );
  await study.press("ArrowLeft");
  await expect(dependency).toBeFocused();
  await expect(canvas.getByTestId("topic-node-topic-1").getByRole("progressbar")).toHaveAccessibleName(
    "Progress: 1 of 12 covered, 0 of 12 independent",
  );
  await page.keyboard.press("0");
  await expect(canvas.getByTestId("topic-node-topic-1").getByTestId("progress-ring")).toHaveAttribute(
    "aria-label",
    progress,
  );
});

test("Escape dismisses the palette before focus mode and preserves a collapsed drawer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute("data-viewport-hydrated", "true");
  await page.getByTestId("today-start-session").click();
  const drawer = page.getByTestId("subtopic-question-drawer");
  await drawer.getByRole("button", { name: "Collapse right panel" }).click();
  const toggle = page.getByRole("button", { name: "Focus mode", exact: true });
  await toggle.click();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("primary-nav-rail")).toHaveAttribute("data-collapsed", "true");
  await page.getByRole("button", { name: "Expand right panel" }).click();
  await expect(drawer.getByTestId("question-row-lc-485")).toHaveAttribute("data-active-question", "true");
});
