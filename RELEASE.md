# Depth v1 release decision · 2026-12-27

**Hold Phase 4** ([#58](https://github.com/YashwanthDevelops/Depth/issues/58), parent #51).
Local candidate `4fbfe06c09c1c77ab17935f4ade3ab844547b68b`. No production
revision or deployment was verified. The GitHub source is public, the configured
origin is local and no authenticated hosting or database management session
was available. Keep the owner workspace untouched.

## Cost check before deployment

Assume personal, noncommercial use by one owner on two devices over 30 days.
These are estimates. Check actual account consumption and project availability
before provisioning. Stop if the remaining free allowance is insufficient.

| Resource | Expected use | Published allowance |
| --- | --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | Two cold loads/day at 10 MB each plus 100 responses/day at 0.5 MB each give 2.1 GB/month. The local static build totals 8.42 MB. | 100 GB fast transfer |
| Vercel requests | 200 asset requests and 100 function calls/day give 9,000 requests and 3,000 invocations/month | 1 million requests and 1 million invocations |
| [Supabase Free](https://supabase.com/pricing) | 100 reads/day at 0.5 MB each give 1.5 GB/month uncached. Budget 50 MB for the original snapshot, latest state, auth, mock records and indexes. | 5 GB egress, 500 MB database |
| Storage and reminders | Local backup downloads use no hosted file storage. Browser notifications require permission and an active app. No scheduled server jobs, email or paid delivery. | 1 GB Supabase file storage |

Measure real snapshot sizes, including any embedded attachments, and request
frequency during rehearsal. At 2 MB per read the same traffic needs 6 GB/month
and exceeds free egress. Do not enable billing to proceed.

## Private deployment and rehearsal

1. Use an access-restricted source copy of the reviewed revision. Export only
   tracked files with `git archive`. Exclude local environment files, research,
   backups and generated bank material. Keep deployment logs private.
2. Use a dedicated empty Supabase project for rehearsal. Apply all four
   migrations in filename order, including the mock migration. Follow
   [owner setup](CLOUD.md) for the Google client, Supabase callback, exact
   HTTPS app origin and owner restriction. Verify the project is isolated
   before transferring or restoring anything.
3. Configure the four server variables in CLOUD.md and `DEPTH_MOCK_BANK`
   in the target environment only. Supply the validated JSON through a
   private channel. Never use a public prefix or service role key. Block
   traffic until configuration is complete because absent auth settings
   enable local mode. Repeat with production settings on the private target.
4. Record the deployed SHA and date. Use clean profiles with tracing, screenshots
   and network recording disabled. Use fictional assessments and synthetic
   history for writes. On a populated owner project limit checks to read-only
   verification. Never restore rehearsal data over live records.

## Evidence

Local checks require exit zero. Local browser tests use isolated services
and seeded sessions. Every deployed check below remains pending.

- `npm test` passed 317 tests across 64 files. `npm run typecheck` and
  `npm run build` exited 0.
- `npm run test:e2e` exited 0 with 80 Chromium tests passed in 4.2 minutes.
  Isolated tests covered access denial, sign-out, migration retries, offline
  convergence, backup recovery, reminder permissions, study and mock flows.
  They did not exercise live Google consent or a second physical device.
- `node scripts/validate-mocks.mjs` matched the expected 54 distinct entries,
  27 ordered pairs and zero practice overlaps locally.

| Check | Expected result on the deployed app |
| --- | --- |
| Owner and access denial | Cancel Google consent and try a different account. Neither opens the workspace. Sign in as owner, save a preference and reopen it in a clean profile. Sign out, go back and reload. Protected reads remain denied. |
| Private mocks | Revalidate deployed counts against the local totals. Inspect pre-start responses, static assets, caches and exports for zero unreleased entries. Reject anonymous and early requests. Starting an eligible fictional pair releases only that pair. Retry, reload, submit and assess it. Record counts only. |
| Migration and study | Back up synthetic local history, interrupt and retry migration, then compare counts. Reopen on device B. Complete a study activity on A and verify one matching attempt and time total on B. |
| Offline reconciliation | Restart offline, edit on both devices and reconnect. Resolve conflicts and verify identical totals after reload. |
| Recovery | Round-trip a bundle into an isolated workspace. Compare counts and attachment integrity. Reject a damaged bundle and verify an older offline client cannot overwrite the restore. |
| Reminders | Check default, denied, granted and revoked permissions. Expect in-app fallback without permission and one notification per due reminder when enabled. |

## Rollback

Restrict traffic and pause writes on all clients. Preserve pending local work
and a verified pre-change bundle. Restore the last known compatible private
deployment and its matching environment. If none exists, keep access disabled.
Check schema compatibility before reconnecting clients. Avoid reversing live
migrations blindly. Rehearse recovery in an empty project using the
[restore procedure](CLOUD.md#back-up-and-restore-the-cloud-workspace).
Verify counts, attachments, access denial and stale-client handling before
resuming sync. Record the recovered revision and repeat the gate.
