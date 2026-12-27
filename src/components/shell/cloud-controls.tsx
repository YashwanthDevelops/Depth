"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { clearAuthorizedCloudOfflineCache } from "@/components/settings/offline-manager";
import { startViews, type StartView } from "@/lib/storage/workspace";
import { MigrationControl } from "./migration";

const CloudLocked = createContext(false);
export const useCloudLocked = () => useContext(CloudLocked);

const SignOut = createContext<() => void>(() => {});

export function CloudSession({ children }: { children: ReactNode }) {
  const [logout, setLogout] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const hide = () => {
      document.documentElement.style.visibility = "hidden";
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    async function check() {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }
      const result = await fetch("/api/workspace", { cache: "no-store" }).catch(
        () => null,
      );
      if (result?.status === 401 || result?.status === 403) {
        await clearAuthorizedCloudOfflineCache();
        hide();
        location.replace("/");
        return;
      }
      if (!result && typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }
      setUnavailable(!result?.ok);
    }
    const changed = (event: StorageEvent) => {
      if (event.key === "depth-signout") {
        hide();
        void clearAuthorizedCloudOfflineCache().finally(() => {
          location.replace("/");
        });
      }
    };

    if (retry) void check();
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, [retry]);

  async function signOut() {
    setLogout("Signing out…");
    await clearAuthorizedCloudOfflineCache();
    const response = await fetch("/api/workspace", { method: "DELETE" }).catch(
      () => null,
    );
    if (!response?.ok) {
      setLogout("Sign-out failed");
      return;
    }
    await clearAuthorizedCloudOfflineCache();
    try {
      localStorage.setItem("depth-signout", String(Date.now()));
    } catch {}
    location.replace("/");
  }

  const locked = Boolean(logout) || unavailable;
  return (
    <SignOut.Provider value={signOut}>
      <div data-depth-cloud-session="true" hidden={locked} inert={locked}>
        <CloudLocked.Provider value={locked}>{children}</CloudLocked.Provider>
      </div>
      {locked && (
        <main
          role="alert"
          className="grid min-h-screen place-content-center gap-4"
        >
          {logout || "Could not verify your session. Check your connection."}
          {logout === "Sign-out failed" && (
            <button onClick={signOut}>Retry sign-out</button>
          )}
          {!logout && (
            <>
              <button onClick={() => setRetry((n) => n + 1)}>
                Retry session check
              </button>
              <button onClick={signOut}>Sign out</button>
            </>
          )}
        </main>
      )}
    </SignOut.Provider>
  );
}

export function SignOutButton() {
  const signOut = useContext(SignOut);
  return (
    <button
      type="button"
      className="h-8 shrink-0 rounded-control border border-border bg-surface px-2.5 text-xs text-ink-secondary transition-colors duration-[110ms] ease-out hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
      onClick={signOut}
    >
      Sign out
    </button>
  );
}

export function CloudControls({ initial }: { initial: StartView | null }) {
  const [view, setView] = useState(initial);
  const [status, setStatus] = useState("");

  async function save(value: StartView) {
    setView(value);
    setStatus("Saving…");
    const response = await fetch("/api/workspace", {
      method: "PUT",
      body: JSON.stringify(value),
    }).catch(() => null);
    if (response?.status === 401 || response?.status === 403) {
      await clearAuthorizedCloudOfflineCache();
      location.replace("/");
      return;
    }
    setStatus(response?.ok ? "Saved to cloud" : "Save failed");
  }

  return (
    <div data-testid="account-controls" className="flex shrink-0 items-center gap-1.5 text-xs">
      <select
        aria-label="Cloud landing page"
        title="Cloud landing page"
        className="h-8 max-w-28 rounded-control border border-border bg-surface px-2 text-xs text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
        value={view ?? ""}
        disabled={status === "Saving…"}
        onChange={(e) => save(e.target.value as StartView)}
      >
        <option disabled value="">
          Use local default
        </option>
        {startViews.map((id) => (
          <option key={id} value={id}>
            {id === "problems"
              ? "All Problems"
              : id[0].toUpperCase() + id.slice(1)}
          </option>
        ))}
      </select>
      {status && <span role="status" className="hidden text-ink-secondary lg:inline">{status}</span>}
      {status === "Save failed" && view && (
        <button type="button" className="h-8 rounded-control px-2 text-xs hover:bg-surface-elevated" onClick={() => save(view)}>Retry</button>
      )}

      <MigrationControl />
      <SignOutButton />
    </div>
  );
}
