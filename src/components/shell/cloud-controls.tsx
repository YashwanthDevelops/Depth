"use client";
import { useEffect, useState } from "react";
import { startViews, type StartView } from "@/lib/storage/workspace";

export function CloudControls({ initial }: { initial: StartView | null }) {
  const [view, setView] = useState(initial);
  const [status, setStatus] = useState("");
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const hide = () => {
      document.documentElement.style.visibility = "hidden";
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    const check = async () => {
      const result = await fetch("/api/workspace", { cache: "no-store" }).catch(
        () => null,
      );
      if (!result?.ok) {
        hide();
        location.replace("/");
      }
    };
    const changed = (event: StorageEvent) => {
      if (event.key === "depth-signout") {
        hide();
        location.replace("/");
      }
    };
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function save(value: StartView) {
    setView(value);
    setStatus("Saving…");
    const response = await fetch("/api/workspace", {
      method: "PUT",
      body: JSON.stringify(value),
    }).catch(() => null);
    if (response?.status === 401 || response?.status === 403)
      location.replace("/");
    setStatus(response?.ok ? "Saved to cloud" : "Save failed");
  }
  async function signOut() {
    setLocked(true);
    setStatus("Signing out…");
    const response = await fetch("/api/workspace", { method: "DELETE" }).catch(
      () => null,
    );
    if (!response?.ok) {
      setStatus("Sign-out failed");
      return;
    }
    try {
      localStorage.setItem("depth-signout", String(Date.now()));
    } catch {}
    location.replace("/");
  }
  if (locked)
    return (
      <div
        role="alert"
        className="fixed inset-0 z-[9999] grid place-content-center bg-canvas"
      >
        {status}
        {status === "Sign-out failed" && (
          <button onClick={signOut}>Retry sign-out</button>
        )}
      </div>
    );
  return (
    <div className="flex items-center gap-2 text-xs">
      <label>
        Cloud landing page{" "}
        <select
          className="rounded-control border border-border bg-surface p-1"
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
      </label>
      <span role="status">{status}</span>
      {status === "Save failed" && view && (
        <button onClick={() => save(view)}>Retry</button>
      )}
      <button
        className="rounded-control border border-border px-3 py-2 hover:bg-surface"
        onClick={signOut}
      >
        Sign out
      </button>
    </div>
  );
}
