import { expect, test } from "@playwright/test";

test.describe("Desktop navigation and application shell", () => {
  test("defaults to a 56px icon rail with hover and focus labels and remembers the 208px expanded preference on reload", async ({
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
    const shell = page.getByTestId("depth-shell");
    const rail = page.getByTestId("primary-nav-rail");
    const primaryNav = page.getByRole("navigation", { name: "Primary navigation" });

    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // Defaults to 56px compact icon rail
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(56);

    // Shows labels on hover when collapsed
    const problemsButton = primaryNav.getByRole("button", { name: "All Problems" });
    const problemsTooltip = page.getByTestId("rail-tooltip-problems");
    await expect(problemsTooltip).toBeHidden();
    await problemsButton.hover();
    await expect(problemsTooltip).toBeVisible();
    await expect(problemsTooltip).toHaveText("All Problems");

    // Shows labels on keyboard focus and keeps keyboard focus ring visible
    await page.locator("header").hover();
    await expect(problemsTooltip).toBeHidden();

    const todayButton = primaryNav.getByRole("button", { name: "Today" });
    const todayTooltip = page.getByTestId("rail-tooltip-today");
    await page.getByTestId("toggle-left-rail").focus();
    await page.keyboard.press("Tab"); // Roadmap
    await page.keyboard.press("Tab"); // Today
    await expect(todayButton).toBeFocused();
    await expect(todayTooltip).toBeVisible();
    await expect(todayTooltip).toHaveText("Today");
    await expect(todayButton).toHaveCSS("outline-style", "solid");
    await expect(todayButton).toHaveCSS("outline-color", "rgb(236, 238, 242)");
    await expect(todayButton).toHaveCSS("outline-width", "2px");

    // Expanding rail to 208px persists across full page reload
    await page.getByTestId("toggle-left-rail").click();
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(208);

    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(208);

    // Collapsing back to 56px also persists across reload
    await page.getByTestId("toggle-left-rail").click();
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "true");
    await expect
      .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
      .toBe(56);

    expect(runtimeErrors).toEqual([]);
  });

  test("renders a 52px header with functional parent breadcrumbs, hides unfinished destinations and placeholder metrics, and preserves visible keyboard focus", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const header = page.locator("header");
    const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    const primaryNav = page.getByRole("navigation", { name: "Primary navigation" });

    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    // 52px header with search and focus controls
    expect(Math.round((await header.boundingBox())?.height ?? 0)).toBe(52);
    await expect(header.getByTestId("command-palette-trigger")).toBeVisible();
    await expect(header.getByRole("button", { name: "Focus mode", exact: true })).toBeVisible();

    for (const name of ["Revision", "Mocks", "Analytics", "Knowledge Base", "Data & Backups"]) {
      await expect(primaryNav.getByRole("button", { name, exact: true })).toBeVisible();
    }
    await expect(primaryNav.getByRole("button", { name: "Settings" })).toHaveCount(0);
    await expect(header.getByLabel("Current streak")).toHaveCount(0);
    await expect(header.getByLabel("Account")).toHaveCount(0);
    await expect(header).not.toContainText("0d");

    // Root breadcrumb on Roadmap
    await expect(breadcrumbs).toHaveText("Roadmap");

    // Opening a subtopic drawer exposes clickable parent breadcrumbs: Roadmap > Arrays > Running state
    await page.getByTestId("today-open-question").click();
    await expect(page.getByTestId("subtopic-question-drawer")).toBeVisible();

    const rootCrumb = breadcrumbs.getByRole("button", { name: "Roadmap" });
    const topicCrumb = breadcrumbs.getByRole("button", { name: "Arrays" });
    await expect(rootCrumb).toBeVisible();
    await expect(topicCrumb).toBeVisible();
    await expect(breadcrumbs.getByTestId("breadcrumb-subtopic-topic-1-running-state")).toHaveText(
      "Running state",
    );

    // Keyboard focus is visible on breadcrumb buttons
    await rootCrumb.focus();
    await page.keyboard.press("Tab");
    await expect(topicCrumb).toBeFocused();
    await expect(topicCrumb).toHaveCSS("outline-style", "solid");
    await expect(topicCrumb).toHaveCSS("outline-color", "rgb(236, 238, 242)");
    await expect(topicCrumb).toHaveCSS("outline-width", "2px");

    // Clicking parent topic breadcrumb returns to TopicDetailPanel
    await topicCrumb.click();
    await expect(page.getByTestId("topic-detail-panel")).toBeVisible();
    await expect(page.getByTestId("subtopic-question-drawer")).toHaveCount(0);
    await expect(breadcrumbs.getByRole("button", { name: "Roadmap" })).toBeVisible();
    await expect(breadcrumbs.getByTestId("breadcrumb-topic-topic-1")).toHaveText("Arrays");

    // Clicking root breadcrumb returns to parent view (restoring Today)
    await breadcrumbs.getByRole("button", { name: "Roadmap" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(page.getByTestId("topic-detail-panel")).toHaveCount(0);
    await expect(breadcrumbs).toHaveText("Roadmap");

    // Breadcrumbs also work from All Problems view
    await primaryNav.getByRole("button", { name: "All Problems" }).click();
    await expect(breadcrumbs).toHaveText("All Problems");
    await page.getByTestId("today-open-question").click();
    await expect(breadcrumbs.getByRole("button", { name: "All Problems" })).toBeVisible();
    await expect(breadcrumbs.getByRole("button", { name: "Arrays" })).toBeVisible();
    await breadcrumbs.getByRole("button", { name: "All Problems" }).click();
    await expect(page.getByTestId("today-panel")).toBeVisible();
    await expect(breadcrumbs).toHaveText("All Problems");
  });

  test("preserves saved rail and panel width when another shell preference changes before IndexedDB hydration finishes", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const rail = page.getByTestId("primary-nav-rail");
    const panel = page.getByTestId("context-panel-aside");
    const handle = page.getByTestId("right-panel-resize-handle");
    const canvas = page.getByTestId("roadmap-canvas");

    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // Persist expanded rail (208px) and custom panel width (448px), leaving minimap off
    await page.getByTestId("toggle-left-rail").click();
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await handle.focus();
    await page.keyboard.press("End"); // 480
    await page.keyboard.press("Shift+ArrowRight"); // 448
    await expect(panel).toHaveAttribute("data-panel-width", "448");

    // Gate the next reload's shell-preferences read deterministically so the click lands before hydration
    await page.addInitScript(() => {
      if (window.sessionStorage.getItem("delay-shell-prefs-once") !== "1") {
        return;
      }
      window.sessionStorage.removeItem("delay-shell-prefs-once");
      const pendingDeliveries: Array<() => void> = [];
      let released = false;
      (window as unknown as { __releaseShellPrefsLoad?: () => void }).__releaseShellPrefsLoad =
        () => {
          released = true;
          while (pendingDeliveries.length > 0) {
            pendingDeliveries.shift()?.();
          }
        };

      const originalGet = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (...args) {
        const request = originalGet.apply(this, args);
        if (this.name === "preferences" && args[0] === "shell-preferences") {
          let onsuccessHandler: ((this: IDBRequest, ev: Event) => unknown) | null = null;
          Object.defineProperty(request, "onsuccess", {
            configurable: true,
            get() {
              return onsuccessHandler;
            },
            set(fn) {
              onsuccessHandler = fn;
            },
          });
          request.addEventListener("success", (event) => {
            const deliver = () => {
              onsuccessHandler?.call(request, event);
            };
            if (released) {
              deliver();
            } else {
              pendingDeliveries.push(deliver);
            }
          });
        }
        return request;
      };
    });

    await page.evaluate(() => {
      window.sessionStorage.setItem("delay-shell-prefs-once", "1");
    });
    await page.reload();

    // Toggle minimap BEFORE shell-preferences hydration completes
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "false");
    await page.getByTestId("roadmap-minimap-toggle").click();
    await expect(canvas).toHaveAttribute("data-minimap-visible", "true");

    // Release hydration and wait for the merged write to commit
    await page.evaluate(() => {
      (
        window as unknown as { __releaseShellPrefsLoad?: () => void }
      ).__releaseShellPrefsLoad?.();
    });
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect(panel).toHaveAttribute("data-panel-width", "448");
    await expect(canvas).toHaveAttribute("data-minimap-visible", "true");

    // Reload again cleanly and confirm untouched preferences were NOT clobbered in IndexedDB
    await page.reload();
    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(rail).toHaveAttribute("data-collapsed", "false");
    await expect(panel).toHaveAttribute("data-panel-width", "448");
    await expect(canvas).toHaveAttribute("data-minimap-visible", "true");
  });

  test("uses 120ms content transitions with a stable header and supports mobile workspace navigation", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );

    const header = page.locator("header");
    const headerBefore = await header.boundingBox();
    const contentTransition = page.getByTestId("workspace-content-transition");
    await expect(contentTransition).toHaveAttribute("data-transition-ms", "120");

    const primaryNav = page.getByRole("navigation", { name: "Primary navigation" });
    await primaryNav.getByRole("button", { name: "Revision", exact: true }).click();
    await expect(page.getByTestId("revision-workspace")).toBeVisible();
    await expect(contentTransition).toHaveAttribute("data-transition-ms", "120");

    const headerAfter = await header.boundingBox();
    expect(headerAfter?.y).toBe(headerBefore?.y);
    expect(headerAfter?.height).toBe(headerBefore?.height);

    // Mobile viewport: compact header, mobile nav drawer, and Escape focus restoration
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    const mobileTrigger = page.getByTestId("mobile-nav-trigger");
    await expect(mobileTrigger).toBeVisible();
    await mobileTrigger.click();
    const mobileDrawer = page.getByTestId("mobile-nav-drawer");
    await expect(mobileDrawer).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(mobileDrawer).toHaveCount(0);
    await expect(mobileTrigger).toBeFocused();

    await mobileTrigger.click();
    await mobileDrawer.getByRole("button", { name: "All Problems", exact: true }).click();
    await expect(mobileDrawer).toHaveCount(0);
    await expect(page.getByTestId("practice-curriculum-view")).toBeVisible();

    await context.close();
  });
});
