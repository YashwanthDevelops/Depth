const STATIC_CACHE = "depth-offline-v3";
const CLOUD_CACHE = "depth-cloud-offline-v1";
const APP_SHELL = [
  "/manifest.webmanifest",
  "/icons/depth-icon.svg",
  "/icons/depth-icon-maskable.svg",
];

function isAuthorizedCloudHtml(html) {
  return (
    html.includes('data-depth-cloud-session="true"') &&
    !html.includes('data-depth-cloud-gate="true"')
  );
}

function extractStaticAssetUrls(html) {
  const matches = html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || [];
  return [...new Set([...APP_SHELL, ...matches])];
}

async function warmStaticUrls(urls, staticCache) {
  const unique = [...new Set(urls)]
    .map((u) => {
      try {
        const parsed = new URL(u, self.location.origin);
        if (parsed.origin !== self.location.origin) return null;
        if (
          parsed.pathname.startsWith("/_next/static/") ||
          parsed.pathname.startsWith("/icons/") ||
          parsed.pathname === "/manifest.webmanifest"
        ) {
          return parsed.pathname + parsed.search;
        }
        return null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  await Promise.all(
    unique.map(async (assetKey) => {
      try {
        if (await staticCache.match(assetKey)) return;
        const response = await fetch(assetKey, { credentials: "same-origin" });
        if (response.ok) {
          await staticCache.put(assetKey, response);
        }
      } catch {
        // Best-effort warming for individual static chunks.
      }
    }),
  );
}

async function clearCloudOfflineCache() {
  await caches.delete(CLOUD_CACHE);
}

async function syncNavigationCache(response, cacheKey) {
  const contentType = response.headers.get("content-type") || "";
  if (response.headers.get("X-Depth-Offline") === "local" && cacheKey === "/") {
    const html = await response.text();
    const staticCache = await caches.open(STATIC_CACHE);
    await staticCache.put(
      "/",
      new Response(html, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      }),
    );
    await clearCloudOfflineCache();
    await warmStaticUrls(extractStaticAssetUrls(html), staticCache);
    return true;
  }

  if (!contentType.includes("text/html")) return false;

  const html = await response.text();
  if (isAuthorizedCloudHtml(html)) {
    const cloudCache = await caches.open(CLOUD_CACHE);
    await cloudCache.put(
      cacheKey,
      new Response(html, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      }),
    );
    const staticCache = await caches.open(STATIC_CACHE);
    await staticCache.delete("/");
    await warmStaticUrls(extractStaticAssetUrls(html), staticCache);
    return true;
  }

  // Gate or unauthorized response: never cache and revoke any prior shell.
  await clearCloudOfflineCache();
  const staticCache = await caches.open(STATIC_CACHE);
  await staticCache.delete("/");
  return false;
}

async function cacheAuthorizedMigration(response) {
  const text = await response.text();
  if (!text || text === "null") return;
  const cloudCache = await caches.open(CLOUD_CACHE);
  await cloudCache.put(
    "/api/workspace/migration",
    new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    }),
  );
}

async function warmCloudRoute(pageUrl, warmMigration, assetUrls) {
  const cacheKey = pageUrl === "/?workspace=cloud" ? "/?workspace=cloud" : "/";
  const home = await fetch(cacheKey, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!home.ok) {
    if (home.status === 401 || home.status === 403) {
      await clearCloudOfflineCache();
    }
    return false;
  }
  const authorized = await syncNavigationCache(home, cacheKey);
  if (!authorized) return false;

  const staticCache = await caches.open(STATIC_CACHE);
  if (Array.isArray(assetUrls) && assetUrls.length > 0) {
    await warmStaticUrls(assetUrls, staticCache);
  }
  if (warmMigration) {
    const migrationRes = await fetch("/api/workspace/migration", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (migrationRes.status === 401 || migrationRes.status === 403) {
      await clearCloudOfflineCache();
      return false;
    }
    if (migrationRes.ok) {
      await cacheAuthorizedMigration(migrationRes);
    }
  }
  return true;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const home = await fetch("/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (home.ok) {
          const authorized = await syncNavigationCache(home, "/");
          if (authorized) {
            const openClients = await self.clients
              .matchAll({ includeUncontrolled: true, type: "window" })
              .catch(() => []);
            const hasCloudCopyClient = openClients.some((client) => {
              try {
                return (
                  new URL(client.url).searchParams.get("workspace") === "cloud"
                );
              } catch {
                return false;
              }
            });
            if (hasCloudCopyClient) {
              await warmCloudRoute("/?workspace=cloud", true, []);
            }
          }
        }
      } catch {
        // Offline or unreachable server during install.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("depth-offline-") && key !== STATIC_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  const reply = (payload) => {
    try {
      event.ports?.[0]?.postMessage(payload);
    } catch {
      // Ignore closed MessageChannel ports.
    }
  };

  if (data.type === "DEPTH_CLOUD_REVOKE") {
    event.waitUntil(
      (async () => {
        await clearCloudOfflineCache();
        const staticCache = await caches.open(STATIC_CACHE);
        await staticCache.delete("/");
        reply({ ok: true });
      })(),
    );
    return;
  }

  if (data.type === "DEPTH_CACHE_CLOUD") {
    event.waitUntil(
      (async () => {
        try {
          const ok = await warmCloudRoute(
            data.pageUrl,
            Boolean(data.warmMigration),
            data.assetUrls,
          );
          reply({ ok });
        } catch {
          reply({ ok: false });
        }
      })(),
    );
    return;
  }

  if (data.type === "DEPTH_WARM_STATIC") {
    event.waitUntil(
      (async () => {
        try {
          const staticCache = await caches.open(STATIC_CACHE);
          await warmStaticUrls(
            Array.isArray(data.assetUrls) ? data.assetUrls : [],
            staticCache,
          );
          reply({ ok: true });
        } catch {
          reply({ ok: false });
        }
      })(),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Only handle same-origin requests; external resources (e.g. LeetCode) require connectivity.
  if (url.origin !== self.location.origin) return;

  // Navigation requests to "/": network-first with authorized offline shell fallback.
  if (request.mode === "navigate" && url.pathname === "/") {
    const isCloudCopy = url.searchParams.get("workspace") === "cloud";
    const cacheKey = isCloudCopy ? "/?workspace=cloud" : "/";
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            event.waitUntil(
              syncNavigationCache(response.clone(), cacheKey).catch(
                () => undefined,
              ),
            );
          } else if (response.status === 401 || response.status === 403) {
            event.waitUntil(clearCloudOfflineCache().catch(() => undefined));
          }
          return response;
        })
        .catch(async () => {
          const cloudCache = await caches.open(CLOUD_CACHE);
          const cloudMatch = await cloudCache.match(cacheKey);
          if (cloudMatch) return cloudMatch;
          if (!isCloudCopy) {
            const staticCache = await caches.open(STATIC_CACHE);
            const localMatch = await staticCache.match("/");
            if (localMatch) return localMatch;
          }
          return Response.error();
        }),
    );
    return;
  }

  // Authorized migration snapshot read for CloudCopy offline restart (/?workspace=cloud).
  if (url.pathname === "/api/workspace/migration") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 401 || response.status === 403) {
            event.waitUntil(clearCloudOfflineCache().catch(() => undefined));
          } else if (response.ok) {
            event.waitUntil(
              cacheAuthorizedMigration(response.clone()).catch(() => undefined),
            );
          }
          return response;
        })
        .catch(async () => {
          const cloudCache = await caches.open(CLOUD_CACHE);
          const hasCloudShell = Boolean(
            (await cloudCache.match("/")) ||
              (await cloudCache.match("/?workspace=cloud")),
          );
          if (hasCloudShell) {
            const cached = await cloudCache.match("/api/workspace/migration");
            if (cached) return cached;
          }
          return Response.error();
        }),
    );
    return;
  }

  // Static assets: cache-first / stale-while-revalidate.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response.ok) {
                const copy = response.clone();
                cache.put(request, copy).catch(() => undefined);
              }
              return response;
            })
            .catch(() => cached || Response.error());
          return cached || networkFetch;
        }),
      ),
    );
  }
});
