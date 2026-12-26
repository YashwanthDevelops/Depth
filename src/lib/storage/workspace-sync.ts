import { EMPTY_BACKUP_META, type DepthDataSnapshot } from "./backup-types";
import {
  prepareMigration,
  validateMigration,
  type Migration,
  sameContent,
} from "./migration";

export type Choice = "local" | "cloud";
export type Conflict = { path: string; local: unknown; cloud: unknown };
type Row = Record<string, unknown>;
const record = (v: unknown): v is Row =>
  !!v && typeof v === "object" && !Array.isArray(v);
const keys: Record<string, string> = {
  overrides: "questionId",
  noteDrafts: "noteId",
  theoryTimeRecords: "topicId",
  theoryOverrides: "topicId",
};

export function mergeWorkspace(
  base: DepthDataSnapshot,
  local: DepthDataSnapshot,
  cloud: DepthDataSnapshot,
  choice?: Choice,
) {
  const conflicts: Conflict[] = [];
  function merge(
    path: string,
    b: unknown,
    l: unknown,
    r: unknown,
    atomic = false,
  ): unknown {
    if (sameContent(l, r) || sameContent(b, r)) return l;
    if (sameContent(b, l)) return r;
    if (
      path.endsWith(".updatedAt") &&
      typeof l === "string" &&
      typeof r === "string"
    )
      return Date.parse(l) > Date.parse(r) ? l : r;
    if (
      path === "sessions.revision" &&
      typeof l === "number" &&
      typeof r === "number"
    )
      return Math.max(l, r);
    if (!atomic && Array.isArray(l) && Array.isArray(r) && Array.isArray(b)) {
      const key = keys[path] ?? "id";
      if (
        [...b, ...l, ...r].every(
          (row) => record(row) && typeof row[key] === "string",
        )
      ) {
        const index = (rows: Row[]) =>
          new Map(rows.map((row) => [row[key] as string, row]));
        const original = index(b),
          device = index(l),
          remote = index(r);
        return Array.from(new Set([...device.keys(), ...remote.keys()]), (id) =>
          merge(
            path + "/" + id,
            original.get(id),
            device.get(id),
            remote.get(id),
            !path.endsWith(".tasks"),
          ),
        ).filter((v) => v !== undefined);
      }
    }
    if (!atomic && record(l) && record(r) && record(b)) {
      return Object.fromEntries(
        Array.from(new Set([...Object.keys(l), ...Object.keys(r)]), (key) => {
          const field = path ? path + "." + key : key;
          return [
            key,
            merge(field, b[key], l[key], r[key], field === "sessions.active"),
          ];
        }).filter(([, v]) => v !== undefined),
      );
    }
    if (!choice) conflicts.push({ path, local: l, cloud: r });
    return choice === "cloud" ? r : l;
  }
  const data = merge("", base, local, cloud) as DepthDataSnapshot;
  // Finishing moves the same session from active to history. A conflict
  // resolution keeping it active must not count its intervals a second time.
  if (
    data.sessions.active &&
    data.sessions.history.some((s) => s.id === data.sessions.active?.id)
  ) {
    data.sessions = {
      ...data.sessions,
      history: data.sessions.history.filter(
        (s) => s.id !== data.sessions.active?.id,
      ),
    };
  }
  repairOrphanedLinks(data);
  return { data, conflicts };
}

function repairOrphanedLinks(data: DepthDataSnapshot) {
  const noteIds = new Set(data.notes.map((n) => n.id));
  data.noteDrafts = data.noteDrafts.filter((d) => noteIds.has(d.noteId));
  data.flashcardSchedules = data.flashcardSchedules.filter((c) =>
    noteIds.has(c.noteId),
  );
  const cardNotes = new Map(
    data.flashcardSchedules.map((c) => [c.id, c.noteId]),
  );
  data.flashcardReviews = data.flashcardReviews.filter(
    (r) => noteIds.has(r.noteId) && cardNotes.get(r.cardId) === r.noteId,
  );
  const folderIds = new Set(data.noteFolders.map((f) => f.id));
  data.noteFolders = data.noteFolders.map((f) =>
    f.parentId && (!folderIds.has(f.parentId) || f.parentId === f.id)
      ? { ...f, parentId: null }
      : f,
  );
  const sessionIds = new Set([
    ...data.sessions.history.map((s) => s.id),
    ...(data.sessions.active ? [data.sessions.active.id] : []),
  ]);
  data.attempts = data.attempts.map((a) => {
    if (!a.sessionId || sessionIds.has(a.sessionId)) return a;
    const { sessionId: _, ...rest } = a;
    return rest;
  });
  const attemptsById = new Map(data.attempts.map((a) => [a.id, a]));
  data.notes = data.notes.map((n) => {
    let next = n;
    if (next.folderId && !folderIds.has(next.folderId)) {
      next = { ...next, folderId: null };
    }
    const ctx = next.attemptContext;
    if (!ctx) return next;
    const attempt = ctx.attemptId ? attemptsById.get(ctx.attemptId) : undefined;
    const validAttempt =
      !ctx.attemptId ||
      (!!attempt &&
        (!next.questionId || attempt.questionId === next.questionId) &&
        (!ctx.sessionId || attempt.sessionId === ctx.sessionId));
    const validSession = !ctx.sessionId || sessionIds.has(ctx.sessionId);
    if (validAttempt && validSession) return next;
    const { attemptContext: _, ...rest } = next;
    return rest;
  });
}

export function preservePrivateDeviceData(
  checkpointData: DepthDataSnapshot,
  source: DepthDataSnapshot,
  local: DepthDataSnapshot,
): DepthDataSnapshot {
  const data = structuredClone(checkpointData);
  data.backupMeta = source.backupMeta;
  // Only released assessment material travels. Keep private device work intact.
  const planner = source.plannerState;
  if (planner) {
    const privateSessions =
      planner.mockSessions?.filter(
        (s) => !local.plannerState?.mockSessions?.some((r) => r.id === s.id),
      ) ?? [];
    if (privateSessions.length || planner.mockAssessmentDrafts?.length) {
      const target = data.plannerState ?? {
        ...planner,
        activeCycle: null,
        archivedCycles: [],
        mockHistory: [],
        mockReviewItems: [],
        mockSessions: [],
      };
      target.mockAssessmentDrafts = planner.mockAssessmentDrafts;
      target.mockSessions = [
        ...(target.mockSessions ?? []),
        ...privateSessions,
      ];
      data.plannerState = target;
    }
  }
  return data;
}

export interface Checkpoint {
  owner: string | null;
  revision: number;
  data: DepthDataSnapshot;
  syncedAt: string | null;
}
interface Remote {
  owner: string;
  revision: number;
  snapshot: Migration;
}
interface Transport {
  read(): Promise<Remote>;
  write(change: Remote): Promise<Remote>;
}
export async function restoreCloudWorkspace(
  base: Checkpoint,
  restoredSource: DepthDataSnapshot,
  transport: Transport,
  generateEpoch: () => string = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
): Promise<{ checkpoint: Checkpoint }> {
  const remote = await transport.read();
  if (!remote.owner || base.owner !== remote.owner)
    throw Error("Wrong account");
  if (!Number.isSafeInteger(remote.revision) || remote.revision < base.revision)
    throw Error("Invalid revision");

  const nowIso = new Date().toISOString();
  const cleaned = structuredClone(restoredSource);
  repairOrphanedLinks(cleaned);
  cleaned.backupMeta = {
    ...(cleaned.backupMeta ?? EMPTY_BACKUP_META),
    lastRestoreAt: nowIso,
    restoreEpoch: generateEpoch(),
  };
  const snapshot = prepareMigration(cleaned);
  const saved = await transport.write({ ...remote, snapshot });
  if (
    saved.owner !== remote.owner ||
    saved.revision <= remote.revision ||
    !sameContent(validateMigration(saved.snapshot).data, snapshot.data)
  ) {
    throw Error("Restore sync not confirmed");
  }
  return {
    checkpoint: {
      owner: saved.owner,
      revision: saved.revision,
      data: snapshot.data,
      syncedAt: nowIso,
    },
  };
}

export async function synchronize(
  base: Checkpoint,
  source: DepthDataSnapshot,
  transport: Transport,
  resolution?: { choice: Choice; conflicts: Conflict[]; revision: number },
) {
  const remote = await transport.read();
  if (!remote.owner || base.owner !== remote.owner)
    throw Error("Wrong account");
  if (!Number.isSafeInteger(remote.revision) || remote.revision < base.revision)
    throw Error("Invalid revision");
  const cloud = validateMigration(remote.snapshot).data;
  const local = prepareMigration(source).data;
  const baseEpoch = base.data.backupMeta?.restoreEpoch ?? null;
  const cloudEpoch = cloud.backupMeta?.restoreEpoch ?? null;
  if (cloudEpoch !== baseEpoch) {
    const discardedLocalChanges = !sameContent(
      { ...local, backupMeta: base.data.backupMeta },
      base.data,
    );
    return {
      kind: "restored" as const,
      checkpoint: {
        owner: remote.owner,
        revision: remote.revision,
        data: cloud,
        syncedAt: new Date().toISOString(),
      },
      discardedLocalChanges,
    };
  }
  local.backupMeta = base.data.backupMeta;
  const preview = mergeWorkspace(base.data, local, cloud);
  if (
    preview.conflicts.length &&
    (!resolution ||
      resolution.revision !== remote.revision ||
      !sameContent(resolution.conflicts, preview.conflicts))
  ) {
    return {
      kind: "conflict" as const,
      conflicts: preview.conflicts,
      revision: remote.revision,
    };
  }
  const merged = preview.conflicts.length
    ? mergeWorkspace(base.data, local, cloud, resolution?.choice).data
    : preview.data;
  const snapshot = prepareMigration(merged);
  const saved = sameContent(cloud, snapshot.data)
    ? remote
    : await transport.write({ ...remote, snapshot });
  if (
    saved.owner !== remote.owner ||
    saved.revision < remote.revision ||
    !sameContent(validateMigration(saved.snapshot).data, snapshot.data)
  )
    throw Error("Sync not confirmed");
  const checkpoint: Checkpoint = {
    owner: saved.owner,
    revision: saved.revision,
    data: snapshot.data,
    syncedAt: new Date().toISOString(),
  };
  return {
    kind: "saved" as const,
    checkpoint,
    changed: !sameContent(local, snapshot.data),
  };
}
