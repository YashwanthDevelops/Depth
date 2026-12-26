import type { NextRequest } from "next/server";
import { authenticateOwner, sessionCookie, supabase } from "@/lib/cloud";
import { privateBank } from "@/lib/mocks/private-bank";

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const deny = (status: number) => new Response(null, { status, headers });
  try {
    const token = request.cookies.get(sessionCookie)?.value;
    const auth = await authenticateOwner(token);
    if (!token || auth.status !== 200) return deny(auth.status);
    if (
      !auth.owner ||
      request.headers.get("origin") !== process.env.DEPTH_ORIGIN
    )
      return deny(403);
    const { slotId, catalog } = await request.json();
    if (Array.isArray(catalog) && slotId === undefined) {
      privateBank(catalog);
      return deny(204);
    }
    if (typeof slotId !== "string" || !slotId) return deny(400);
    const bank = privateBank();
    const result = await supabase("/rest/v1/rpc/start_mock", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requested_slot: slotId }),
    });
    if (!result.ok) return deny(503);
    const sitting = await result.json();
    if (!sitting) return deny(409);
    const { pairOrder, startedAtMs, durationMinutes } = sitting;
    const pair = bank[pairOrder - 1];
    if (
      !pair ||
      pair.order !== pairOrder ||
      !Number.isSafeInteger(startedAtMs) ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 15 ||
      durationMinutes > 240
    )
      return deny(503);
    if (Date.now() >= startedAtMs + durationMinutes * 60000) return deny(410);
    const prompts = pair.items.map(
      ({ slug }) => "https://leetcode.com/problems/" + slug + "/",
    );
    return Response.json(
      { pairOrder, startedAtMs, durationMinutes, prompts },
      { headers },
    );
  } catch {
    return deny(503);
  }
}
