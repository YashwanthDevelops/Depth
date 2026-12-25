import { expect, test } from "@playwright/test";

test.describe("Resizable right panel (#22)", () => {
  test("starts at 360px, supports pointer and keyboard resizing between 320 and 480px, reflows the canvas live with a dense branch without losing selection or clipping, and restores width on reload", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const panel = page.getByTestId("context-panel-aside");
    const handle = page.getByTestId("right-panel-resize-handle");

    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 1. Starts at 360px with accessible separator semantics
    await expect(panel).toHaveAttribute("data-panel-width", "360");
    await expect(handle).toHaveAttribute("role", "separator");
    await expect(handle).toHaveAttribute("aria-orientation", "vertical");
    await expect(handle).toHaveAttribute("aria-valuemin", "320");
    await expect(handle).toHaveAttribute("aria-valuemax", "480");
    await expect(handle).toHaveAttribute("aria-valuenow", "360");

    const initialPanelBox = (await panel.boundingBox())!;
    const initialCanvasBox = (await canvas.boundingBox())!;
    expect(Math.round(initialPanelBox.width)).toBe(360);

    // Expand Dynamic Programming (dense 7-subtopic branch) and select a DP subtopic to verify selection & no clipping
    await canvas.getByTestId("topic-expand-toggle-topic-25").click();
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    const linearStatesNode = canvas.getByTestId("subtopic-node-topic-25-linear-states");
    await linearStatesNode.click();

    const drawer = page.getByTestId("subtopic-question-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-25-linear-states");
    await expect(linearStatesNode).toHaveAttribute("data-selected", "true");

    // 2. Pointer drag to maximum (480px) and verify live canvas reflow, selection retention, and no clipping
    const handleBox = (await handle.boundingBox())!;
    const handleCenterX = handleBox.x + handleBox.width / 2;
    const handleCenterY = handleBox.y + handleBox.height / 2;

    await page.mouse.move(handleCenterX, handleCenterY);
    await page.mouse.down();
    await page.mouse.move(handleCenterX - 200, handleCenterY, { steps: 6 });
    await page.mouse.up();

    await expect(panel).toHaveAttribute("data-panel-width", "480");
    await expect(handle).toHaveAttribute("aria-valuenow", "480");
    const maxPanelBox = (await panel.boundingBox())!;
    const maxCanvasBox = (await canvas.boundingBox())!;
    expect(Math.round(maxPanelBox.width)).toBe(480);
    expect(Math.round(maxCanvasBox.width)).toBe(Math.round(initialCanvasBox.width - 120));

    // Selection, 7 DP subtopics, toolbar, and active drawer remain usable without horizontal clipping at 480px
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-25-linear-states");
    await expect(linearStatesNode).toHaveAttribute("data-selected", "true");
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    const drawerOverflowAtMax = await drawer.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1,
    );
    expect(drawerOverflowAtMax).toBe(true);
    const toolbarBoxAtMax = (await canvas
      .getByTestId("roadmap-navigation-controls")
      .boundingBox())!;
    expect(toolbarBoxAtMax.x + toolbarBoxAtMax.width).toBeLessThanOrEqual(
      maxCanvasBox.x + maxCanvasBox.width + 1,
    );

    // 3. Keyboard resizing via Home (320px), ArrowLeft (+16px), Shift+ArrowLeft (+32px), and End (480px)
    await handle.focus();
    await expect(handle).toBeFocused();
    await page.keyboard.press("Home");
    await expect(panel).toHaveAttribute("data-panel-width", "320");
    const minPanelBox = (await panel.boundingBox())!;
    const minCanvasBox = (await canvas.boundingBox())!;
    expect(Math.round(minPanelBox.width)).toBe(320);
    expect(Math.round(minCanvasBox.width)).toBe(Math.round(initialCanvasBox.width + 40));

    // Selection and drawer remain unclipped at minimum 320px limit
    await expect(drawer).toHaveAttribute("data-subtopic-id", "topic-25-linear-states");
    await expect(linearStatesNode).toHaveAttribute("data-selected", "true");
    const drawerOverflowAtMin = await drawer.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1,
    );
    expect(drawerOverflowAtMin).toBe(true);

    // Step wider via keyboard and verify width persists across reload
    await page.keyboard.press("ArrowLeft");
    await expect(panel).toHaveAttribute("data-panel-width", "336");
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(panel).toHaveAttribute("data-panel-width", "368");
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(panel).toHaveAttribute("data-panel-width", "400");

    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");
    await expect(panel).toHaveAttribute("data-panel-width", "400");
    expect(Math.round((await panel.boundingBox())!.width)).toBe(400);

    expect(runtimeErrors).toEqual([]);
  });
});
