import { MemoryDepthRepository } from "@/lib/storage/repository";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";
import {
  mergeWorkspace,
  preservePrivateDeviceData,
  restoreCloudWorkspace,
  synchronize,
  type Checkpoint,
} from "@/lib/storage/workspace-sync";
import { prepareMigration } from "@/lib/storage/migration";
import { createSession } from "@/lib/learning/solve-session";
import { sanitizePlannerState } from "@/lib/planner/types";
import { expect, test } from "vitest";

const now = "2026-12-20T10:00:00.000Z";
const note = createBlankNote({ id: "n", title: "Original", nowIso: now });
const attempt = {
  id: "a",
  questionId: "lc-1",
  leetcodeId: 1,
  outcome: "confident_and_optimal" as const,
  recordedAt: now,
};

test("independent note and attempt edits converge once after lost acknowledgement", async () => {
  const base = await new MemoryDepthRepository().exportAllData();
  const local = { ...base, attempts: [attempt] };
  const cloud = { ...base, notes: [note] };
  const first = mergeWorkspace(base, local, cloud);
  expect(first.conflicts).toEqual([]);
  expect(first.data.notes).toEqual([note]);
  expect(mergeWorkspace(base, local, first.data).data.attempts).toEqual([
    attempt,
  ]);
});
test.each([[], [{ ...note, title: "Online" }]])(
  "concurrent deletion or edit requires a choice and preserves unrelated work (%#)",
  async (...rows) => {
    const base = {
      ...(await new MemoryDepthRepository().exportAllData()),
      notes: [note],
    };
    const local = {
      ...base,
      notes: [{ ...note, title: "Offline" }],
      attempts: [attempt],
    };
    const cloud = { ...base, notes: [...rows, { ...note, id: "other" }] };
    const result = mergeWorkspace(base, local, cloud);
    expect(result.conflicts).toHaveLength(1);
    expect(
      mergeWorkspace(base, local, cloud, "local").data.notes.map(
        (n) => n.title,
      ),
    ).toEqual(["Offline", "Original"]);
    expect(mergeWorkspace(base, local, cloud, "cloud").data).toEqual({
      ...cloud,
      attempts: [attempt],
    });
  },
);

test("a changed login cannot receive queued work or advance its checkpoint", async () => {
  const base = await new MemoryDepthRepository().exportAllData();
  const checkpoint: Checkpoint = {
    owner: "original",
    revision: 1,
    data: base,
    syncedAt: null,
  };
  let sent = false;
  const work = synchronize(
    checkpoint,
    { ...base, attempts: [attempt] },
    {
      read: async () => ({
        owner: "someone-else",
        revision: 1,
        snapshot: prepareMigration(base),
      }),
      write: async () => {
        sent = true;
        throw Error();
      },
    },
  );
  await expect(work).rejects.toThrow(/account/);
  expect(sent).toBe(false);
});
test("reconnecting publishes the offline attempt alongside the online note and retries without another write", async () => {
  const data = await new MemoryDepthRepository().exportAllData();
  const base = { owner: "owner", revision: 0, data, syncedAt: null };
  const source = { ...data, attempts: [attempt] };
  let server = {
    owner: "owner",
    revision: 1,
    snapshot: prepareMigration({ ...data, notes: [note] }),
  };
  const transport = {
    read: async () => server,
    write: async (change: typeof server) =>
      (server = { ...change, revision: change.revision + 1 }),
  };
  await synchronize(base, source, transport);
  const result = await synchronize(base, source, transport);
  expect(server.revision).toBe(2);
  expect(server.snapshot.data.attempts).toHaveLength(1);
  expect(result).toMatchObject({
    kind: "saved",
    changed: true,
    checkpoint: { data: { notes: [note] } },
  });
});
test("preference timestamps do not turn independent edits into conflicts", async () => {
  const shellPreferences = {
    railExpanded: false,
    rightPanelWidth: 360,
    minimapVisible: false,
    updatedAt: now,
  };
  const data = {
    ...(await new MemoryDepthRepository().exportAllData()),
    shellPreferences,
  };
  const result = mergeWorkspace(
    data,
    {
      ...data,
      shellPreferences: {
        ...shellPreferences,
        railExpanded: true,
        updatedAt: "2026-12-21T00:00:00Z",
      },
    },
    {
      ...data,
      shellPreferences: {
        ...shellPreferences,
        minimapVisible: true,
        updatedAt: "2026-12-22T00:00:00Z",
      },
    },
  );
  expect(result.conflicts).toEqual([]);
  expect(result.data.shellPreferences).toMatchObject({
    railExpanded: true,
    minimapVisible: true,
  });
});

test("choosing an active edit over a concurrent finish keeps one session and one interval", async () => {
  const data = await new MemoryDepthRepository().exportAllData();
  const session = createSession("session", ["lc-1"], 0);
  const base = {
    ...data,
    sessions: { ...data.sessions, active: session, revision: 1 },
  };
  const interval = {
    question: "lc-1",
    kind: "New work" as const,
    start: 0,
    end: 60000,
  };
  const edited = { ...session, intervals: [interval] };
  const local = {
    ...base,
    sessions: { ...base.sessions, active: edited, revision: 2 },
  };
  const cloud = {
    ...base,
    sessions: {
      ...base.sessions,
      active: null,
      revision: 3,
      history: [{ ...edited, ended: 60000 }],
    },
  };
  expect(mergeWorkspace(base, local, cloud).conflicts).toHaveLength(1);
  const result = mergeWorkspace(base, local, cloud, "local").data;
  expect(result.sessions.history).toHaveLength(0);
  expect(result.sessions.active?.intervals).toEqual([interval]);
  expect(prepareMigration(result).data.sessions.active?.id).toEqual("session");
});

test("unbound offline work cannot be claimed by whichever account reconnects first", async () => {
  const data = await new MemoryDepthRepository().exportAllData();
  const base = { data, owner: null, revision: 0, syncedAt: null };
  const source = { ...data, attempts: [attempt] };
  let writes = 0;
  await expect(
    synchronize(base, source, {
      read: async () => ({
        owner: "different",
        revision: 0,
        snapshot: prepareMigration(data),
      }),
      write: async (change) => {
        writes++;
        return { ...change, revision: 1 };
      },
    }),
  ).rejects.toThrow(/account/);
  expect(writes).toBe(0);
});

test("concurrent note/folder/session deletions repair orphaned links instead of trapping sync", async () => {
  const data = await new MemoryDepthRepository().exportAllData();
  const parentFolder = {
    id: "folder-parent",
    name: "Parent",
    parentId: null,
    createdAt: now,
    updatedAt: now,
  };
  const childFolder = {
    id: "folder-child",
    name: "Child",
    parentId: "folder-parent",
    createdAt: now,
    updatedAt: now,
  };
  const session = createSession("sess-1", ["lc-1"], 0);
  const base = {
    ...data,
    notes: [note],
    noteFolders: [parentFolder],
    sessions: { ...data.sessions, active: session, revision: 1 },
  };
  const local = {
    ...base,
    noteDrafts: [
      {
        noteId: note.id,
        baseRevision: 1,
        title: "Draft",
        markdown: "Draft edit",
        sections: {},
        approaches: [],
        tags: [],
        savedAt: "2026-12-21T00:00:00.000Z",
      },
    ],
    noteFolders: [parentFolder, childFolder],
    attempts: [{ ...attempt, sessionId: session.id }],
    sessions: {
      ...base.sessions,
      active: {
        ...session,
        attempts: [{ ...attempt, sessionId: session.id }],
      },
      revision: 2,
    },
  };
  const cloud = {
    ...base,
    notes: [],
    noteFolders: [],
    sessions: { ...base.sessions, active: null, revision: 2 },
  };

  const merged = mergeWorkspace(base, local, cloud, "cloud").data;
  expect(merged.noteDrafts).toEqual([]);
  expect(merged.noteFolders).toEqual([
    expect.objectContaining({ id: "folder-child", parentId: null }),
  ]);
  expect(merged.attempts).toEqual([
    expect.objectContaining({ id: attempt.id }),
  ]);
  expect(merged.attempts[0]?.sessionId).toBeUndefined();
  expect(prepareMigration(merged).data.attempts).toHaveLength(1);
});

test("preservePrivateDeviceData keeps local unreleased mock drafts even when cloud plannerState is null", async () => {
  const data = await new MemoryDepthRepository().exportAllData();
  const basePlanner = sanitizePlannerState({}, "2026-12-20")!;
  const draft = {
    sessionId: "private-mock",
    slotId: "slot-1",
    cycleId: "cycle-1",
    updatedAt: now,
    items: [],
  };
  const source = {
    ...data,
    plannerState: {
      ...basePlanner,
      mockAssessmentDrafts: [draft],
    } as unknown as NonNullable<typeof data.plannerState>,
  };
  const local = prepareMigration(source).data;
  const synced = { ...local, plannerState: null };
  const merged = preservePrivateDeviceData(synced, source, local);
  expect(merged.plannerState?.mockAssessmentDrafts).toEqual([draft]);
});

test("restoreCloudWorkspace writes restored snapshot with new epoch and prevents stale client from overwriting or replaying obsolete changes", async () => {
  const empty = await new MemoryDepthRepository().exportAllData();
  const initialData = prepareMigration({ ...empty, notes: [note] }).data;
  let remote = {
    owner: "owner-1",
    revision: 2,
    snapshot: prepareMigration(initialData),
  };
  let writeCount = 0;
  const transport = {
    async read() {
      return remote;
    },
    async write(change: typeof remote) {
      writeCount += 1;
      remote = { ...change, revision: change.revision + 1 };
      return remote;
    },
  };

  // Device B is stale at revision 2 with offline pending changes
  const staleBase: Checkpoint = {
    owner: "owner-1",
    revision: 2,
    data: initialData,
    syncedAt: now,
  };
  const staleLocalSource = {
    ...initialData,
    notes: [{ ...note, title: "Stale Offline Edit" }],
    attempts: [attempt],
  };

  // Device A restores an older/clean backup that has a different note and an attachment
  const restoredSource = {
    ...empty,
    notes: [createBlankNote({ id: "restored-note", title: "Restored Note", nowIso: now })],
  };
  const restored = await restoreCloudWorkspace(
    { owner: "owner-1", revision: 2, data: initialData, syncedAt: now },
    restoredSource,
    transport,
    () => "epoch-restore-1",
  );
  expect(restored.checkpoint.revision).toBe(3);
  expect(restored.checkpoint.data.backupMeta?.restoreEpoch).toBe("epoch-restore-1");
  expect(writeCount).toBe(1);

  // When stale Device B reconnects, synchronize must NOT write stale changes to cloud
  const writesBefore = writeCount;
  const syncResult = await synchronize(staleBase, staleLocalSource, transport);
  expect(writeCount).toBe(writesBefore);
  expect(syncResult.kind).toBe("restored");
  if (syncResult.kind !== "restored") return;
  expect(syncResult.discardedLocalChanges).toBe(true);
  expect(syncResult.checkpoint.revision).toBe(3);
  expect(syncResult.checkpoint.data.notes.map((n) => n.title)).toEqual(["Restored Note"]);
  expect(syncResult.checkpoint.data.attempts).toEqual([]);

  // After Device B adopts the restored checkpoint, normal sync resumes
  const nextEdit = {
    ...syncResult.checkpoint.data,
    attempts: [attempt],
  };
  const resumed = await synchronize(syncResult.checkpoint, nextEdit, transport);
  expect(resumed.kind).toBe("saved");
  expect(writeCount).toBe(writesBefore + 1);
});
