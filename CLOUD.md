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

Choose **Cloud landing page** in the header. This overrides the local planner default across browsers. Sign in again when the access token expires. Sign-out clears this browser's session and requests local session revocation in Supabase. Use a trusted browser profile because local study data remains in IndexedDB.

## Transfer preparation history once

Apply [the history migration](supabase/migrations/202612270001_migration.sql) after the workspace migration. The owner can insert one snapshot and read it. Existing history cannot be replaced through this flow.

1. Finish any assessments and let pending saves complete. If the prototype uses another origin, export JSON in **Data & Backups** there and restore it in an empty browser profile on the private origin. Keep the original profile.
2. Select **Migrate history**. Compare local and cloud counts, download the local backup and choose **Confirm transfer**. The snapshot excludes unfinished assessments and unreleased prompts. If the connection drops, retry the same transfer. A different cloud snapshot blocks the write.
3. After verification, choose **Open cloud history**. In a fresh browser, sign in and choose **Migrate history** then **Open cloud history**. The first open checks the restored records in a separate IndexedDB database before showing the workspace. **Return to local history** opens the original database.

## Synchronize cloud history

Apply [the sync migration](supabase/migrations/202612270002_sync.sql) after the history migration. Open **Cloud history** on each device. The original local database stays independent. The initial transfer remains immutable and the sync table stores the latest confirmed revision per owner.

Use a trusted browser profile. After the first online load, reopen the same cloud history URL offline. Saved changes and the last confirmed version remain in IndexedDB. Reconnect or select **Sync now**. If the session expired, sign in again as the same owner and reopen cloud history. Signing out clears the cached cloud shell and preserves pending records in the device database.

When the same record was edited or deleted elsewhere, expand **This device** and **Cloud** to compare. **Keep this device** or **Use cloud** applies to all listed conflicts. Independent records merge automatically. The app reloads after importing remote changes to rebuild study queues and summaries.

Sync transfers a JSON snapshot including inline attachments. If a request exceeds host limits, the device keeps its changes. Export a backup before clearing any browser storage.

## Verification

Run `npx vitest run tests/unit/cloud` for endpoint and isolated PostgreSQL role tests. Run `npm run test:e2e -- cloud.spec.ts` for separate browser contexts with seeded sessions and a local Auth and REST fixture. Ports 3150 through 3152 must be available.

Before deployment, check Google consent, cancellation and a different account on the target project. Save All Problems as the owner, sign in from a fresh profile and confirm it opens. Sign out, go back and reload. Confirm the workspace stays locked.
