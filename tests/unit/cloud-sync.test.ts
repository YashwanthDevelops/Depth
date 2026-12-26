import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { GET, PUT } from "@/app/api/workspace/sync/route";
import { prepareMigration } from "@/lib/storage/migration";
import { MemoryDepthRepository } from "@/lib/storage/repository";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("sync reads and writes reject missing, expired, unverified, and non-owner sessions", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");

  for (const [token, id, email, verified, expectedStatus] of [
    ["", "", "", false, 401],
    ["expired", "", "", false, 401],
    ["other", "owner-2", "other@example.org", true, 403],
    ["unverified", "owner-1", "owner@example.org", false, 403],
    ["missing-id", "", "owner@example.org", true, 503],
  ] as const) {
    vi.stubGlobal("fetch", async () =>
      Response.json(
        {
          ...(id ? { id } : {}),
          email,
          email_confirmed_at: "2026-01-01",
          app_metadata: { provider: "google" },
          identities: [
            {
              provider: "google",
              identity_data: { email, email_verified: verified },
            },
          ],
        },
        { status: token === "expired" ? 401 : 200 },
      ),
    );
    for (const method of ["GET", "PUT"] as const) {
      const request = new NextRequest("https://depth.example/api/workspace/sync", {
        method,
        headers: {
          cookie: "depth_session=" + token,
          origin: "https://depth.example",
        },
        body:
          method === "PUT"
            ? JSON.stringify({ owner: id || "owner-1", revision: 0, snapshot: null })
            : undefined,
      });
      expect((await (method === "GET" ? GET : PUT)(request)).status).toBe(
        expectedStatus,
      );
    }
  }
});

test("GET returns revision 0 from null or immutable migration, then reads workspace_sync", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");

  const ownerId = "00000000-0000-0000-0000-000000000001";
  const repo = new MemoryDepthRepository();
  await repo.saveAttempt({
    id: "a1",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "confident_and_optimal",
    recordedAt: "2026-12-20T10:00:00.000Z",
  });
  const migrated = prepareMigration(await repo.exportAllData());
  const synced = prepareMigration(
    await new MemoryDepthRepository().exportAllData(),
  );

  let migrationRows: unknown[] = [];
  let syncRows: unknown[] = [];

  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (new Headers(init?.headers).get("authorization") !== "Bearer owner") {
      return new Response(null, { status: 401 });
    }
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({
        id: ownerId,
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
      });
    }
    if (url.includes("/rest/v1/workspace_migrations")) {
      return Response.json(migrationRows);
    }
    if (url.includes("/rest/v1/workspace_sync")) {
      return Response.json(syncRows);
    }
    return new Response(null, { status: 404 });
  });

  const getRequest = () =>
    new NextRequest("https://depth.example/api/workspace/sync", {
      method: "GET",
      headers: { cookie: "depth_session=owner" },
    });

  // 1. Neither workspace_sync nor workspace_migrations has a row
  const emptyRes = await GET(getRequest());
  expect(emptyRes.status).toBe(200);
  expect(emptyRes.headers.get("cache-control")).toBe("private, no-store");
  expect(await emptyRes.json()).toEqual({
    owner: ownerId,
    revision: 0,
    snapshot: null,
  });

  // 2. Immutable migration exists -> revision 0 with migration snapshot
  migrationRows = [{ snapshot: migrated }];
  const migratedRes = await GET(getRequest());
  expect(migratedRes.status).toBe(200);
  expect(await migratedRes.json()).toEqual({
    owner: ownerId,
    revision: 0,
    snapshot: migrated,
  });

  // 3. Synced row exists -> workspace_sync takes precedence over immutable migration
  syncRows = [{ owner_id: ownerId, revision: 3, snapshot: synced }];
  const syncedRes = await GET(getRequest());
  expect(syncedRes.status).toBe(200);
  expect(await syncedRes.json()).toEqual({
    owner: ownerId,
    revision: 3,
    snapshot: synced,
  });
});

test("PUT validates origin/payload/account, performs atomic compare-and-swap, and returns 409 on stale retry", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");

  const ownerId = "00000000-0000-0000-0000-000000000001";
  const repo1 = new MemoryDepthRepository();
  await repo1.saveAttempt({
    id: "a1",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "confident_and_optimal",
    recordedAt: "2026-12-20T10:00:00.000Z",
  });
  const initialMigration = prepareMigration(await repo1.exportAllData());

  const repo2 = new MemoryDepthRepository();
  await repo2.saveAttempt({
    id: "a1",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "confident_and_optimal",
    recordedAt: "2026-12-20T10:00:00.000Z",
  });
  await repo2.saveAttempt({
    id: "a2",
    questionId: "lc-217",
    leetcodeId: 217,
    outcome: "solved_with_help",
    recordedAt: "2026-12-21T10:00:00.000Z",
  });
  const snap1 = prepareMigration(await repo2.exportAllData());

  const snap2 = structuredClone(snap1);
  snap2.data.sessions.settings.minutes += 5;

  const migrationTable = [{ snapshot: initialMigration }];
  const syncTable = new Map<
    string,
    { owner_id: string; revision: number; snapshot: unknown }
  >();

  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (new Headers(init?.headers).get("authorization") !== "Bearer owner") {
      return new Response(null, { status: 401 });
    }
    const url = new URL(input);
    if (url.pathname.endsWith("/auth/v1/user")) {
      return Response.json({
        id: ownerId,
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
      });
    }
    if (url.pathname.endsWith("/rest/v1/workspace_migrations")) {
      if (init?.method && init.method !== "GET") {
        throw new Error("Immutable migration must never be written");
      }
      return Response.json(migrationTable);
    }
    if (url.pathname.endsWith("/rest/v1/workspace_sync")) {
      const method = init?.method ?? "GET";
      if (method === "GET") {
        const eqOwner = url.searchParams.get("owner_id")?.replace(/^eq\./, "");
        const row = eqOwner ? syncTable.get(eqOwner) : undefined;
        return Response.json(row ? [row] : []);
      }
      if (method === "POST") {
        const body = JSON.parse(String(init?.body));
        if (syncTable.has(body.owner_id)) {
          return Response.json(
            { code: "23505", message: "duplicate key" },
            { status: 409 },
          );
        }
        const row = {
          owner_id: body.owner_id,
          revision: body.revision,
          snapshot: body.snapshot,
        };
        syncTable.set(body.owner_id, row);
        return Response.json([row], { status: 201 });
      }
      if (method === "PATCH") {
        const eqOwner = url.searchParams.get("owner_id")?.replace(/^eq\./, "");
        const eqRevision = Number(
          url.searchParams.get("revision")?.replace(/^eq\./, ""),
        );
        const body = JSON.parse(String(init?.body));
        const existing = eqOwner ? syncTable.get(eqOwner) : undefined;
        if (!existing || existing.revision !== eqRevision) {
          return Response.json([]);
        }
        const updated = {
          owner_id: existing.owner_id,
          revision: body.revision,
          snapshot: body.snapshot,
        };
        syncTable.set(existing.owner_id, updated);
        return Response.json([updated]);
      }
    }
    return new Response(null, { status: 404 });
  });

  const put = (
    body: unknown,
    origin: string | null = "https://depth.example",
  ) => {
    const headers: Record<string, string> = { cookie: "depth_session=owner" };
    if (origin !== null) headers.origin = origin;
    return PUT(
      new NextRequest("https://depth.example/api/workspace/sync", {
        method: "PUT",
        headers,
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  };

  // Origin check
  expect((await put({ owner: ownerId, revision: 0, snapshot: snap1 }, null)).status).toBe(403);
  expect(
    (await put({ owner: ownerId, revision: 0, snapshot: snap1 }, "https://evil.example")).status,
  ).toBe(403);

  // Wrong account rejected with 403
  expect(
    (
      await put({
        owner: "00000000-0000-0000-0000-000000000002",
        revision: 0,
        snapshot: snap1,
      })
    ).status,
  ).toBe(403);

  // Malformed requests rejected with 400
  expect((await put("not-json")).status).toBe(400);
  expect((await put(null)).status).toBe(400);
  expect((await put({ owner: "", revision: 0, snapshot: snap1 })).status).toBe(400);
  expect((await put({ owner: ownerId, revision: -1, snapshot: snap1 })).status).toBe(400);
  expect((await put({ owner: ownerId, revision: 1.5, snapshot: snap1 })).status).toBe(400);
  expect((await put({ owner: ownerId, revision: "0", snapshot: snap1 })).status).toBe(400);
  expect((await put({ owner: ownerId, revision: 0, snapshot: null })).status).toBe(400);
  expect(
    (
      await put({
        owner: ownerId,
        revision: 0,
        snapshot: { ...snap1, schemaVersion: 99 },
      })
    ).status,
  ).toBe(400);

  // Writing revision 1 before any row exists returns 409 stale
  expect((await put({ owner: ownerId, revision: 1, snapshot: snap1 })).status).toBe(409);

  // Initial GET reads immutable migration at revision 0
  const getReq = () =>
    new NextRequest("https://depth.example/api/workspace/sync", {
      method: "GET",
      headers: { cookie: "depth_session=owner" },
    });
  expect(await (await GET(getReq())).json()).toEqual({
    owner: ownerId,
    revision: 0,
    snapshot: initialMigration,
  });

  // Initial PUT at revision 0 commits revision 1 and leaves immutable migration untouched
  const firstPut = await put({ owner: ownerId, revision: 0, snapshot: snap1 });
  expect(firstPut.status).toBe(200);
  expect(firstPut.headers.get("cache-control")).toBe("private, no-store");
  expect(await firstPut.json()).toEqual({
    owner: ownerId,
    revision: 1,
    snapshot: snap1,
  });
  expect(migrationTable[0].snapshot).toEqual(initialMigration);

  // Retrying the same revision 0 PUT after commit returns 409 stale without clobbering
  const staleRetry = await put({ owner: ownerId, revision: 0, snapshot: snap1 });
  expect(staleRetry.status).toBe(409);

  // Next PUT at revision 1 commits revision 2
  const secondPut = await put({ owner: ownerId, revision: 1, snapshot: snap2 });
  expect(secondPut.status).toBe(200);
  expect(await secondPut.json()).toEqual({
    owner: ownerId,
    revision: 2,
    snapshot: snap2,
  });

  // Concurrent stale PUT at revision 1 returns 409 and preserves revision 2
  expect((await put({ owner: ownerId, revision: 1, snapshot: snap1 })).status).toBe(409);
  expect(await (await GET(getReq())).json()).toEqual({
    owner: ownerId,
    revision: 2,
    snapshot: snap2,
  });
});

test("PUT surfaces 503 when Supabase REST fails unexpectedly", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");

  const ownerId = "00000000-0000-0000-0000-000000000001";
  const snapshot = prepareMigration(
    await new MemoryDepthRepository().exportAllData(),
  );

  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({
        id: ownerId,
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
      });
    }
    return new Response(null, { status: 500 });
  });

  const res = await PUT(
    new NextRequest("https://depth.example/api/workspace/sync", {
      method: "PUT",
      headers: {
        cookie: "depth_session=owner",
        origin: "https://depth.example",
      },
      body: JSON.stringify({ owner: ownerId, revision: 0, snapshot }),
    }),
  );
  expect(res.status).toBe(503);
});

test("concurrent PUTs at the same revision allow only one winner and return 409 to the loser", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");

  const ownerId = "00000000-0000-0000-0000-000000000001";
  const snapA = prepareMigration(
    await new MemoryDepthRepository().exportAllData(),
  );
  const snapB = structuredClone(snapA);
  snapB.data.sessions.settings.minutes += 10;

  let currentRow: { owner_id: string; revision: number; snapshot: unknown } | null =
    null;

  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/auth/v1/user")) {
      return Response.json({
        id: ownerId,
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
      });
    }
    if (url.pathname.endsWith("/rest/v1/workspace_sync")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        if (currentRow) return Response.json({ code: "23505" }, { status: 409 });
        currentRow = {
          owner_id: body.owner_id,
          revision: body.revision,
          snapshot: body.snapshot,
        };
        return Response.json([currentRow], { status: 201 });
      }
      if (init?.method === "PATCH") {
        const eqRevision = Number(
          url.searchParams.get("revision")?.replace(/^eq\./, ""),
        );
        const body = JSON.parse(String(init.body));
        if (!currentRow || currentRow.revision !== eqRevision) {
          return Response.json([]);
        }
        currentRow = {
          owner_id: currentRow.owner_id,
          revision: body.revision,
          snapshot: body.snapshot,
        };
        return Response.json([currentRow]);
      }
    }
    return new Response(null, { status: 404 });
  });

  const makePut = (revision: number, snapshot: unknown) =>
    PUT(
      new NextRequest("https://depth.example/api/workspace/sync", {
        method: "PUT",
        headers: {
          cookie: "depth_session=owner",
          origin: "https://depth.example",
        },
        body: JSON.stringify({ owner: ownerId, revision, snapshot }),
      }),
    );

  const firstRace = await Promise.all([
    makePut(0, snapA),
    makePut(0, snapB),
  ]);
  expect(firstRace.map((r) => r.status).sort()).toEqual([200, 409]);

  const secondRace = await Promise.all([
    makePut(1, snapA),
    makePut(1, snapB),
  ]);
  expect(secondRace.map((r) => r.status).sort()).toEqual([200, 409]);
});

test("migration GET exposes X-Depth-Owner only when verified user id is present while ownerStatus allows missing id", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");

  const { ownerStatus } = await import("@/lib/cloud");
  const migration = await import("@/app/api/workspace/migration/route");

  let userId: string | undefined;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({
        ...(userId !== undefined ? { id: userId } : {}),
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
      });
    }
    return Response.json([]);
  });

  const makeGet = () =>
    new NextRequest("https://depth.example/api/workspace/migration", {
      method: "GET",
      headers: { cookie: "depth_session=owner" },
    });

  // Missing user.id: ownerStatus still returns 200, migration GET omits X-Depth-Owner, sync rejects with 503
  expect(await ownerStatus("owner")).toBe(200);
  const withoutId = await migration.GET(makeGet());
  expect(withoutId.status).toBe(200);
  expect(withoutId.headers.get("x-depth-owner")).toBeNull();
  expect(
    (
      await GET(
        new NextRequest("https://depth.example/api/workspace/sync", {
          method: "GET",
          headers: { cookie: "depth_session=owner" },
        }),
      )
    ).status,
  ).toBe(503);

  // Present user.id: migration GET exposes X-Depth-Owner
  userId = "00000000-0000-0000-0000-000000000001";
  const withId = await migration.GET(makeGet());
  expect(withId.status).toBe(200);
  expect(withId.headers.get("x-depth-owner")).toBe(userId);
});
