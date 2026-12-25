import { expect, test, type Page } from "@playwright/test";

function attachRuntimeErrorListeners(page: Page): string[] {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(msg.text());
    }
  });
  return runtimeErrors;
}

test.describe("Complete desktop polish and recovery (#33)", () => {
  test("shows layout-matched loading skeletons during hydration and disables skeleton pulse under reduced motion", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page.addInitScript(() => {
      const originalOpen = IDBFactory.prototype.open;
      const pendingOpens: Array<() => void> = [];
      let released = false;

      (window as unknown as { __releaseDbHydration?: () => void }).__releaseDbHydration =
        () => {
          released = true;
          while (pendingOpens.length > 0) {
            pendingOpens.shift()?.();
          }
        };

      IDBFactory.prototype.open = function (...args) {
        const request = originalOpen.apply(this, args);
        if (released) {
          return request;
        }

        let userOnSuccess: ((this: IDBRequest<IDBDatabase>, ev: Event) => unknown) | null =
          null;
        const successListeners: EventListenerOrEventListenerObject[] = [];
        const originalAddEventListener = request.addEventListener.bind(request);

        request.addEventListener = function (
          type: string,
          listener: EventListenerOrEventListenerObject,
          options?: boolean | AddEventListenerOptions,
        ) {
          if (type === "success") {
            successListeners.push(listener);
            return;
          }
          return originalAddEventListener(type, listener, options);
        } as typeof request.addEventListener;

        Object.defineProperty(request, "onsuccess", {
          configurable: true,
          get() {
            return userOnSuccess;
          },
          set(fn) {
            userOnSuccess = fn;
          },
        });

        originalAddEventListener("success", (event) => {
          const dispatch = () => {
            userOnSuccess?.call(request, event);
            for (const listener of successListeners) {
              if (typeof listener === "function") {
                listener.call(request, event);
              } else {
                listener.handleEvent(event);
              }
            }
          };

          if (released) {
            dispatch();
          } else {
            pendingOpens.push(dispatch);
          }
        });

        return request;
      };
    });

    await page.goto("/");

    const roadmapSkeleton = page.getByTestId("roadmap-loading-skeleton");
    const todaySkeleton = page.getByTestId("today-loading-skeleton");
    const headerProgressSkeleton = page.getByTestId("header-progress-skeleton");

    await expect(roadmapSkeleton).toBeVisible();
    await expect(roadmapSkeleton).toHaveAttribute("aria-busy", "true");
    await expect(todaySkeleton).toBeVisible();
    await expect(todaySkeleton).toHaveAttribute("aria-busy", "true");
    await expect(headerProgressSkeleton).toBeVisible();
    await expect(headerProgressSkeleton).toHaveAttribute("aria-busy", "true");

    // Reduced motion disables pulse animations on skeleton blocks
    const pulseAnimation = await todaySkeleton
      .locator(".animate-pulse")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(pulseAnimation).toBe("none");

    // Verify All Problems also displays a layout-matched table skeleton while hydrating
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "All Problems" })
      .click();
    const problemsSkeleton = page.getByTestId("problems-loading-skeleton");
    await expect(problemsSkeleton).toBeVisible();
    await expect(problemsSkeleton).toHaveAttribute("aria-busy", "true");

    // Return to Roadmap so we also verify the canvas skeleton stays within <main> bounds
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Roadmap" })
      .click();
    await expect(roadmapSkeleton).toBeVisible();

    // Release hydration and confirm skeletons clear cleanly
    await page.evaluate(() => {
      (window as unknown as { __releaseDbHydration?: () => void }).__releaseDbHydration?.();
    });

    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(page.getByTestId("roadmap-canvas")).toHaveAttribute(
      "data-viewport-hydrated",
      "true",
    );
    await expect(roadmapSkeleton).toHaveCount(0);
    await expect(todaySkeleton).toHaveCount(0);
    await expect(headerProgressSkeleton).toHaveCount(0);
    await expect(page.getByTestId("today-open-question")).toBeVisible();
    await expect(page.getByRole("button", { name: /Practice progress/ })).toContainText(
      "0 / 288",
    );

    expect(runtimeErrors).toEqual([]);
  });

  test("recovers from transient attempt read and write failures via header recovery actions and clears empty palette queries", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 1. Save one real attempt so IndexedDB has persisted history
    await page.getByTestId("today-open-question").click();
    await page.getByTestId("record-attempt-lc-485-confident_and_optimal").click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(page.getByRole("button", { name: /Practice progress/ })).toContainText(
      "1 / 288",
    );

    // 2. Fail attempt reads after reload, then clear the fault and recover in-place with "Retry load"
    await page.addInitScript(() => {
      const win = window as unknown as { __failAttemptReads?: boolean };
      win.__failAttemptReads = true;
      const originalTransaction = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (storeNames, mode, ...options) {
        const names = typeof storeNames === "string" ? [storeNames] : Array.from(storeNames);
        if (win.__failAttemptReads && names.includes("attempts") && mode === "readonly") {
          throw new DOMException("Transient storage read error", "UnknownError");
        }
        return originalTransaction.call(this, storeNames, mode, ...options);
      };
    });

    await page.reload();
    const notice = page.getByTestId("storage-recovery-notice");
    const recoveryAction = page.getByTestId("storage-recovery-action");
    await expect(notice).toBeVisible();
    await expect(notice).toHaveAttribute("data-notice-kind", "attempt-read-failed");
    await expect(recoveryAction).toHaveText("Retry load");

    await page.evaluate(() => {
      (window as unknown as { __failAttemptReads?: boolean }).__failAttemptReads = false;
    });
    await recoveryAction.click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Practice progress/ })).toContainText(
      "1 / 288",
    );
    await expect(page.getByTestId("today-recommended-card")).toHaveAttribute(
      "data-practice-number",
      "2",
    );

    // 3. Fail one attempt write, then recover via the header "Retry save" action
    await page.getByTestId("today-open-question").click();
    await page.evaluate(() => {
      const originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const request = originalPut.apply(this, args);
        if (this.name === "attempts") {
          IDBObjectStore.prototype.put = originalPut;
          this.transaction.abort();
        }
        return request;
      };
    });

    await page.getByTestId("record-attempt-lc-121-solved_with_help").click();
    await expect(notice).toHaveAttribute("data-notice-kind", "attempt-write-failed");
    await expect(recoveryAction).toHaveText("Retry save");

    await recoveryAction.click();
    await expect(shell).toHaveAttribute("data-attempts-persisted", "true");
    await expect(notice).toHaveCount(0);

    // 4. Switch to Study path, persist viewport, fail preference read on reload, then recover via header "Retry"
    await page.getByRole("tab", { name: "Study path" }).click();
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await expect(canvas).toHaveAttribute("data-viewport-persisted", "true");

    await page.addInitScript(() => {
      const win = window as unknown as {
        __failAttemptReads?: boolean;
        __failViewportReads?: boolean;
      };
      win.__failAttemptReads = false;
      win.__failViewportReads = true;
      const originalGet = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (key) {
        if (
          win.__failViewportReads &&
          this.name === "preferences" &&
          key === "roadmap-viewport"
        ) {
          throw new DOMException("Transient viewport read error", "UnknownError");
        }
        return originalGet.call(this, key);
      };
    });

    await page.reload();
    await expect(notice).toHaveAttribute("data-notice-kind", "viewport-read-failed");
    await expect(recoveryAction).toHaveText("Retry");
    await expect(canvas).toHaveAttribute("data-view-mode", "dependency");

    await page.evaluate(() => {
      (window as unknown as { __failViewportReads?: boolean }).__failViewportReads = false;
    });
    await recoveryAction.click();
    await expect(notice).toHaveCount(0);
    await expect(canvas).toHaveAttribute("data-view-mode", "study-path");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 5. Command palette empty state provides an actionable "Clear search" recovery button
    await page.keyboard.press("/");
    const input = page.getByTestId("command-palette-input");
    await input.fill("zzzz-no-matching-problem");
    const emptyState = page.getByTestId("command-palette-empty");
    await expect(emptyState).toBeVisible();

    const clearSearchButton = page.getByTestId("command-palette-empty-clear");
    await expect(clearSearchButton).toBeVisible();
    await clearSearchButton.click();
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(emptyState).toHaveCount(0);
    await page.keyboard.press("Escape");

    expect(runtimeErrors).toEqual([]);
  });

  test("handles long labels, dense branches, and visible keyboard focus without clipping at 320px and 480px panel limits", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorListeners(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    const shell = page.getByTestId("depth-shell");
    const canvas = page.getByTestId("roadmap-canvas");
    const handle = page.getByTestId("right-panel-resize-handle");
    const panel = page.getByTestId("context-panel-aside");

    await expect(shell).toHaveAttribute("data-preferences-hydrated", "true");
    await expect(shell).toHaveAttribute("data-attempts-hydrated", "true");
    await expect(canvas).toHaveAttribute("data-viewport-hydrated", "true");

    // 1. Check longest subtopic label ("Connectivity and spanning trees") inside 176x52 subtopic node
    await canvas.getByTestId("topic-expand-toggle-topic-24").click();
    const longestSubtopicCard = canvas.getByTestId(
      "subtopic-node-topic-24-connectivity-and-spanning-trees",
    );
    await expect(longestSubtopicCard).toBeVisible();
    const longestSubtopicFits = await longestSubtopicCard.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth + 1 &&
        el.scrollHeight <= el.clientHeight + 1,
    );
    expect(longestSubtopicFits).toBe(true);

    // 2. Check dense 7-subtopic Dynamic Programming branch including long label "Tree, graph and subset states"
    await canvas.getByTestId("topic-expand-toggle-topic-25").click();
    const dpSubtopics = canvas.locator('[data-testid^="subtopic-node-topic-25-"]');
    await expect(dpSubtopics).toHaveCount(7);
    const dpLongSubtopicFits = await canvas
      .getByTestId("subtopic-node-topic-25-tree-graph-and-subset-states")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1,
      );
    expect(dpLongSubtopicFits).toBe(true);

    // 3. Open the longest question title in the curriculum (75 chars: lc-1334) and verify both 320px & 480px panel limits
    await page.keyboard.press("/");
    await page.getByTestId("command-palette-input").fill("1334");
    await page.keyboard.press("Enter");

    const drawer = page.getByTestId("subtopic-question-drawer");
    const longRow = drawer.getByTestId("question-row-lc-1334");
    await expect(drawer).toBeVisible();
    await expect(longRow).toHaveAttribute("data-expanded", "true");
    await expect(longRow).toContainText(
      "Find the City With the Smallest Number of Neighbors at a Threshold Distance",
    );

    // Verify visible keyboard focus ring on resize separator
    await handle.focus();
    await expect(handle).toBeFocused();
    await expect(handle).toHaveCSS("outline-style", "solid");
    await expect(handle).toHaveCSS("outline-color", "rgb(230, 234, 240)");
    await expect(handle).toHaveCSS("outline-width", "2px");

    for (const [key, expectedWidth] of [
      ["Home", "320"],
      ["End", "480"],
    ] as const) {
      await handle.focus();
      await page.keyboard.press(key);
      await expect(panel).toHaveAttribute("data-panel-width", expectedWidth);

      const layoutAudit = await drawer.evaluate((drawerEl) => {
        const drawerRect = drawerEl.getBoundingClientRect();
        const summaryTestIds = [
          "drawer-coverage-summary",
          "drawer-independent-summary",
          "drawer-prior-summary",
        ];
        const summaryCardsFit = summaryTestIds.every((id) => {
          const card = drawerEl.querySelector<HTMLElement>(`[data-testid="${id}"]`);
          return card ? card.scrollWidth <= card.clientWidth + 1 : false;
        });
        const outcomeGrid = drawerEl.querySelector<HTMLElement>(
          '[data-testid="outcome-grid-lc-1334"]',
        );
        const outcomeButtonsFit = outcomeGrid
          ? Array.from(outcomeGrid.querySelectorAll<HTMLElement>("button")).every(
              (btn) => {
                const rect = btn.getBoundingClientRect();
                return (
                  rect.right <= drawerRect.right + 1 &&
                  btn.scrollWidth <= btn.clientWidth + 1
                );
              },
            )
          : false;

        return {
          drawerNoHorizontalOverflow:
            drawerEl.scrollWidth <= drawerEl.clientWidth + 1,
          summaryCardsFit,
          outcomeButtonsFit,
        };
      });

      expect(layoutAudit).toEqual({
        drawerNoHorizontalOverflow: true,
        summaryCardsFit: true,
        outcomeButtonsFit: true,
      });
    }

    // 4. Verify expanded rail (208px) + 480px drawer keeps dense DP branch and Today/Topic panels unclipped
    await page.getByTestId("toggle-left-rail").click();
    await expect(page.getByTestId("primary-nav-rail")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
    await expect(canvas.locator('[data-testid^="subtopic-node-topic-25-"]')).toHaveCount(7);
    const toolbarBoxAtMaxWithExpandedRail = (await canvas
      .getByTestId("roadmap-navigation-controls")
      .boundingBox())!;
    const canvasBoxAtMaxWithExpandedRail = (await canvas.boundingBox())!;
    expect(
      toolbarBoxAtMaxWithExpandedRail.x + toolbarBoxAtMaxWithExpandedRail.width,
    ).toBeLessThanOrEqual(
      canvasBoxAtMaxWithExpandedRail.x + canvasBoxAtMaxWithExpandedRail.width + 1,
    );

    // Close drawer to check TodayPanel at both 480px and 320px limits
    await page.keyboard.press("Escape");
    const todayPanel = page.getByTestId("today-panel");
    await expect(todayPanel).toBeVisible();
    for (const [key, expectedWidth] of [
      ["End", "480"],
      ["Home", "320"],
    ] as const) {
      await handle.focus();
      await page.keyboard.press(key);
      await expect(panel).toHaveAttribute("data-panel-width", expectedWidth);
      const todayFits = await todayPanel.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      );
      expect(todayFits).toBe(true);
    }

    // 5. Verify 52px header stays single-line without vertical overflow
    const headerHeight = Math.round(
      (await page.locator("header").boundingBox())?.height ?? 0,
    );
    expect(headerHeight).toBe(52);

    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);
    expect(runtimeErrors).toEqual([]);
  });
});
