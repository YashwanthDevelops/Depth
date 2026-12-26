import { checkCatalog } from "@/lib/mocks/private-bank";
import type { NextRequest } from "next/server";
import { authenticateOwner, sessionCookie, supabase } from "@/lib/cloud";
import { validateMigration, type Migration } from "@/lib/storage/migration";

const syncPath = "/rest/v1/workspace_sync";
const migrationPath = "/rest/v1/workspace_migrations";
const privateNoStore = { "Cache-Control": "private, no-store" };

type WorkspaceSyncState = {
  owner: string;
  revision: number;
  snapshot: Migration | null;
};

function parseSyncRow(
  row: unknown,
  expectedOwner: string,
): WorkspaceSyncState {
  if (!row || typeof row !== "object") throw new Error("Invalid sync row");
  const { owner_id, revision, snapshot } = row as Record<string, unknown>;
  if (
    owner_id !== expectedOwner ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    throw new Error("Invalid sync row");
  }
  return {
    owner: expectedOwner,
    revision,
    snapshot: validateMigration(snapshot),
  };
}

async function readInitialMigration(token: string): Promise<Migration | null> {
  const response = await supabase(migrationPath + "?select=snapshot", token);
  if (!response.ok) throw new Error("Migration unavailable");
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length > 1)
    throw new Error("Invalid migration response");
  return rows.length ? validateMigration(rows[0].snapshot) : null;
}

async function readSyncState(
  token: string,
  owner: string,
): Promise<WorkspaceSyncState> {
  const response = await supabase(
    `${syncPath}?select=owner_id,revision,snapshot&owner_id=eq.${encodeURIComponent(owner)}`,
    token,
  );
  if (!response.ok) throw new Error("Sync unavailable");
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length > 1)
    throw new Error("Invalid sync response");
  if (rows.length === 1) return parseSyncRow(rows[0], owner);
  return {
    owner,
    revision: 0,
    snapshot: await readInitialMigration(token),
  };
}

async function compareAndSwap(
  token: string,
  owner: string,
  expectedRevision: number,
  snapshot: Migration,
): Promise<WorkspaceSyncState | null> {
  const nextRevision = expectedRevision + 1;
  const response =
    expectedRevision === 0
      ? await supabase(syncPath, token, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            owner_id: owner,
            revision: nextRevision,
            snapshot,
          }),
        })
      : await supabase(
          `${syncPath}?owner_id=eq.${encodeURIComponent(owner)}&revision=eq.${expectedRevision}&select=owner_id,revision,snapshot`,
          token,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Prefer: "return=representation",
            },
            body: JSON.stringify({
              revision: nextRevision,
              snapshot,
            }),
          },
        );
  if (response.status === 409) return null;
  if (!response.ok) throw new Error("Sync write failed");
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length > 1)
    throw new Error("Invalid sync response");
  if (rows.length === 0) {
    if (expectedRevision === 0) throw new Error("Invalid sync insert response");
    return null;
  }
  const saved = parseSyncRow(rows[0], owner);
  if (saved.revision !== nextRevision) throw new Error("Invalid sync revision");
  return saved;
}

type PutPayload =
  | { ok: true; revision: number; snapshot: Migration }
  | { ok: false; status: 400 | 403 };

function parsePutBody(body: unknown, authOwner: string): PutPayload {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return { ok: false, status: 400 };
  const { owner, revision, snapshot: rawSnapshot } = body as Record<
    string,
    unknown
  >;
  if (typeof owner !== "string" || !owner.trim())
    return { ok: false, status: 400 };
  if (owner !== authOwner) return { ok: false, status: 403 };
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    revision >= 2_147_483_647
  )
    return { ok: false, status: 400 };
  try {
    const snapshot = validateMigration(rawSnapshot);
    return { ok: true, revision, snapshot };
  } catch {
    return { ok: false, status: 400 };
  }
}

async function handle(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  try {
    const auth = await authenticateOwner(token);
    if (!token || auth.status !== 200)
      return new Response(null, { status: auth.status });
    if (!auth.owner) return new Response(null, { status: 503 });
    if (request.method === "GET") {
      return Response.json(await readSyncState(token, auth.owner), {
        headers: privateNoStore,
      });
    }
    if (request.headers.get("origin") !== process.env.DEPTH_ORIGIN)
      return new Response(null, { status: 403 });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return new Response(null, { status: 400 });
    }
    const parsed = parsePutBody(body, auth.owner);
    if (!parsed.ok) return new Response(null, { status: parsed.status });
    if (!checkCatalog(parsed.snapshot.data.curriculumOverlay?.questions ?? {})) return new Response(null, { status: 400 });
    const saved = await compareAndSwap(
      token,
      auth.owner,
      parsed.revision,
      parsed.snapshot,
    );
    if (!saved) return new Response(null, { status: 409, headers: privateNoStore });
    return Response.json(saved, { headers: privateNoStore });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export { handle as GET, handle as PUT };
