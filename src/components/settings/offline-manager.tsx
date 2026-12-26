"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export const CLOUD_OFFLINE_CACHE_NAME = "depth-cloud-offline-v1";

export type OfflineMode = "local" | "cloud";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface OfflineStatus {
  online: boolean;
  swStatus: "unsupported" | "registering" | "ready" | "error";
  canInstall: boolean;
  installed: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

function collectLoadedStaticAssetUrls(): string[] {
  if (typeof window === "undefined") return [];
  const urls = new Set<string>();
  const addIfStatic = (raw: string | null | undefined) => {
    if (!raw) return;
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.origin !== window.location.origin) return;
      if (
        parsed.pathname.startsWith("/_next/static/") ||
        parsed.pathname.startsWith("/icons/") ||
        parsed.pathname === "/manifest.webmanifest"
      ) {
        urls.add(parsed.pathname + parsed.search);
      }
    } catch {
      // Ignore malformed resource URLs.
    }
  };

  document.querySelectorAll("script[src]").forEach((el) => {
    addIfStatic((el as HTMLScriptElement).src);
  });
  document.querySelectorAll("link[href]").forEach((el) => {
    addIfStatic((el as HTMLLinkElement).href);
  });
  if (
    typeof performance !== "undefined" &&
    typeof performance.getEntriesByType === "function"
  ) {
    for (const entry of performance.getEntriesByType("resource")) {
      addIfStatic(entry.name);
    }
  }
  return Array.from(urls);
}

async function sendSwMessage(
  worker: ServiceWorker | null | undefined,
  message: Record<string, unknown>,
): Promise<boolean> {
  if (!worker) return false;
  return new Promise<boolean>((resolve) => {
    if (typeof MessageChannel === "undefined") {
      worker.postMessage(message);
      resolve(true);
      return;
    }
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 5000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(Boolean(event.data?.ok));
    };
    try {
      worker.postMessage(message, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(false);
    }
  });
}

export async function clearAuthorizedCloudOfflineCache(): Promise<void> {
  if (typeof document !== "undefined") {
    delete document.documentElement.dataset.depthCloudOfflineReady;
  }
  if (typeof window !== "undefined" && "caches" in window) {
    await window.caches.delete(CLOUD_OFFLINE_CACHE_NAME).catch(() => undefined);
  }
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    const controller = navigator.serviceWorker.controller;
    if (controller) {
      await sendSwMessage(controller, { type: "DEPTH_CLOUD_REVOKE" });
    }
    const registration = await navigator.serviceWorker
      .getRegistration("/")
      .catch(() => undefined);
    const active = registration?.active;
    if (active && active !== controller) {
      await sendSwMessage(active, { type: "DEPTH_CLOUD_REVOKE" });
    }
  }
}

export function ClearCloudOffline() {
  useEffect(() => {
    void clearAuthorizedCloudOfflineCache();
  }, []);
  return null;
}

export function useOfflineStatus(
  mode: boolean | OfflineMode = true,
): OfflineStatus {
  const allowOffline = mode !== false;
  const isCloud = mode === "cloud";

  const [online, setOnline] = useState(true);
  const [swStatus, setSwStatus] = useState<OfflineStatus["swStatus"]>("registering");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setInstalled(
      typeof window !== "undefined" &&
        window.matchMedia?.("(display-mode: standalone)").matches === true,
    );

    const warmActiveWorker = async (registration?: ServiceWorkerRegistration) => {
      if (cancelled || typeof navigator === "undefined" || !navigator.onLine) {
        return;
      }
      const reg =
        registration ??
        (await navigator.serviceWorker.ready.catch(() => undefined));
      const worker = reg?.active ?? navigator.serviceWorker.controller;
      if (!worker || cancelled) return;

      const assetUrls = collectLoadedStaticAssetUrls();
      if (isCloud) {
        const params = new URLSearchParams(window.location.search);
        const isCloudCopy = params.get("workspace") === "cloud";
        const ok = await sendSwMessage(worker, {
          type: "DEPTH_CACHE_CLOUD",
          pageUrl: isCloudCopy ? "/?workspace=cloud" : "/",
          warmMigration: isCloudCopy,
          assetUrls,
        });
        if (!cancelled && ok && typeof document !== "undefined") {
          document.documentElement.dataset.depthCloudOfflineReady = "true";
        }
      } else {
        await sendSwMessage(worker, {
          type: "DEPTH_WARM_STATIC",
          assetUrls,
        });
      }
    };

    const onOnline = () => {
      setOnline(true);
      if (allowOffline) {
        void warmActiveWorker();
      }
    };
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    let onControllerChange: (() => void) | undefined;

    if (
      allowOffline &&
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      onControllerChange = () => {
        void warmActiveWorker();
      };
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onControllerChange,
      );

      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(async () => {
          if (cancelled) return;
          setSwStatus("ready");
          const readyReg = await navigator.serviceWorker.ready.catch(
            () => undefined,
          );
          if (!cancelled) {
            await warmActiveWorker(readyReg);
          }
        })
        .catch(() => {
          if (!cancelled) setSwStatus("error");
        });
    } else {
      setSwStatus("unsupported");
    }

    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      if (onControllerChange && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange,
        );
      }
    };
  }, [allowOffline, isCloud]);

  async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
    if (!installEvent) return "unavailable";
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === "accepted") {
      setInstalled(true);
      setInstallEvent(null);
    }
    return outcome;
  }

  return {
    online,
    swStatus,
    canInstall: installEvent !== null && !installed,
    installed,
    promptInstall,
  };
}

export function OfflineIndicatorBadge({ online }: { online: boolean }) {
  if (online) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      title="Offline mode active. Local notes, templates, flashcards, revision and sessions keep working. External links (such as LeetCode) require internet."
      className="inline-flex h-8 items-center gap-1.5 rounded-control border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-300"
    >
      <WifiOff className="size-3.5" aria-hidden="true" />
      <span>Offline</span>
    </span>
  );
}
