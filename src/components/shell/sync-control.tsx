"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { IndexedDbDepthRepository } from "@/lib/storage/indexeddb-repository";
import { getDepthRepository } from "@/lib/storage/repository";
import { prepareMigration, sameContent } from "@/lib/storage/migration";
import {
  preservePrivateDeviceData,
  synchronize,
  type Choice,
  type Conflict,
} from "@/lib/storage/workspace-sync";

export async function syncTransportRequest(body?: unknown) {
  const response = await fetch("/api/workspace/sync", {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    ...(body
      ? {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) throw Error("Sync failed");
  return response.json();
}

type Review = { revision: number; conflicts: Conflict[] };

// Only the migrated workspace owns a sync checkpoint. A Start must not
// upload local history from the pre-migration workspace.
let flushPlan: (() => Promise<boolean>) | undefined;

export async function syncBeforeMock() {
  return flushPlan ? flushPlan() : true;
}

export function SyncControl() {
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [status, setStatus] = useState("Checking sync…");
  const [failed, setFailed] = useState(false);
  const [review, setReview] = useState<Review>();
  const busy = useRef(false);
  const reviewRef = useRef<Review | undefined>(undefined);
  reviewRef.current = review;
  const runSync = useCallback(
    async (options?: {
      auto?: boolean;
      resolution?: Review & { choice: Choice };
    }) => {
      const repo = getDepthRepository();
      if (!(repo instanceof IndexedDbDepthRepository)) return;
      if (options?.auto && (busy.current || reviewRef.current)) return;
      busy.current = true;
      try {
        return await navigator.locks.request(repo.name, async () => {
          const base = await repo.syncCheckpoint();
          if (!base) throw Error();
          setLastSyncedAt(base.syncedAt);
          const source = await repo.readMigrationSource();
          const local = prepareMigration(source).data;
          const pending = !sameContent(
            { ...local, backupMeta: base.data.backupMeta },
            base.data,
          );
          if (!navigator.onLine) {
            setFailed(false);
            setStatus(pending ? "Pending changes · Offline" : "Offline");
            return;
          }
          if (!options?.auto) {
            setFailed(false);
            setStatus(pending ? "Pending changes" : "");
          }
          const result = await synchronize(
            base,
            source,
            { read: () => syncTransportRequest(), write: syncTransportRequest },
            options?.resolution,
          );
          if (result.kind === "conflict") {
            setFailed(false);
            setReview(result);
            setStatus("Pending changes · Resolve conflicts");
            return;
          }
          if (result.kind === "restored") {
            await repo.applySync(source, result.checkpoint.data, result.checkpoint);
            location.reload();
            return false;
          }
          const { checkpoint } = result;
          if (result.changed) {
            const data = preservePrivateDeviceData(
              checkpoint.data,
              source,
              local,
            );
            await repo.applySync(source, data, checkpoint);
            location.reload();
          } else await repo.saveCheckpoint(checkpoint);
          setFailed(false);
          setReview(undefined);
          setLastSyncedAt(checkpoint.syncedAt);
          setStatus("");
          return !result.changed;
        });
      } catch {
        setFailed(true);
        setStatus("Sync failed · Pending changes kept on device");
      } finally {
        busy.current = false;
      }
    },
    [],
  );
  useEffect(() => {
    flushPlan = async () => !reviewRef.current && (await runSync()) === true;
    const check = () => void runSync({ auto: true });
    check();
    const timer = setInterval(check, 5000);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      flushPlan = undefined;
      clearInterval(timer);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, [runSync]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span role="status">
        {status}{" "}
        {lastSyncedAt && "Last synced " + new Date(lastSyncedAt).toLocaleString()}
      </span>
      <button
        className="rounded-control border border-border p-2"
        onClick={() => void runSync()}
      >
        {failed ? "Retry sync" : "Sync now"}
      </button>
      {review && (
        <section
          aria-label="Resolve conflicts"
          className="fixed right-4 top-16 z-[100] max-h-[75vh] w-[min(32rem,92vw)] overflow-auto rounded-card border border-border bg-surface p-4 shadow-xl"
        >
          <h2 className="text-base font-semibold">Resolve conflicts</h2>
          <p>
            Choose which version to keep for the conflicts below. Other changes
            will merge automatically.
          </p>
          {review.conflicts.map(({ path, local, cloud }) => (
            <div className="my-3" key={path}>
              <strong>{path}</strong>
              {(
                [
                  ["This device", local],
                  ["Cloud", cloud],
                ] as const
              ).map(([label, value]) => (
                <details key={label}>
                  <summary>
                    {label}
                    {value === undefined ? " · Deleted" : ""}
                  </summary>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(value, null, 2)}
                  </pre>
                </details>
              ))}
            </div>
          ))}
          <div className="flex gap-4">
            {(["local", "cloud"] as const).map((choice) => (
              <button
                className="rounded-control border border-border p-2"
                key={choice}
                onClick={() => void runSync({ resolution: { ...review, choice } })}
              >
                {choice === "local" ? "Keep this device" : "Use cloud"}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
