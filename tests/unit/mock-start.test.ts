import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { POST as validate } from "@/app/api/workspace/catalog/route";
import { POST } from "@/app/api/workspace/mock/route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("only the owner can start the server-selected sitting and retries keep its clock", async () => {
  const origin = "https://example.test";
  vi.stubEnv("DEPTH_ORIGIN", origin);
  vi.stubEnv("SUPABASE_URL", origin);
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test");
  vi.stubEnv("DEPTH_OWNER_EMAIL", "owner@example.test");
  vi.stubEnv(
    "DEPTH_MOCK_BANK",
    JSON.stringify(
      Array.from({ length: 27 }, (_, i) => ({
        order: i + 1,
        items: [0, 1].map((j) => ({
          id: 90000 + i * 2 + j,
          slug: "fiction-" + (i * 2 + j),
        })),
      })),
    ),
  );
  let startedAtMs = Date.now();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/auth/v1/user")) {
      const email =
        new Headers(init.headers).get("authorization") === "Bearer owner"
          ? "owner@example.test"
          : "other@example.test";
      return Response.json({
        id: "user",
        email,
        email_confirmed_at: "yes",
        app_metadata: { provider: "google" },
        identities: [
          {
            provider: "google",
            identity_data: { email, email_verified: true },
          },
        ],
      });
    }
    if (!url.endsWith("/rpc/start_mock")) throw Error();
    return Response.json(
      JSON.parse(String(init.body)).requested_slot === "slot"
        ? { pairOrder: 1, startedAtMs, durationMinutes: 60 }
        : null,
    );
  });
  const start = (token: string, slotId = "slot") =>
    POST(
      new NextRequest(origin + "/api/workspace/mock", {
        method: "POST",
        headers: { origin, cookie: "depth_session=" + token },
        body: JSON.stringify({ slotId, pairOrder: 2 }),
      }),
    );
  const check = (catalog: unknown[], requestOrigin = origin) =>
    validate(
      new NextRequest(origin + "/api/workspace/catalog", {
        method: "POST",
        headers: { origin: requestOrigin, cookie: "depth_session=owner" },
        body: JSON.stringify({ catalog }),
      }),
    );
  expect((await start("")).status).toBe(401);
  expect((await check([], "https://other.test")).status).toBe(403);
  expect((await check([{ externalId: "fiction-0" }])).status).toBe(400);
  expect((await check([{ externalId: "new-item" }])).status).toBe(204);
  expect((await start("other")).status).toBe(403);
  expect((await start("owner", "future")).status).toBe(409);
  const response = await start("owner");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const first = await response.json();
  expect(first).toMatchObject({ startedAtMs, pairOrder: 1 });
  expect(JSON.stringify(first)).toContain("fiction-0");
  expect(JSON.stringify(first)).not.toContain("fiction-2");
  expect(await (await start("owner")).json()).toEqual(first);
  startedAtMs -= 3600001;
  expect((await start("owner")).status).toBe(410);
  vi.stubEnv("DEPTH_MOCK_BANK", "null");
  expect((await start("owner")).status).toBe(503);
});
