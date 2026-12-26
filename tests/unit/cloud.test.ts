import { NextRequest } from "next/server";
import { expect, test, vi, afterEach } from "vitest";
import { GET, PUT } from "@/app/api/workspace/route";
import * as migration from "@/app/api/workspace/migration/route";
import { prepareMigration } from "@/lib/storage/migration";
import { MemoryDepthRepository } from "@/lib/storage/repository";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("workspace reads and writes reject missing, expired and unverified sessions", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  for (const [token, email, verified] of [
    ["", "", false],
    ["expired", "", false],
    ["other", "other@example.org", true],
    ["unverified", "owner@example.org", false],
  ] as const) {
    vi.stubGlobal("fetch", async () =>
      Response.json(
        {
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
    for (const method of ["GET", "PUT"]) {
      const request = new NextRequest("https://depth.example/api/workspace", {
        method,
        headers: {
          cookie: "depth_session=" + token,
          origin: "https://depth.example",
        },
        body: method === "PUT" ? JSON.stringify("planner") : undefined,
      });
      expect((await (method === "GET" ? GET : PUT)(request)).status).toBe(
        email ? 403 : 401,
      );
      expect(
        (await (method === "GET" ? migration.GET : migration.PUT)(request))
          .status,
      ).toBe(email ? 403 : 401);
    }
  }
});

test("owner saves only a valid landing page and reads it through their session", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");
  const email = "owner@example.org";
  vi.stubEnv("DEPTH_OWNER_EMAIL", email);
  let rows: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (new Headers(init.headers).get("authorization") !== "Bearer owner")
      return new Response(null, { status: 401 });
    if (url.endsWith("/user"))
      return Response.json({
        id: "one",
        email,
        email_confirmed_at: "2026-01-01",
        app_metadata: { provider: "google" },
        identities: [
          {
            provider: "google",
            identity_data: { email, email_verified: true },
          },
        ],
      });
    if (init.body) rows = [JSON.parse(String(init.body))];
    return Response.json(rows);
  });
  const request = (value?: string) =>
    new NextRequest("https://depth.example/api/workspace", {
      headers: {
        cookie: "depth_session=owner",
        origin: "https://depth.example",
      },
      method: value ? "PUT" : "GET",
      body: JSON.stringify(value),
    });
  expect((await PUT(request("bad"))).status).toBe(400);
  expect((await PUT(request("problems"))).ok).toBe(true);
  expect(await (await GET(request())).json()).toBe("problems");
  rows = [];
  const snapshot = prepareMigration(
    await new MemoryDepthRepository().exportAllData(),
  );
  const commit = (value: unknown) =>
    migration.PUT(
      new NextRequest("https://depth.example/api/workspace/migration", {
        method: "PUT",
        headers: {
          cookie: "depth_session=owner",
          origin: "https://depth.example",
        },
        body: JSON.stringify(value),
      }),
    );
  expect((await commit({ snapshot })).status).toBe(400);
  expect(
    (
      await commit({
        confirmed: true,
        snapshot: { ...snapshot, schemaVersion: 100 },
      })
    ).status,
  ).toBe(400);
  expect(rows).toHaveLength(0);
  expect((await commit({ confirmed: true, snapshot })).ok).toBe(true);
  const migratedGet = await migration.GET(request());
  expect(migratedGet.headers.get("x-depth-owner")).toBe("one");
  expect(await migratedGet.json()).toEqual(snapshot);
  const different = structuredClone(snapshot);
  different.data.sessions.settings.minutes++;
  expect((await commit({ confirmed: true, snapshot: different })).status).toBe(
    409,
  );
  expect(await (await migration.GET(request())).json()).toEqual(snapshot);
});

test("Google redirects use PKCE and cancellation never creates a session", async () => {
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  const login = await import("@/app/auth/login/route");
  const start = await login.GET();
  const target = new URL(start.headers.get("location")!);
  expect(target.searchParams.get("provider")).toBe("google");
  expect(target.searchParams.get("code_challenge")).toHaveLength(43);
  const callback = await import("@/app/auth/callback/route");
  const result = await callback.GET(
    new NextRequest("https://depth.example/auth/callback?error=access_denied"),
  );
  expect(result.headers.get("location")).toBe(
    "https://depth.example/?auth=cancelled",
  );
  expect(result.cookies.get("depth_session")?.value).toBeFalsy();
});

test("the callback grants an HTTP-only session only to the verified owner", async () => {
  vi.stubEnv("DEPTH_ORIGIN", "https://depth.example");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.org");
  const callback = await import("@/app/auth/callback/route");
  for (const email of ["other@example.org", "owner@example.org"]) {
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("grant_type=pkce")) {
        expect(JSON.parse(String(init.body))).toEqual({
          auth_code: "code",
          code_verifier: "proof",
        });
        return Response.json({ access_token: "session", expires_in: 300 });
      }
      return Response.json({
        email,
        email_confirmed_at: "2026-01-01",
        app_metadata: { provider: "google" },
        identities: [
          {
            provider: "google",
            identity_data: { email, email_verified: true },
          },
        ],
      });
    });
    const response = await callback.GET(
      new NextRequest("https://depth.example/auth/callback?code=code", {
        headers: { cookie: "depth_pkce=proof" },
      }),
    );
    const cookie = response.cookies.get("depth_session");
    if (email === "owner@example.org")
      expect(cookie).toMatchObject({
        httpOnly: true,
        secure: true,
        value: "session",
      });
    else expect(cookie?.value).toBeFalsy();
  }
});
