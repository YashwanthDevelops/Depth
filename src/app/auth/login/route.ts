import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

export function GET() {
  const origin = process.env.DEPTH_ORIGIN;
  if (
    !origin ||
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_PUBLISHABLE_KEY ||
    !process.env.DEPTH_OWNER_EMAIL
  )
    return new Response("Workspace configuration incomplete.", { status: 503 });
  const verifier = randomBytes(48).toString("base64url");
  const url = new URL("/auth/v1/authorize", process.env.SUPABASE_URL);
  url.search = new URLSearchParams({
    provider: "google",
    redirect_to: origin + "/auth/callback",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "s256",
    prompt: "select_account",
  }).toString();
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set("depth_pkce", verifier, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/auth",
    maxAge: 600,
  });
  return response;
}
