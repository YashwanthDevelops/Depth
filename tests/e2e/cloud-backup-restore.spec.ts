import { spawn } from "node:child_process";
import { createServer, type IncomingMessage } from "node:http";
import { createServer as createNetServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test, expect } from "@playwright/test";
import { createBlankNote } from "../../src/lib/knowledge/knowledge-service";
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

async function startIsolatedCloudServer(initialSnapshot: unknown) {
  let savedPrefs: unknown[] = [];
  const migrations: unknown[] = [{ snapshot: initialSnapshot }];
  let syncRows: Array<{ owner_id: string; revision: number; snapshot: unknown }> = [];

  const auth = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/auth/v1/user") {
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
    if (req.url?.startsWith("/rest/v1/workspace_migrations")) {
      res.end(JSON.stringify(migrations));
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_sync")) {
      if (req.method === "GET") {
        res.end(JSON.stringify(syncRows));
        return;
      }
      if (req.method === "POST") {
        const body = (await readBody(req)) as {
          owner_id: string;
          revision: number;
          snapshot: unknown;
        };
        if (syncRows.length > 0) {
          res.statusCode = 409;
          res.end(JSON.stringify({ message: "Conflict" }));
          return;
        }
        syncRows = [body];
        res.end(JSON.stringify(syncRows));
        return;
      }
      if (req.method === "PATCH") {
        const url = new URL(req.url, "http://127.0.0.1");
        const revParam = url.searchParams.get("revision");
        const expectedRev = revParam?.startsWith("eq.") ? Number(revParam.slice(3)) : -1;
        const body = (await readBody(req)) as { revision: number; snapshot: unknown };
        if (syncRows.length === 0 || syncRows[0].revision !== expectedRev) {
          res.end(JSON.stringify([]));
          return;
        }
        syncRows[0] = {
          owner_id: syncRows[0].owner_id,
          revision: body.revision,
          snapshot: body.snapshot,
        };
        res.end(JSON.stringify(syncRows));
        return;
      }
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
    const probe = await fetch(`${origin}/manifest.webmanifest`).catch(() => null);
    if (probe?.ok) break;
    await delay(200);
  }

  return {
    origin,
    async close() {
      child.kill();
      await new Promise<void>((resolve) => auth.close(() => resolve()));
    },
  };
}

test("round-trips cloud workspace backup into clean environment, rejects damaged/interrupted restores, and blocks stale client overwrites", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const repo = new MemoryDepthRepository();
  const at = "2026-05-01T10:00:00.000Z";
  await repo.saveAttempt({
    id: "cloud-att-1",
    questionId: "lc-485",
    leetcodeId: 485,
    outcome: "confident_and_optimal",
    recordedAt: at,
    editedAt: at,
  });
  await repo.saveNote(
    createBlankNote({
      id: "cloud-note-1",
      title: "Cloud Seed Note",
      markdown: "Initial cloud note",
      nowIso: at,
    }),
  );
  const attText = "Cloud attachment payload";
  await repo.saveAttachment({
    id: "cloud-att-file-1",
    noteId: "cloud-note-1",
    name: "cloud-att.txt",
    mimeType: "text/plain",
    size: attText.length,
    dataUrl: `data:text/plain;base64,${Buffer.from(attText).toString("base64")}`,
    createdAt: at,
  });
  const initialSnapshot = prepareMigration(await repo.exportAllData());
  const server = await startIsolatedCloudServer(initialSnapshot);

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const contextClean = await browser.newContext();
  try {
    for (const ctx of [contextA, contextB, contextClean]) {
      await ctx.addCookies([
        { url: server.origin, name: "depth_session", value: "owner" },
      ]);
    }

    // 1. Device A opens cloud workspace and exports complete ZIP bundle
    const pageA = await contextA.newPage();
    await pageA.goto(`${server.origin}/?workspace=cloud`);
    await expect(pageA.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageA.getByRole("button", { name: "Data & Backups" }).click();
    await expect(pageA.getByTestId("backup-scope-card")).toContainText("Cloud workspace");
    await expect(pageA.getByText("cloud-att.txt", { exact: true })).toBeVisible();

    const zipDownloadPromise = pageA.waitForEvent("download");
    await pageA.getByTestId("export-zip-btn").click();
    const zipDownload = await zipDownloadPromise;
    const zipPath = await zipDownload.path();
    expect(zipPath).toBeTruthy();

    // 2. Device B opens cloud workspace, goes offline, and makes an obsolete local edit
    const pageB = await contextB.newPage();
    await pageB.goto(`${server.origin}/?workspace=cloud`);
    await expect(pageB.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await contextB.setOffline(true);
    await pageB.getByRole("button", { name: "Data & Backups" }).click();
    await pageB.getByTestId("attachment-file-input").setInputFiles({
      name: "stale-offline.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Obsolete offline edit from stale device"),
    });
    await expect(pageB.getByText("stale-offline.txt", { exact: true })).toBeVisible();

    // 3. Device A adds an extra attachment, tests damaged bundle & interrupted restore
    await pageA.getByTestId("attachment-file-input").setInputFiles({
      name: "extra-before-restore.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Must survive failed/interrupted restore"),
    });
    await expect(pageA.getByText("extra-before-restore.txt", { exact: true })).toBeVisible();

    // Damaged bundle rejected without touching prior workspace
    await pageA.getByTestId("restore-file-input").setInputFiles({
      name: "damaged.zip",
      mimeType: "application/zip",
      buffer: Buffer.from("not-a-valid-zip"),
    });
    await expect(pageA.getByTestId("restore-errors")).toBeVisible();
    await expect(pageA.getByText("extra-before-restore.txt", { exact: true })).toBeVisible();

    // Interrupted restore (cloud PUT fails) preserves prior workspace
    await pageA.route("**/api/workspace/sync", async (route) => {
      if (route.request().method() === "PUT") {
        await route.fulfill({ status: 503, body: "" });
      } else {
        await route.continue();
      }
    });
    await pageA.getByTestId("restore-file-input").setInputFiles(zipPath!);
    await expect(pageA.getByTestId("restore-impact")).toBeVisible();
    await expect(pageA.getByTestId("pre-restore-backup-btn")).toBeVisible();
    await pageA.getByTestId("restore-confirm-checkbox").check();
    await pageA.getByTestId("restore-confirm-btn").click();
    await expect(pageA.getByTestId("backup-notice")).toContainText(
      "Restore failed and existing data was preserved",
    );
    await expect(pageA.getByText("extra-before-restore.txt", { exact: true })).toBeVisible();

    // 4. Unblock sync and perform atomic cloud restore
    await pageA.unroute("**/api/workspace/sync");
    await Promise.all([
      pageA.waitForEvent("load"),
      pageA.getByTestId("restore-confirm-btn").click(),
    ]);
    await expect(pageA.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageA.getByRole("button", { name: "Data & Backups" }).click();
    await expect(pageA.getByTestId("restore-verification")).toBeVisible();
    await expect(pageA.getByText("cloud-att.txt", { exact: true })).toBeVisible();
    await expect(pageA.getByText("extra-before-restore.txt", { exact: true })).toHaveCount(0);

    // 5. Clean environment opens cloud workspace and matches restored counts & content
    const pageClean = await contextClean.newPage();
    await pageClean.goto(`${server.origin}/?workspace=cloud`);
    await expect(pageClean.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageClean.getByRole("button", { name: "Data & Backups" }).click();
    await expect(pageClean.getByText("cloud-att.txt", { exact: true })).toBeVisible();
    await expect(pageClean.getByText("extra-before-restore.txt", { exact: true })).toHaveCount(0);

    // 6. Reconnect stale Device B -> adopts restored workspace without replaying stale-offline.txt
    await contextB.setOffline(false);
    await Promise.all([
      pageB.waitForEvent("load"),
      pageB.getByRole("button", { name: /Sync now|Retry sync/ }).click(),
    ]);
    await expect(pageB.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await pageB.getByRole("button", { name: "Data & Backups" }).click();
    await expect(pageB.getByText("cloud-att.txt", { exact: true })).toBeVisible();
    await expect(pageB.getByText("stale-offline.txt", { exact: true })).toHaveCount(0);
  } finally {
    await contextA.close();
    await contextB.close();
    await contextClean.close();
    await server.close();
  }
});
