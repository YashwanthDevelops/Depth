import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { expect, test } from "vitest";

interface FakeCacheEntry {
  url: string;
  response: Response;
}

class MemoryCache {
  private entries = new Map<string, Response>();

  private normalize(input: RequestInfo | URL): string {
    const raw =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const url = new URL(raw, "https://depth.example");
    return url.pathname + url.search;
  }

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(this.normalize(request), response.clone());
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const found = this.entries.get(this.normalize(request));
    return found ? found.clone() : undefined;
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(this.normalize(request));
  }

  async addAll(urls: string[]): Promise<void> {
    for (const url of urls) {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to cache " + url);
      await this.put(url, response);
    }
  }

  keysSnapshot(): string[] {
    return [...this.entries.keys()];
  }
}

class MemoryCacheStorage {
  private buckets = new Map<string, MemoryCache>();

  async open(name: string): Promise<MemoryCache> {
    let bucket = this.buckets.get(name);
    if (!bucket) {
      bucket = new MemoryCache();
      this.buckets.set(name, bucket);
    }
    return bucket;
  }

  async delete(name: string): Promise<boolean> {
    return this.buckets.delete(name);
  }

  async has(name: string): Promise<boolean> {
    return this.buckets.has(name);
  }

  async keys(): Promise<string[]> {
    return [...this.buckets.keys()];
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    for (const bucket of this.buckets.values()) {
      const hit = await bucket.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

type Listener = (event: any) => void;

function createSwHarness(
  networkHandler: (url: string, init?: RequestInit) => Promise<Response>,
  clientUrls: string[] = ["https://depth.example/"],
) {
  const caches = new MemoryCacheStorage();
  const listeners = new Map<string, Listener[]>();

  const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? new URL(input, "https://depth.example").toString()
        : input instanceof URL
          ? input.toString()
          : input.url;
    return networkHandler(url, init);
  };

  const selfObj: Record<string, any> = {
    location: { origin: "https://depth.example" },
    skipWaiting: async () => undefined,
    clients: {
      claim: async () => undefined,
      matchAll: async () => clientUrls.map((url) => ({ url })),
    },
    addEventListener(type: string, fn: Listener) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
  };

  const context = vm.createContext({
    self: selfObj,
    caches,
    fetch: wrappedFetch,
    URL,
    Request,
    Response,
    Headers,
    Set,
    Promise,
    console,
  });

  const source = readFileSync(path.resolve("public/sw.js"), "utf8");
  vm.runInContext(source, context);

  async function dispatchLifecycle(type: "install" | "activate") {
    const pending: Promise<unknown>[] = [];
    for (const fn of listeners.get(type) ?? []) {
      fn({
        waitUntil(promise: Promise<unknown>) {
          pending.push(promise);
        },
      });
    }
    await Promise.all(pending);
  }

  async function dispatchFetch(
    url: string,
    opts: { method?: string; mode?: RequestMode } = {},
  ): Promise<{ handled: boolean; response?: Response; error?: unknown }> {
    const req = {
      url: new URL(url, "https://depth.example").toString(),
      method: opts.method ?? "GET",
      mode: opts.mode ?? "cors",
    };
    let responsePromise: Promise<Response> | undefined;
    const background: Promise<unknown>[] = [];
    for (const fn of listeners.get("fetch") ?? []) {
      fn({
        request: req,
        respondWith(p: Promise<Response> | Response) {
          responsePromise = Promise.resolve(p);
        },
        waitUntil(p: Promise<unknown>) {
          background.push(p);
        },
      });
    }
    if (!responsePromise) return { handled: false };
    try {
      const response = await responsePromise;
      await Promise.all(background);
      return { handled: true, response };
    } catch (error) {
      await Promise.allSettled(background);
      return { handled: true, error };
    }
  }

  async function dispatchMessage(data: unknown): Promise<unknown> {
    let reply: unknown;
    const background: Promise<unknown>[] = [];
    const port2 = {
      postMessage(msg: unknown) {
        reply = msg;
      },
    };
    for (const fn of listeners.get("message") ?? []) {
      fn({
        data,
        ports: [port2],
        waitUntil(p: Promise<unknown>) {
          background.push(p);
        },
      });
    }
    await Promise.all(background);
    return reply;
  }

  return {
    caches,
    dispatchLifecycle,
    dispatchFetch,
    dispatchMessage,
  };
}

function htmlResponse(html: string, headers: Record<string, string> = {}) {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  });
}

test("authorizes cloud shell caching on /, warms static chunks, and serves offline restart", async () => {
  let online = true;
  const sw = createSwHarness(async (url) => {
    if (!online) throw new TypeError("Failed to fetch");
    const parsed = new URL(url);
    if (parsed.pathname === "/") {
      return htmlResponse(
        '<html><head><script src="/_next/static/chunks/app.js"></script></head><body><div data-depth-cloud-session="true">Workspace</div></body></html>',
      );
    }
    if (parsed.pathname === "/_next/static/chunks/app.js") {
      return new Response("console.log('app');", {
        status: 200,
        headers: { "content-type": "application/javascript" },
      });
    }
    if (parsed.pathname === "/manifest.webmanifest") {
      return new Response("{}", { status: 200 });
    }
    if (parsed.pathname.startsWith("/icons/")) {
      return new Response("<svg/>", { status: 200 });
    }
    return new Response("not found", { status: 404 });
  });

  await sw.dispatchLifecycle("install");
  await sw.dispatchLifecycle("activate");

  online = false;
  const homeOffline = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(homeOffline.handled).toBe(true);
  expect(homeOffline.response?.ok).toBe(true);
  expect(await homeOffline.response?.text()).toContain(
    'data-depth-cloud-session="true"',
  );

  const assetOffline = await sw.dispatchFetch("/_next/static/chunks/app.js");
  expect(assetOffline.handled).toBe(true);
  expect(assetOffline.response?.ok).toBe(true);
});

test("never caches the auth gate and purges cloud offline cache on gate or revocation", async () => {
  let authorized = true;
  let online = true;
  const sw = createSwHarness(async (url) => {
    if (!online) throw new TypeError("Failed to fetch");
    const parsed = new URL(url);
    if (parsed.pathname === "/") {
      return htmlResponse(
        authorized
          ? '<html><body><div data-depth-cloud-session="true">Workspace</div></body></html>'
          : '<html><body><main data-depth-cloud-gate="true">Sign in with Google</main></body></html>',
      );
    }
    if (parsed.pathname === "/api/workspace/migration") {
      return authorized
        ? Response.json({ exportedAt: "2026-04-10T10:00:00Z", data: {} })
        : new Response(null, { status: 401 });
    }
    return new Response("ok", { status: 200 });
  });

  await sw.dispatchLifecycle("install");
  await sw.dispatchLifecycle("activate");

  // Revoke explicitly (simulates sign-out) -> offline restart must fail.
  await sw.dispatchMessage({ type: "DEPTH_CLOUD_REVOKE" });
  online = false;
  const afterSignoutOffline = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(afterSignoutOffline.handled).toBe(true);
  expect(afterSignoutOffline.response?.ok ?? false).toBe(false);

  // Re-authorize online, then hit Gate online (e.g. session expired) -> cache must purge.
  online = true;
  const reauth = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(reauth.response?.ok).toBe(true);
  authorized = false;
  const gate = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(await gate.response?.text()).toContain("Sign in with Google");

  online = false;
  const afterGateOffline = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(afterGateOffline.response?.ok ?? false).toBe(false);
});

test("supports /?workspace=cloud and /api/workspace/migration offline only while authorized", async () => {
  let online = true;
  const sw = createSwHarness(
    async (url) => {
      if (!online) throw new TypeError("Failed to fetch");
      const parsed = new URL(url);
      if (parsed.pathname === "/" && parsed.search === "?workspace=cloud") {
        return htmlResponse(
          '<html><body><div data-depth-cloud-session="true">CloudCopy</div></body></html>',
        );
      }
      if (parsed.pathname === "/") {
        return htmlResponse(
          '<html><body><div data-depth-cloud-session="true">LocalOrSynced</div></body></html>',
        );
      }
      if (parsed.pathname === "/api/workspace/migration") {
        return Response.json({ exportedAt: "2026-04-10T10:00:00Z", data: {} });
      }
      return new Response("ok", { status: 200 });
    },
    ["https://depth.example/?workspace=cloud"],
  );

  await sw.dispatchLifecycle("install");
  await sw.dispatchLifecycle("activate");
  await sw.dispatchMessage({
    type: "DEPTH_CACHE_CLOUD",
    pageUrl: "/?workspace=cloud",
    warmMigration: true,
    assetUrls: [],
  });

  online = false;
  const copyPage = await sw.dispatchFetch("/?workspace=cloud", {
    mode: "navigate",
  });
  expect(copyPage.response?.ok).toBe(true);
  expect(await copyPage.response?.text()).toContain("CloudCopy");

  // Base "/" was not overwritten by "/?workspace=cloud".
  const basePage = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(basePage.response?.ok).toBe(true);
  expect(await basePage.response?.text()).toContain("LocalOrSynced");

  const migrationOffline = await sw.dispatchFetch("/api/workspace/migration");
  expect(migrationOffline.handled).toBe(true);
  expect(migrationOffline.response?.ok).toBe(true);
  expect(await migrationOffline.response?.json()).toMatchObject({
    exportedAt: "2026-04-10T10:00:00Z",
  });

  // Never caches /api/workspace or /api/workspace/sync.
  const syncCheck = await sw.dispatchFetch("/api/workspace/sync");
  expect(syncCheck.handled).toBe(false);
  const workspaceCheck = await sw.dispatchFetch("/api/workspace");
  expect(workspaceCheck.handled).toBe(false);

  // Revocation also blocks offline /api/workspace/migration.
  await sw.dispatchMessage({ type: "DEPTH_CLOUD_REVOKE" });
  const migrationAfterRevoke = await sw.dispatchFetch(
    "/api/workspace/migration",
  );
  expect(migrationAfterRevoke.response?.ok ?? false).toBe(false);
});

test("preserves local offline restart when X-Depth-Offline is local and purges cloud cache on 401/403 migration", async () => {
  let online = true;
  let mode: "local" | "cloud" | "expired" = "local";
  const sw = createSwHarness(async (url) => {
    if (!online) throw new TypeError("Failed to fetch");
    const parsed = new URL(url);
    if (parsed.pathname === "/") {
      if (mode === "local") {
        return htmlResponse("<html><body>Local workspace</body></html>", {
          "X-Depth-Offline": "local",
        });
      }
      return htmlResponse(
        '<html><body><div data-depth-cloud-session="true">Cloud</div></body></html>',
      );
    }
    if (parsed.pathname === "/api/workspace/migration") {
      return mode === "expired"
        ? new Response(null, { status: 401 })
        : Response.json({ exportedAt: "2026-04-10T10:00:00Z", data: {} });
    }
    return new Response("ok", { status: 200 });
  });

  await sw.dispatchLifecycle("install");
  await sw.dispatchLifecycle("activate");

  online = false;
  const localOffline = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(localOffline.response?.ok).toBe(true);
  expect(await localOffline.response?.text()).toContain("Local workspace");

  online = true;
  mode = "cloud";
  await sw.dispatchFetch("/", { mode: "navigate" });
  await sw.dispatchFetch("/api/workspace/migration");

  mode = "expired";
  const expiredRes = await sw.dispatchFetch("/api/workspace/migration");
  expect(expiredRes.response?.status).toBe(401);

  online = false;
  const offlineAfter401 = await sw.dispatchFetch("/", { mode: "navigate" });
  expect(offlineAfter401.response?.ok ?? false).toBe(false);
});
