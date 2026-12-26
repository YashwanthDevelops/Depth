import { createServer, type IncomingMessage } from "node:http";
import { test, expect, type Page } from "@playwright/test";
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
