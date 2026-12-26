# Private workspace setup

Use a dedicated Supabase project and a fresh HTTPS origin. The migration restricts registration for the entire project. Keep the project private while configuring it.

1. Apply [the workspace migration](supabase/migrations/202612260001_workspace.sql) through the Supabase SQL editor or migration tooling. Set the owner from the SQL editor, replacing the example address.

   ```sql
   insert into depth_private.owner (email) values ('owner@example.org');
   ```

2. Enable only Google in Supabase Auth. Configure the Google OAuth client with the callback URL shown by Supabase. Allow the exact app redirect URL `https://depth.example/auth/callback` in Supabase. Allow account creation for the first owner login. The database trigger rejects other addresses. Disable new signups after onboarding.
3. Configure these server environment variables and restart Next.js.

   ```dotenv
   DEPTH_ORIGIN=https://depth.example
   DEPTH_OWNER_EMAIL=owner@example.org
   SUPABASE_URL=https://project-ref.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
   ```

Use origins without trailing slashes. The owner addresses must match. No service role key is needed. With all four variables absent the local prototype remains available without sign-in. Partial configuration blocks the workspace.

Choose **Cloud landing page** in the header. This overrides the local planner default across browsers. Study history stays in the current browser. Sign in again when the access token expires. Sign-out clears this browser's session and requests local session revocation in Supabase. Use a trusted browser profile because local study data remains in IndexedDB.

## Verification

Run `npx vitest run tests/unit/cloud` for endpoint and isolated PostgreSQL role tests. Run `npm run test:e2e -- cloud.spec.ts` for separate browser contexts with seeded sessions and a local Auth and REST fixture. Ports 3150 through 3152 must be available.

Before deployment, check Google consent, cancellation and a different account on the target project. Save All Problems as the owner, sign in from a fresh profile and confirm it opens. Sign out, go back and reload. Confirm the workspace stays locked.
