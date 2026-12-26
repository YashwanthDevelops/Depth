import { spawn } from "node:child_process";
import { createServer, type IncomingMessage } from "node:http";
import { createServer as createNetServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test, expect } from "@playwright/test";
import { prepareMigration } from "../../src/lib/storage/migration";
import { MemoryDepthRepository } from "../../src/lib/storage/repository";

test.describe.configure({ mode: "serial" });

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createNetServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Could not allocate free port")));
        return;
      }
      const { port } = address;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function readBody(req: IncomingMessage) {
  req.setEncoding("utf8");
  let body = "";
  for await (const chunk of req) body += chunk;
  return JSON.parse(body);
}

async function startIsolatedCloudServer() {
  let savedPrefs: unknown[] = [];
  let migrations: unknown[] = [];
  let ownerSessionValid = true;

  const auth = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/auth/v1/user") {
      if (req.headers.authorization === "Bearer owner") {
        if (!ownerSessionValid) {
          res.statusCode = 401;
          res.end(JSON.stringify({ message: "Session expired" }));
          return;
        }
        res.end(
          JSON.stringify({
            id: "owner",
          email: "owner@example.org",
            email_confirmed_at: "2026-01-01",
            app_metadata: { provider: "google" },
            identities: [
              {
                provider: "google",
                identity_data: {
                  email: "owner@example.org",
                  email_verified: true,
                },
              },
            ],
          }),
        );
        return;
      }
      res.end(
        JSON.stringify({
          email: "other@example.org",
          email_confirmed_at: "2026-01-01",
          app_metadata: { provider: "google" },
          identities: [
            {
              provider: "google",
              identity_data: {
                email: "other@example.org",
                email_verified: true,
              },
            },
          ],
        }),
      );
      return;
    }
    if (req.url?.startsWith("/auth/v1/logout")) {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_migrations")) {
      if (req.method === "POST") {
        migrations = [await readBody(req)];
      }
      res.end(JSON.stringify(migrations));
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_preferences")) {
      if (req.method === "POST") {
        savedPrefs = [await readBody(req)];
      }
      res.end(JSON.stringify(savedPrefs));
      return;
    }
    res.end("{}");
  });

  await new Promise<void>((resolve) => auth.listen(0, "127.0.0.1", resolve));
  const authAddress = auth.address();
  if (!authAddress || typeof authAddress === "string") {
    auth.close();
    throw new Error("Could not resolve auth port");
  }
  const appPort = await getFreePort();
  const origin = `http://127.0.0.1:${appPort}`;

  const serverScript = `
    import next from "next";
    import { createServer } from "node:http";
    const app = next({ dev: false, hostname: "127.0.0.1", port: ${appPort} });
    await app.prepare();
    createServer(app.getRequestHandler()).listen(${appPort}, "127.0.0.1");
  `;
  const child = spawn(
    process.execPath,
    ["--input-type=module", "-e", serverScript],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DEPTH_ORIGIN: origin,
        SUPABASE_URL: `http://127.0.0.1:${authAddress.port}`,
        DEPTH_OWNER_EMAIL: "owner@example.org",
        SUPABASE_PUBLISHABLE_KEY: "test",
      },
      stdio: "pipe",
    },
  );
  let childLogs = "";
  child.stderr.on("data", (chunk) => {
    childLogs += String(chunk);
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Cloud server exited early (${child.exitCode}): ${childLogs}`);
    }
    const probe = await fetch(`${origin}/manifest.webmanifest`).catch(
      () => null,
    );
    if (probe?.ok) break;
    await delay(200);
  }

  return {
    origin,
    setOwnerSessionValid(valid: boolean) {
      ownerSessionValid = valid;
    },
    setMigrationSnapshot(snapshot: unknown) {
      migrations = [{ snapshot }];
    },
    async close() {
      child.kill();
      await new Promise<void>((resolve) => auth.close(() => resolve()));
    },
  };
}

test("authorized owner restarts offline with local edits, while gate, expiration and sign-out stay locked", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const server = await startIsolatedCloudServer();
  const context = await browser.newContext();
  try {
    let page = await context.newPage();

    // 1. Signed-out visitor sees gate, registers no SW, and cannot open workspace offline.
    await page.goto(server.origin);
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    expect(
      await page.evaluate(() => Boolean(navigator.serviceWorker?.controller)),
    ).toBe(false);

    await context.setOffline(true);
    await page.reload().catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);
    await context.setOffline(false);

    // 2. Non-owner account is denied and cannot open workspace offline.
    await context.addCookies([
      { url: server.origin, name: "depth_session", value: "other" },
    ]);
    await page.goto(server.origin);
    await expect(page.getByText(/Access denied/)).toBeVisible();
    await context.setOffline(true);
    await page.reload().catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);
    await context.setOffline(false);

    // 3. Verified owner loads workspace, warms cloud offline cache, and records study work.
    await context.addCookies([
      { url: server.origin, name: "depth_session", value: "owner" },
    ]);
    await page.goto(server.origin);
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page.waitForFunction(
      () =>
        Boolean(navigator.serviceWorker?.controller) &&
        document.documentElement.dataset.depthCloudOfflineReady === "true",
    );

    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("button", { name: "Mocks" }).click();
    await page.getByTestId("mocks-open-planner").click();
    await page
      .getByTestId("planner-empty")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();

    // 4. Going offline keeps the session unlocked even on focus checks.
    await context.setOffline(true);
    await expect(page.getByTestId("offline-indicator")).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      page.getByText("Could not verify your session. Check your connection."),
    ).toHaveCount(0);
    await expect(page.getByTestId("depth-shell")).toBeVisible();

    // 5. Offline reload (restart) preserves the authorized workspace and local data.
    await page.reload();
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(page.getByTestId("offline-indicator")).toBeVisible();
    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("button", { name: "Planner" })
      .click();
    await expect(page.getByTestId("planner-workspace")).toBeVisible();

    // 6. Cold-opening a fresh tab in the same browser context while offline also succeeds.
    await page.close();
    page = await context.newPage();
    await page.goto(server.origin);
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(page.getByTestId("offline-indicator")).toBeVisible();

    // 7. Reconnecting with an expired session locks immediately and purges offline restart.
    server.setOwnerSessionValid(false);
    await context.setOffline(false);
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    await context.setOffline(true);
    await page.reload().catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);

    // 8. Reauthenticate, verify sign-out also revokes offline restart and back navigation.
    server.setOwnerSessionValid(true);
    await context.setOffline(false);
    await page.goto(server.origin);
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page.waitForFunction(
      () =>
        document.documentElement.dataset.depthCloudOfflineReady === "true",
    );
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByText("Sign in with Google")).toBeVisible();

    await context.setOffline(true);
    await page.goBack().catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);
    await page.goto(server.origin).catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);
  } finally {
    await context.close();
    await server.close();
  }
});

test("authorized owner restarts offline on migrated cloud copy (/?workspace=cloud) via cached /api/workspace/migration", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const server = await startIsolatedCloudServer();
  const repo = new MemoryDepthRepository();
  const at = "2026-04-10T10:00:00.000Z";
  await repo.saveAttempt({
    id: "offline-restart-attempt",
    questionId: "lc-485",
    leetcodeId: 485,
    outcome: "solved_with_help",
    recordedAt: at,
    editedAt: at,
  });
  const snapshot = prepareMigration(await repo.exportAllData());
  server.setMigrationSnapshot(snapshot);

  const context = await browser.newContext();
  try {
    await context.addCookies([
      { url: server.origin, name: "depth_session", value: "owner" },
    ]);
    const page = await context.newPage();
    await page.goto(`${server.origin}/?workspace=cloud`);
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page.waitForFunction(
      () =>
        Boolean(navigator.serviceWorker?.controller) &&
        document.documentElement.dataset.depthCloudOfflineReady === "true",
    );

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await expect(page.getByTestId("offline-indicator")).toBeVisible();

    // Sign out while online and ensure /?workspace=cloud cannot reopen offline.
    await context.setOffline(false);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    await context.setOffline(true);
    await page.goto(`${server.origin}/?workspace=cloud`).catch(() => null);
    await expect(page.getByTestId("depth-shell")).toHaveCount(0);
  } finally {
    await context.close();
    await server.close();
  }
});
