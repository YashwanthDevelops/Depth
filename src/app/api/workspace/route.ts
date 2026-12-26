import { NextResponse, type NextRequest } from "next/server";
import {
  ownerStatus,
  sessionCookie,
  supabase,
  workspaceRepository,
} from "@/lib/cloud";
import { startViews } from "@/lib/storage/workspace";

async function workspace(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  try {
    const status = await ownerStatus(token);
    if (!token || status !== 200) return new Response(null, { status });
    const repo = workspaceRepository(token);
    if (request.method === "GET")
      return Response.json(await repo.getLandingPage(), {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (request.headers.get("origin") !== process.env.DEPTH_ORIGIN)
      return new Response(null, { status: 403 });
    const view = await request.json().catch(() => null);
    if (!startViews.includes(view)) return new Response(null, { status: 400 });
    await repo.saveLandingPage(view);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
export { workspace as GET, workspace as PUT };

export async function DELETE(request: NextRequest) {
  if (request.headers.get("origin") !== process.env.DEPTH_ORIGIN)
    return new Response(null, { status: 403 });
  const token = request.cookies.get(sessionCookie)?.value;
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(sessionCookie);
  if (token)
    await supabase("/auth/v1/logout?scope=local", token, {
      method: "POST",
    }).catch(() => null);
  return response;
}
