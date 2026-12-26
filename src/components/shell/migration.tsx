"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getDepthRepository,
  selectMigratedRepository,
} from "@/lib/storage/repository";
import { IndexedDbDepthRepository } from "@/lib/storage/indexeddb-repository";
import {
  prepareMigration,
  validateMigration,
  sameContent,
  type Migration,
} from "@/lib/storage/migration";

import { SyncControl } from "./sync-control";

const endpoint = "/api/workspace/migration";
const Migrated = createContext(false);

async function readTransfer() {
  const response = await fetch(endpoint, { cache: "no-store" });
  if (!response.ok) throw new Error();
  const value = await response.json();
  return {
    snapshot: value === null ? null : validateMigration(value),
    owner: response.headers.get("X-Depth-Owner"),
  };
}

async function openCopy() {
  const { snapshot: saved, owner } = await readTransfer();
  if (!saved) throw new Error();
  const repo = new IndexedDbDepthRepository("depth-cloud-" + saved.exportedAt);
  // Serialize first open across tabs. A later open must preserve device edits.
  await navigator.locks.request(repo.name, async () => {
    const previous = await repo.syncCheckpoint();
    if (previous?.owner && owner && previous.owner !== owner) throw Error();
    if (!previous) {
      await repo.saveCheckpoint({
        data: saved.data,
        owner,
        revision: 0,
        syncedAt: null,
      });
    }
    if (await repo.isReconciled()) return;
    await repo.replaceAllData(saved.data);
    const copy = await repo.readMigrationSource();
    // Restore updates only the backup bookkeeping.
    if (
      !sameContent({ ...copy, backupMeta: saved.data.backupMeta }, saved.data)
    )
      throw new Error();
    await repo.markReconciled();
  });
  selectMigratedRepository(repo);
}

export function CloudCopy({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let active = true;
    openCopy().then(
      () => {
        if (active) setState("ready");
      },
      () => {
        if (active) setState("failed");
      },
    );
    return () => {
      active = false;
    };
  }, []);
  if (state === "loading") return <p role="status">Checking cloud history…</p>;
  if (state === "failed")
    return (
      <main className="grid min-h-screen place-content-center gap-4">
        <p role="alert">
          Cloud history could not be verified. Your local workspace is
          unchanged.
        </p>
        <button onClick={() => location.reload()}>Retry</button>
        <a href="/">Return to local history</a>
      </main>
    );
  return <Migrated.Provider value>{children}</Migrated.Provider>;
}

function backup(snapshot: Migration) {
  const link = document.createElement("a");
  link.download = "depth-before-transfer.json";
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(snapshot)], { type: "application/json" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const action =
  "rounded-control border border-border px-3 py-2 hover:bg-surface-elevated disabled:opacity-50";

export function MigrationControl() {
  const migrated = useContext(Migrated);
  const dialog = useRef<HTMLDialogElement>(null);
  const [local, setLocal] = useState<Migration>();
  const [cloud, setCloud] = useState<Migration | null>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);

  async function preview() {
    dialog.current?.showModal();
    setLocal(undefined);
    setCloud(undefined);
    setRetry(false);
    setBusy(true);
    setStatus("Checking local records…");
    try {
      const repository = getDepthRepository();
      const [source, remote] = await Promise.allSettled([
        (repository instanceof IndexedDbDepthRepository
          ? repository.readMigrationSource()
          : repository.exportAllData()
        ).then(prepareMigration),
        readTransfer().then((result) => result.snapshot),
      ]);
      if (remote.status === "fulfilled") setCloud(remote.value);
      if (source.status === "fulfilled") setLocal(source.value);
      if (source.status === "rejected" || remote.status === "rejected")
        throw new Error();
      const snapshot = source.value;
      const saved = remote.value;
      setStatus(
        saved
          ? sameContent(saved.data, snapshot.data)
            ? "Already transferred"
            : "Cloud history differs. Neither copy will be overwritten."
          : "No cloud history yet.",
      );
    } catch {
      setStatus(
        "Could not verify both workspaces. Check the records and connection. Nothing was transferred.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function transfer() {
    if (!local || cloud !== null) return;
    setBusy(true);
    setStatus("Transferring and checking records…");
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: local, confirmed: true }),
      });
      if (response.status === 409) {
        setCloud(undefined);
        setStatus(
          "Cloud history differs. Reopen the preview to compare records.",
        );
        return;
      }
      if (!response.ok) throw new Error();
      const saved = validateMigration(await response.json());
      if (!sameContent(saved.data, local.data)) throw new Error();
      setCloud(saved);
      setStatus("Transfer verified");
    } catch {
      setRetry(true);
      setStatus("Transfer could not be verified. Your local copy is safe.");
    } finally {
      setBusy(false);
    }
  }
  if (migrated)
    return (
      <>
        <SyncControl />
        <a className={action} href="/">
          Return to local history
        </a>
      </>
    );
  return (
    <>
      <button className={action} onClick={preview} disabled={busy}>
        Migrate history
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="migration-title"
        className="m-auto max-h-[85vh] w-[32rem] overflow-auto rounded-card border border-border bg-surface p-5 text-sm text-ink-primary backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between">
          <h2 id="migration-title" className="text-lg font-semibold">
            Migrate preparation history
          </h2>
          <button className={action} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <p className="my-3 text-ink-secondary">
          Create a cloud copy. Edits sync when you open cloud history. Your
          original local history and unfinished assessments stay on this device.
        </p>
        <p role="status" className="my-3 font-medium">
          {status}
        </p>
        <div className="sticky top-0 flex flex-wrap gap-2 bg-surface py-2">
          {local && (
            <button className={action} onClick={() => backup(local)}>
              Download local backup
            </button>
          )}
          {local && cloud === null && (
            <button disabled={busy} className={action} onClick={transfer}>
              {retry ? "Retry transfer" : "Confirm transfer"}
            </button>
          )}
          {cloud && (
            <a className={action} href="/?workspace=cloud">
              Open cloud history
            </a>
          )}
        </div>
        {local && (
          <table className="w-full text-right tabular-nums">
            <thead>
              <tr>
                <th className="text-left">Records</th>
                <th>Local</th>
                <th>Cloud</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(local.counts).map(([key, value]) => (
                <tr key={key} className="border-t border-border">
                  <th
                    scope="row"
                    className="py-1 text-left font-normal capitalize"
                  >
                    {key.replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}
                  </th>
                  <td>{value}</td>
                  <td>
                    {cloud?.counts[key as keyof Migration["counts"]] ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </dialog>
    </>
  );
}
