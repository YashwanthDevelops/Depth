"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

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

export function useOfflineStatus(allowOffline = true): OfflineStatus {
  const [online, setOnline] = useState(true);
  const [swStatus, setSwStatus] = useState<OfflineStatus["swStatus"]>("registering");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setInstalled(
      typeof window !== "undefined" &&
        window.matchMedia?.("(display-mode: standalone)").matches === true,
    );

    const onOnline = () => setOnline(true);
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

    if (allowOffline && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => setSwStatus("ready"))
        .catch(() => setSwStatus("error"));
    } else {
      setSwStatus("unsupported");
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [allowOffline]);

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
