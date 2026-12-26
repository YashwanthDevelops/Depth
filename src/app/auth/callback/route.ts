import { NextResponse, type NextRequest } from "next/server";
import { ownerStatus, sessionCookie, supabase } from "@/lib/cloud";

export async function GET(request: NextRequest) {
  const origin = process.env.DEPTH_ORIGIN;
  if (!origin) return new NextResponse(null, { status: 503 });
  function finish(reason?: string) {
    const response = NextResponse.redirect(
      new URL(reason ? "/?auth=" + reason : "/", origin),
    );
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set("depth_pkce", "", { maxAge: 0, path: "/auth" });
    response.cookies.delete(sessionCookie);
    return response;
  }
  const params = request.nextUrl.searchParams;
  if (params.get("error") === "access_denied") return finish("cancelled");
  const auth_code = params.get("code");
  const code_verifier = request.cookies.get("depth_pkce")?.value;
  if (!auth_code || !code_verifier) return finish("failed");
  try {
    const result = await supabase("/auth/v1/token?grant_type=pkce", undefined, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code, code_verifier }),
    });
    if (!result.ok) return finish("failed");
    const { access_token, expires_in } = await result.json();
    const status = await ownerStatus(access_token);
    if (status !== 200) return finish(status === 403 ? "denied" : "failed");
    const response = finish();
    response.cookies.set(sessionCookie, access_token, {
      httpOnly: true,
      secure: origin.startsWith("https:"),
      sameSite: "lax",
      path: "/",
      maxAge: expires_in,
    });
    return response;
  } catch {
    return finish("failed");
  }
}
