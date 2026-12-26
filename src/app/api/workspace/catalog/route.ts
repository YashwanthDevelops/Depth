import type { NextRequest } from "next/server";
import { authenticateOwner, sessionCookie } from "@/lib/cloud";
import { checkCatalog } from "@/lib/mocks/private-bank";

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const respond = (status: number) => new Response(null, { status, headers });
  try {
    const token = request.cookies.get(sessionCookie)?.value;
    const auth = await authenticateOwner(token);
    if (!token || auth.status !== 200) return respond(auth.status);
    if (
      !auth.owner ||
      request.headers.get("origin") !== process.env.DEPTH_ORIGIN
    )
      return respond(403);
    const body = await request.json().catch(() => null);
    if (
      !Array.isArray(body?.catalog) ||
      body.catalog.some((q: unknown) => !q || typeof q !== "object")
    )
      return respond(400);
    return respond(checkCatalog(body.catalog) ? 204 : 400);
  } catch {
    return respond(503);
  }
}
