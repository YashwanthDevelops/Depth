import { checkCatalog } from "@/lib/mocks/private-bank";
import type { NextRequest } from "next/server";
import { authenticateOwner, sessionCookie, supabase } from "@/lib/cloud";
import {
  validateMigration,
  sameContent,
  type Migration,
} from "@/lib/storage/migration";

const path = "/rest/v1/workspace_migrations";
async function read(token: string) {
  const response = await supabase(path + "?select=snapshot", token);
  if (!response.ok) throw new Error("Migration unavailable");
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length > 1)
    throw new Error("Invalid response");
  return rows.length ? validateMigration(rows[0].snapshot) : null;
}

async function handle(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  try {
    const auth = await authenticateOwner(token);
    if (!token || auth.status !== 200)
      return new Response(null, { status: auth.status });
    if (request.method === "GET")
      return Response.json(await read(token), {
        headers: {
          "Cache-Control": "private, no-store",
          ...(auth.owner && { "X-Depth-Owner": auth.owner }),
        },
      });
    if (request.headers.get("origin") !== process.env.DEPTH_ORIGIN)
      return new Response(null, { status: 403 });
    let snapshot: Migration;
    try {
      const body = await request.json();
      if (body.confirmed !== true) throw new Error();
      snapshot = validateMigration(body.snapshot);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (!checkCatalog(snapshot.data.curriculumOverlay?.questions ?? {})) return new Response(null, { status: 400 });
    let saved = await read(token);
    if (!saved) {
      const result = await supabase(path, token, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates",
        },
        body: JSON.stringify({ singleton: true, snapshot }),
      });
      if (!result.ok) throw new Error("Could not commit");
      saved = await read(token);
    }
    if (!saved || !sameContent(snapshot.data, saved.data))
      return new Response(null, { status: 409 });
    return Response.json(saved, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export { handle as GET, handle as PUT };
