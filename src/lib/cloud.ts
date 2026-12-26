import { startViews, type WorkspaceRepository } from "./storage/workspace";
export const sessionCookie = "depth_session";
export function cloudEnabled() {
  return Boolean(
    process.env.SUPABASE_URL ||
    process.env.DEPTH_OWNER_EMAIL ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.DEPTH_ORIGIN,
  );
}

export function supabase(path: string, token?: string, init?: RequestInit) {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key || !process.env.SUPABASE_URL)
    throw new Error("Cloud configuration missing");
  return fetch(process.env.SUPABASE_URL + path, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: {
      apikey: key,
      ...(token && { Authorization: "Bearer " + token }),
      ...init?.headers,
    },
  });
}

export type OwnerAuth =
  | { status: 200; owner: string | null }
  | { status: 401 | 403 | 503 };

export async function authenticateOwner(token?: string): Promise<OwnerAuth> {
  if (!token) return { status: 401 };
  const email = process.env.DEPTH_OWNER_EMAIL?.trim().toLowerCase();
  if (!email) return { status: 503 };
  const response = await supabase("/auth/v1/user", token);
  if (!response.ok) return { status: response.status >= 500 ? 503 : 401 };
  const user = await response.json();
  const google = user.identities?.some(
    (identity: {
      provider: string;
      identity_data?: { email?: string; email_verified?: boolean };
    }) =>
      identity.provider === "google" &&
      identity.identity_data?.email_verified === true &&
      identity.identity_data.email?.toLowerCase() === email,
  );
  if (
    !user.email_confirmed_at ||
    user.email?.toLowerCase() !== email ||
    user.app_metadata?.provider !== "google" ||
    !google
  ) {
    return { status: 403 };
  }
  const owner =
    typeof user.id === "string" &&
    user.id.length > 0 &&
    user.id.trim() === user.id
      ? user.id
      : null;
  return { status: 200, owner };
}

export async function ownerStatus(token?: string) {
  return (await authenticateOwner(token)).status;
}

export function workspaceRepository(token: string): WorkspaceRepository {
  const path = "/rest/v1/workspace_preferences";
  return {
    async getLandingPage() {
      const result = await supabase(path + "?select=landing_page", token);
      if (!result.ok) throw new Error("Read failed");
      const [row] = await result.json();
      if (!row) return null;
      if (!startViews.includes(row.landing_page))
        throw new Error("Invalid landing page");
      return row.landing_page;
    },
    async saveLandingPage(landing_page) {
      const result = await supabase(path, token, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify({ singleton: true, landing_page }),
      });
      if (!result.ok) throw new Error("Save failed");
    },
  };
}
