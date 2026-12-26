import { NextResponse } from "next/server";
import { cloudEnabled } from "@/lib/cloud";

export function proxy() {
  const response = NextResponse.next();
  if (!cloudEnabled()) response.headers.set("X-Depth-Offline", "local");
  return response;
}
export const config = { matcher: "/" };
