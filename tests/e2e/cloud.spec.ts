import { createServer, type IncomingMessage } from "node:http";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.describe.configure({ mode: "default" });

const url = "http://127.0.0.1:3151";
async function readBody(req: IncomingMessage) {
  req.setEncoding("utf8");
  let body = "";
  for await (const chunk of req) body += chunk;
  return JSON.parse(body);
}
async function startCloud() {
  let startedAtMs: number | undefined;
  let saved: unknown[] = [];
  const migrations: unknown[] = [];
  const auth = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/auth/v1/user") {
      const email =
        req.headers.authorization === "Bearer owner"
          ? "owner@example.org"
          : "other@example.org";
      res.end(
        JSON.stringify({
          id: "owner",
          email,
          email_confirmed_at: "2026-01-01",
          app_metadata: { provider: "google" },
          identities: [
            {
              provider: "google",
              identity_data: { email, email_verified: true },
            },
          ],
        }),
      );
      return;
    }
    if (req.url === "/rest/v1/rpc/start_mock") {
      const { requested_slot } = await readBody(req);
      startedAtMs ??= Date.now();
      res.end(JSON.stringify(requested_slot.endsWith("-mock-01")
        ? { pairOrder: 1, startedAtMs, durationMinutes: 60 } : null));
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_migrations")) {
      if (req.method === "POST") {
        migrations.push(await readBody(req));
      }
      res.end(JSON.stringify(migrations));
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_preferences")) {
      if (req.method === "POST") {
        saved = [await readBody(req)];
      }
      res.end(JSON.stringify(saved));
      return;
    }
    res.end("{}");
  });
  await new Promise<void>((resolve) => auth.listen(3152, "127.0.0.1", resolve));
  return auth;
}
test("private mock retries, reload and partial release", async ({browser}) => {
  test.setTimeout(60000);
  const auth = await startCloud();
  const first = await browser.newContext();
  try {
    await first.addCookies([{url, name:"depth_session", value:"owner"}]);
    const mock = await first.newPage();
    await mock.goto(url);
    const nav = mock.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("button", { name: "Mocks" }).click();
    await mock.getByTestId("mocks-open-planner").click();
    await mock
      .getByTestId("planner-empty")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(mock.getByTestId("planner-workspace")).toBeVisible();
    await nav.getByRole("button", { name: "Mocks" }).click();
    await expect(mock.locator("body")).not.toContainText("fiction-0");
    await first.setOffline(true);
    await mock.getByTestId("mock-start-01").click();
    await expect(mock.getByTestId("mocks-start-error")).toContainText("online");
    await first.setOffline(false);
    const start = mock.waitForRequest(r => r.url().endsWith("/api/workspace/mock"));
    await mock.getByTestId("mock-start-01").click();
    const request = await start;
    const retry = await first.request.post(request.url(), { headers: { Origin: url }, data: request.postDataJSON() });
    expect(await retry.json()).toEqual(await (await request.response())!.json());
    await expect(mock.getByTestId("mock-active-question-prompt")).toContainText("fiction-0");
    await mock.getByTestId("mock-active-work-input").fill("Fictional answer");
    await mock.reload();
    await expect(mock.getByTestId("mock-active-work-input")).toHaveValue("Fictional answer");
    await mock.getByTestId("mock-submit-button").click();
    await mock.getByTestId("mock-submit-confirm").click();
    await mock.getByTestId("mock-assessment-start").click();
    await expect(mock.locator("body")).not.toContainText("fiction-1");
    await mock.getByTestId("mock-assess-q-1-outcome-could_not_solve").click();
    await mock.getByTestId("mock-assessment-save").click();
    await nav.getByRole("button", { name: "Revision" }).click();
    await mock.getByTestId("revision-tab-all").click();
    await expect(mock.getByTestId("mock-review-item-mock-01-a")).toBeVisible();
    await expect(mock.getByTestId("mock-review-item-mock-01-b")).toHaveCount(0);
    await nav.getByRole("button", { name: "Mocks" }).click();
    await expect(mock.getByTestId("mock-history-entry-01")).toBeVisible();
  } finally {
    await first.close();
    auth.close();
  }
});

test("owner reopens a cloud landing page in a clean browser and signs out", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const auth = await startCloud();
  const first = await browser.newContext(),
    second = await browser.newContext();
  try {
    const page = await first.newPage();
    await page.goto(url);
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    await first.addCookies([{ url, name: "depth_session", value: "other" }]);
    await page.reload();
    await expect(page.getByText(/Access denied/)).toBeVisible();
    expect(
      (
        await first.request.put(url + "/api/workspace", {
          data: JSON.stringify("planner"),
          headers: { Origin: url },
        })
      ).status(),
    ).toBe(403);
    for (const context of [first, second])
      await context.addCookies([
        { url, name: "depth_session", value: "owner" },
      ]);
    await page.reload();
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page.route(
      "**/api/workspace",
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.getByRole("button", { name: "Retry session check" }).click();
    await expect(page.getByLabel("Cloud landing page")).toBeVisible();
    const saving = page.waitForResponse((r) => r.request().method() === "PUT");
    await page.getByLabel("Cloud landing page").selectOption("problems");
    expect((await saving).status()).toBe(204);
    await expect(page.getByText("Saved to cloud")).toBeVisible();
    const mock = await first.newPage();
    await mock.goto(url);
    const nav = mock.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("button", { name: "Mocks" }).click();
    await mock.getByTestId("mocks-open-planner").click();
    await mock
      .getByTestId("planner-empty")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(mock.getByTestId("planner-workspace")).toBeVisible();
    await nav.getByRole("button", { name: "Mocks" }).click();
    await mock.getByTestId("mock-start-01").click();
    await expect(mock.getByTestId("mock-runner")).toBeVisible();
    await expect(mock.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(mock.getByText("Sign in with Google")).toBeVisible();
    await expect(mock.getByTestId("mock-runner")).toHaveCount(0);
    const reopened = await second.newPage();
    await reopened.goto(url);
    await expect(
      reopened.getByTestId("practice-curriculum-view"),
    ).toBeVisible();
    await reopened.goto(url + "/?again");
    await expect(reopened.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await reopened.route(
      "**/api/workspace",
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
    await reopened.getByRole("button", { name: "Sign out" }).click();
    await reopened.getByRole("button", { name: "Retry sign-out" }).click();
    await expect(reopened.getByText("Sign in with Google")).toBeVisible();
    await reopened.goBack();
    await expect(reopened.getByText("Sign in with Google")).toBeVisible();
    await expect(reopened.getByTestId("depth-shell")).toHaveCount(0);
    expect((await second.request.get(url + "/api/workspace")).status()).toBe(
      401,
    );
  } finally {
    await first.close();
    await second.close();
    auth.close();
  }
});

async function evidence(page: Page) {
  await expect(page.getByTestId("depth-shell")).toHaveAttribute(
    "data-attempts-hydrated",
    "true",
  );
  const today = await page.getByTestId("today-planner-preview").innerText();
  await page.keyboard.press("r");
  await page.getByTestId("revision-tab-upcoming").click();
  const due = await page
    .getByTestId("revision-row-lc-485")
    .getAttribute("data-due-date");
  expect(due).toBeTruthy();
  await page.getByRole("button", { name: "Analytics", exact: true }).click();
  const coverage = await page.getByTestId("analytics-kpi-coverage").innerText();
  expect(coverage).toContain("1/");
  await page.getByRole("button", { name: "Data & Backups" }).click();
  const download = page.waitForEvent("download");
  await page.getByTestId("export-json-btn").click();
  const { data, counts } = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  expect(data.attempts[0].editedAt).toBeTruthy();
  expect(data.attachments[0].noteId).toBe(data.notes[0].id);
  return {
    today,
    due,
    coverage,
    counts,
    tasks: data.plannerState.activeCycle.tasks,
    attempt: data.attempts[0],
    note: data.notes[0],
    attachment: data.attachments[0],
  };
}

test("interrupted migration retries twice and reopens equivalent learning history", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const auth = await startCloud();
  const source = await browser.newPage(),
    clean = await browser.newPage();
  try {
    for (const page of [source, clean]) {
      await page
        .context()
        .addCookies([{ url, name: "depth_session", value: "owner" }]);
      await page.clock.setFixedTime(Date.parse("2026-04-10T10:00:00+05:30"));
    }
    await source.goto(url);
    await source
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Mocks" })
      .click();
    await source.getByTestId("mocks-open-planner").click();
    await source
      .getByTestId("planner-empty")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(source.getByTestId("planner-workspace")).toBeVisible();
    await source.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open("depth-prototype-db");
          req.onsuccess = () => {
            const tx = req.result.transaction(
              ["attempts", "notes", "attachments"],
              "readwrite",
            );
            const at = new Date().toISOString();
            tx.objectStore("attempts").put({
              id: "a",
              questionId: "lc-485",
              leetcodeId: 485,
              outcome: "solved_with_help",
              recordedAt: at,
              editedAt: at,
            });
            tx.objectStore("notes").put({
              id: "n",
              scope: "question",
              questionId: "lc-485",
              title: "Example",
              markdown: "Linked note",
              favorite: false,
              tags: [],
              folderId: null,
              enabledSections: ["intuition"],
              sections: {},
              approaches: [],
              revision: 1,
              createdAt: at,
              updatedAt: at,
              attemptContext: { attemptId: "a" },
            });
            tx.objectStore("attachments").put({
              id: "f",
              noteId: "n",
              name: "example.txt",
              dataUrl: "data:text/plain;base64,SGk=",
              size: 2,
              mimeType: "text/plain",
              createdAt: at,
            });
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject();
          };
        }),
    );
    await source.reload();
    const before = await evidence(source);
    const damaged = async (insert: boolean) =>
      source.evaluate(
        (insert) =>
          new Promise<void>((resolve, reject) => {
            const request = indexedDB.open("depth-prototype-db");
            request.onsuccess = () => {
              const tx = request.result.transaction("attachments", "readwrite");
              const store = tx.objectStore("attachments");
              if (insert) store.put({ id: "damaged", dataUrl: "" });
              else store.delete("damaged");
              tx.oncomplete = () => {
                request.result.close();
                resolve();
              };
              tx.onabort = () => reject();
            };
          }),
        insert,
      );
    await damaged(true);
    await source.getByRole("button", { name: "Migrate history" }).click();
    await expect(
      source.getByText(/Could not verify both workspaces/),
    ).toBeVisible();
    await expect(
      source.getByRole("button", { name: "Confirm transfer" }),
    ).toHaveCount(0);
    await source
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .click();
    await damaged(false);
    await source.getByRole("button", { name: "Migrate history" }).click();
    const confirm = source.getByRole("button", { name: "Confirm transfer" });
    await expect(confirm).toBeEnabled();
    expect(
      await (await source.request.get(url + "/api/workspace/migration")).json(),
    ).toBeNull();
    let interrupts = 2;
    await source.route("**/api/workspace/migration", async (route) => {
      if (route.request().method() === "PUT" && interrupts-- > 0) {
        expect((await route.fetch()).status()).toBe(200);
        await route.abort();
      } else await route.continue();
    });
    await confirm.click();
    for (let i = 0; i < 2; i++)
      await source.getByRole("button", { name: "Retry transfer" }).click();
    await expect(source.getByText("Transfer verified")).toBeVisible();
    await clean.goto(url);
    await clean.getByRole("button", { name: "Migrate history" }).click();
    await expect(clean.getByText(/Cloud history differs/)).toBeVisible();
    await clean.getByRole("link", { name: "Open cloud history" }).click();
    expect(await evidence(clean)).toEqual(before);
    await source.reload();
    expect(await evidence(source)).toEqual(before);
  } finally {
    await source.close();
    await clean.close();
    auth.close();
  }
});

interface SyncState {
  owner: string;
  revision: number;
  snapshot: unknown;
}

async function verifyConverged(page: Page) {
  await expect(page.getByTestId("depth-shell")).toHaveAttribute(
    "data-attempts-hydrated",
    "true",
  );
  await expect(page.getByText(/Last synced/)).toBeVisible();
  await expect(page.getByText(/Pending changes/)).toHaveCount(0);
  await expect(page.getByTestId("today-panel")).toContainText("10:00 active");

  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: "Knowledge Base" }).click();
  await expect(page.getByTestId("knowledge-note-item")).toHaveCount(1);
  await page
    .getByTestId("knowledge-note-item")
    .filter({ hasText: "Shared study note" })
    .click();
  await page.getByTestId("editor-mode-markdown").click();
  await expect(page.getByTestId("markdown-textarea")).toHaveValue(
    "Offline edit from Device A",
  );

  await nav.getByRole("button", { name: "Analytics", exact: true }).click();
  await expect(page.getByTestId("analytics-kpi-coverage")).toContainText("1/");

  await nav.getByRole("button", { name: "Data & Backups" }).click();
  const download = page.waitForEvent("download");
  await page.getByTestId("export-json-btn").click();
  const { data } = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  expect(data.attempts).toHaveLength(1);
  expect(data.attempts[0].questionId).toBe("lc-485");
  expect(data.notes).toHaveLength(1);
  expect(data.notes[0].markdown).toBe("Offline edit from Device A");

  const sessions = [
    ...data.sessions.history,
    ...(data.sessions.active ? [data.sessions.active] : []),
  ];
  const totalActiveMs = sessions.reduce(
    (
      sum: number,
      session: {
        intervals: Array<{
          kind: string;
          start: number;
          end?: number;
          credit?: number;
        }>;
      },
    ) =>
      sum +
      session.intervals
        .filter((part) => part.kind !== "break")
        .reduce(
          (acc, part) =>
            acc + (part.credit ?? Math.max(0, (part.end ?? 0) - part.start)),
          0,
        ),
    0,
  );
  expect(totalActiveMs).toBe(10 * 60_000);
}

test("two devices sync, survive offline restart, resolve conflict and converge with one attempt and one time total", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const auth = await startCloud();
  const deviceA = await browser.newContext();
  const deviceB = await browser.newContext();
  let cloudSync: SyncState | null = null;
  let deviceAOffline = false;

  const installSyncRoute = async (
    context: BrowserContext,
    isOffline: () => boolean,
  ) => {
    await context.route("**/api/workspace/sync", async (route) => {
      if (isOffline()) {
        await route.abort("internetdisconnected");
        return;
      }
      const req = route.request();
      if (req.method() === "GET") {
        if (!cloudSync) {
          const migrationRes = await context.request.get(
            url + "/api/workspace/migration",
          );
          const snapshot = await migrationRes.json();
          if (snapshot) {
            cloudSync = { owner: "owner", revision: 0, snapshot };
          }
        }
        if (!cloudSync) {
          await route.fulfill({ status: 404, body: "null" });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(cloudSync),
        });
        return;
      }
      if (req.method() === "PUT") {
        const body = req.postDataJSON() as SyncState;
        if (!cloudSync) {
          const migrationRes = await context.request.get(
            url + "/api/workspace/migration",
          );
          const snapshot = await migrationRes.json();
          if (snapshot) {
            cloudSync = { owner: "owner", revision: 0, snapshot };
          }
        }
        if (
          !cloudSync ||
          body.owner !== cloudSync.owner ||
          body.revision !== cloudSync.revision
        ) {
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify(cloudSync),
          });
          return;
        }
        cloudSync = {
          owner: body.owner,
          revision: cloudSync.revision + 1,
          snapshot: body.snapshot,
        };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(cloudSync),
        });
        return;
      }
      await route.continue();
    });
  };

  try {
    for (const context of [deviceA, deviceB]) {
      await context.addCookies([
        { url, name: "depth_session", value: "owner" },
      ]);
    }
    await installSyncRoute(deviceA, () => deviceAOffline);
    await installSyncRoute(deviceB, () => false);

    const pageA = await deviceA.newPage();
    const pageB = await deviceB.newPage();
    const start = Date.parse("2026-04-10T10:00:00+05:30");
    await pageA.clock.setFixedTime(start);
    await pageB.clock.setFixedTime(start);

    // 1. Seed a shared note on Device A, migrate it to cloud, and open cloud copy on both devices.
    await pageA.goto(url);
    await expect(pageA.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageA
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Knowledge Base" })
      .click();
    await pageA.getByTestId("quick-capture-input").fill("Shared study note");
    await pageA.getByRole("button", { name: "Capture note" }).click();
    await expect(pageA.getByTestId("note-title-input")).toHaveValue(
      "Shared study note",
    );
    await pageA.getByTestId("editor-mode-markdown").click();
    await pageA.getByTestId("markdown-textarea").fill("Initial cloud note");
    await pageA.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageA.getByText("Saved", { exact: true })).toBeVisible();

    await pageA.getByRole("button", { name: "Migrate history" }).click();
    await pageA.getByRole("button", { name: "Confirm transfer" }).click();
    await expect(pageA.getByText("Transfer verified")).toBeVisible();
    const migrated = await (
      await deviceA.request.get(url + "/api/workspace/migration")
    ).json();
    cloudSync = { owner: "owner", revision: 0, snapshot: migrated };

    await pageA.getByRole("link", { name: "Open cloud history" }).click();
    await expect(pageA.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(pageA.getByRole("button", { name: "Sync now" })).toBeVisible();
    await expect(pageA.getByText(/Last synced/)).toBeVisible();
    await pageA.waitForFunction(() => !!navigator.serviceWorker.controller);

    await pageB.goto(url);
    await expect(pageB.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageB.getByRole("button", { name: "Migrate history" }).click();
    await expect(pageB.getByText(/Cloud history differs/)).toBeVisible();
    await pageB.getByRole("link", { name: "Open cloud history" }).click();
    await expect(pageB.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(pageB.getByRole("button", { name: "Sync now" })).toBeVisible();
    await expect(pageB.getByText(/Last synced/)).toBeVisible();

    // 2. Device A goes offline and edits the shared note.
    deviceAOffline = true;
    await deviceA.setOffline(true);

    await pageA
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Knowledge Base" })
      .click();
    await pageA
      .getByTestId("knowledge-note-item")
      .filter({ hasText: "Shared study note" })
      .click();
    await pageA.getByTestId("editor-mode-markdown").click();
    await pageA
      .getByTestId("markdown-textarea")
      .fill("Offline edit from Device A");
    await pageA.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageA.getByText("Saved", { exact: true })).toBeVisible();
    await expect(pageA.getByText(/Pending changes/)).toBeVisible({
      timeout: 10000,
    });

    // 3. Meanwhile Device B edits the same note online and syncs it to cloud.
    await pageB
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Knowledge Base" })
      .click();
    await pageB
      .getByTestId("knowledge-note-item")
      .filter({ hasText: "Shared study note" })
      .click();
    await pageB.getByTestId("editor-mode-markdown").click();
    await pageB
      .getByTestId("markdown-textarea")
      .fill("Online edit from Device B");
    await pageB.getByRole("button", { name: "Save", exact: true }).click();
    await expect(pageB.getByText("Saved", { exact: true })).toBeVisible();
    await pageB.getByRole("button", { name: "Sync now" }).click();
    await expect
      .poll(
        () =>
          (
            cloudSync?.snapshot as
              | { data?: { notes?: Array<{ markdown?: string }> } }
              | undefined
          )?.data?.notes?.[0]?.markdown,
        { timeout: 10000 },
      )
      .toBe("Online edit from Device B");
    await expect(pageB.getByText(/Pending changes/)).toHaveCount(0);
    await expect(pageB.getByText(/Last synced/)).toBeVisible();

    // 4. Device A records an attempt with 10:00 active time offline, then restarts offline.
    await pageA.getByRole("button", { name: "Start session" }).click();
    await pageA.getByRole("button", { name: "Quick Start" }).click();
    const solveDialog = pageA.getByRole("dialog", {
      name: "Practice workspace",
    });
    await expect(solveDialog).toContainText("LC 485");
    await pageA.getByRole("button", { name: "Start timer" }).click();
    await expect(
      pageA.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await pageA.clock.setFixedTime(start + 10 * 60_000);
    await pageA.getByRole("button", { name: "Solved with help", exact: true }).click();
    await pageA.getByRole("button", { name: "End session", exact: true }).click();
    await expect(solveDialog).toContainText("10:00 active");
    await expect(solveDialog).toContainText("1 recorded");
    await pageA.getByRole("button", { name: "Back to workspace" }).click();
    await expect(pageA.getByText(/Pending changes/)).toBeVisible({
      timeout: 10000,
    });

    await pageA.reload();
    await expect(pageA.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(pageA.getByText(/Pending changes/)).toBeVisible({
      timeout: 10000,
    });
    await expect(pageA.getByTestId("today-panel")).toContainText("10:00 active");

    // 5. Device A reconnects, hits stale 409 conflict, shows both options, and resolves.
    deviceAOffline = false;
    await deviceA.setOffline(false);

    const conflicts = pageA.getByRole("region", { name: "Resolve conflicts" });
    const keepThisDevice = conflicts.getByRole("button", {
      name: "Keep this device",
    });
    const useCloud = conflicts.getByRole("button", { name: "Use cloud" });
    await expect(keepThisDevice).toBeVisible({ timeout: 10000 });
    await expect(useCloud).toBeVisible();
    for (const summary of await conflicts
      .locator("summary", { hasText: /^(This device|Cloud)/ })
      .all()) {
      await summary.click();
    }
    await expect(conflicts).toContainText("Offline edit from Device A");
    await expect(conflicts).toContainText("Online edit from Device B");

    const revisionBeforeResolve = cloudSync?.revision ?? 0;
    const deviceBReloaded = pageB.waitForEvent("load", { timeout: 15000 });
    await keepThisDevice.click();
    await expect
      .poll(() => cloudSync?.revision ?? 0, { timeout: 10000 })
      .toBeGreaterThan(revisionBeforeResolve);
    await expect(pageA.getByText(/Pending changes/)).toHaveCount(0);
    await expect(pageA.getByText(/Last synced/)).toBeVisible();

    const resolvedRevision = cloudSync!.revision;

    // 6. Device B picks up the resolved state via 5s auto-sync and applies it via reload.
    await pageB.waitForResponse(
      async (r) => {
        if (
          !r.url().includes("/api/workspace/sync") ||
          r.request().method() !== "GET" ||
          r.status() !== 200
        ) {
          return false;
        }
        const body = (await r.json().catch(() => null)) as SyncState | null;
        return (body?.revision ?? -1) >= resolvedRevision;
      },
      { timeout: 10000 },
    );
    await deviceBReloaded;

    await verifyConverged(pageA);
    await verifyConverged(pageB);
  } finally {
    await deviceA.close();
    await deviceB.close();
    auth.close();
  }
});
