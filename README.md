# Depth

**Redesign documentation** · [Product requirements](PRD.md) · [Design](DESIGN.md) · [Selected variants](design/SELECTIONS.md) · [Prototype gallery](design/index.html) · [Delivery plan](REDESIGN-ROADMAP.md)

A desktop study workspace for LeetCode. Pick the next problem, track how independently you solved it, and see what to revisit before your interview.

**288 practice problems** across **25 topics** and **46 subtopics**. Run Depth locally without an account. Solve on LeetCode and record the outcome in Depth.

[Quick start](#quick-start) · [First session](#your-first-session) · [Backups and sync](#backups-and-sync) · [Development](#development) · [Release status](RELEASE.md)

## Quick start

Use Node.js 24 with npm and a desktop browser.

```sh
git clone https://github.com/YashwanthDevelops/Depth.git
cd Depth
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The [practice curriculum](src/lib/curriculum/practice-curriculum.json) ships with the app. Local development needs no environment variables, database setup, or private research files.

## Your first session

1. Open **Today** and choose **Start session**. Pick a duration and timer. **Quick Start** uses the current queue. **Custom** lets you choose the problems.
2. Select **Open on LeetCode** to start timing. Keep the floating companion beside the problem, or choose **Separate window** if your browser lacks picture-in-picture support.
3. Record how the solve went, from **Could not solve** to **Confident and optimal**. Use **Adjust time** to correct an interruption. Pauses and breaks do not count toward active time.
4. End the session and check the summary. Return to **Today → History** for past sessions or **Revision** for problems due for review.

**Coverage** counts problems you've attempted, even if you couldn't solve them. **Independent** counts problems you've fully solved at least once without help. If you've attempted ten problems and solved six on your own, the other four are good candidates for revision.

## Find your next problem

| When you want to… | Open | What to do |
| --- | --- | --- |
| Understand prerequisites | **Roadmap** | Trace a topic in **Dependency**, or switch to **Study path** for the recommended order. Expand a topic to browse subtopics. |
| Practice a specific set | **All Problems** or **Collections** | Browse by topic or sequence, then group problems for a focused session. |
| Adapt the curriculum | **Curriculum** | Reorder topics, edit prerequisites, or add your own problems. |
| Plan around a deadline | **Planner** | Set up a study cycle and compare the forecast with your available time. |
| Revisit a weak spot | **Revision** or **Mistake Journal** | Work through due reviews and look back at mistakes from earlier attempts. |
| Save a technique | **Knowledge Base** | Keep notes, diagrams, Java templates, and flashcards near your practice history. |
| Check progress | **Analytics** or **Mocks** | Review practice trends or try a timed mock. Local mocks use fictional prompts. |

### Keyboard shortcuts

| Where | Keys | Action |
| --- | --- | --- |
| Workspace | `Ctrl+K` or `Cmd+K` | Open the command palette |
| Workspace | `/` | Search from the command palette |
| Workspace | `F` | Toggle focus mode |
| Roadmap | Arrow keys, `+` and `-` | Pan and zoom |
| Roadmap | `0` or `C` | Fit the graph or center the current topic |
| Solve session | `Space` or `N` | Pause or resume the timer, or focus the quick note |

## Backups and sync

**Local by default.** Depth saves study data in IndexedDB for the current browser profile and origin. Switching browsers, ports, or hostnames can make the workspace look empty. Return to the original address and profile before trying a restore.

**Before clearing site data or moving devices**, open **Data & Backups**. Export a JSON backup or choose **Export complete bundle** for a ZIP with attachments. Keep the download private. **Restore Backup** validates the file and previews what it will replace before you confirm.

**Optional private sync.** The [cloud setup guide](CLOUD.md) covers the single-owner Supabase workspace, Google sign-in, migration, and recovery. Leave all four cloud settings unset for local mode. Partial configuration blocks access. Signing out leaves local study data on the device, so use a trusted browser profile.

<details>
<summary>Provision private mocks</summary>

Apply the [Supabase migrations](supabase/migrations) in order. In a private checkout containing the research source, use Node.js 24 or newer to run `node scripts/validate-mocks.mjs`. With no arguments it reports counts only.

To provision the bank, pass a new file path outside the checkout as the sole argument. Store the validated JSON in the server-only `DEPTH_MOCK_BANK` secret. Never commit it or expose it through public environment variables. Keep its order stable during a cycle.

Sync the active plan before starting a scheduled mock. The original server deadline continues to run through interruptions. The start record stores timing and anonymous slot identifiers.

</details>

## Development

Depth uses Next.js 16 App Router, React 19, TypeScript, and Tailwind CSS 4. React Flow renders the roadmap and ELK computes the dependency layout. CodeMirror powers the Java editor and Mermaid renders diagrams.

| If you're changing… | Start here |
| --- | --- |
| Routes, authentication, or API handlers | [App Router](src/app) and [request proxy](src/proxy.ts) |
| Navigation and workspace state | [DepthShell](src/components/shell/depth-shell.tsx) |
| Graph layout and interaction | [Layout logic](src/lib/roadmap) and [roadmap components](src/components/roadmap) |
| Problem order and customizations | [Curriculum](src/lib/curriculum) |
| Review dates, attempts, or forecasts | [Learning rules](src/lib/learning) and [planner](src/lib/planner) |
| Persistence, backups, or sync | [Storage](src/lib/storage) and [database migrations](supabase/migrations) |

### Verification

```sh
npm test                         # Vitest unit and integration tests
npm run typecheck                # TypeScript
npm run build                    # Production build
npx playwright install chromium  # First browser test run
npm run test:e2e                 # Playwright against a production build
```

Keep ports **3150–3152** free for Playwright. It starts isolated local services for both local and cloud scenarios. Run the build and browser suite sequentially because both write to `.next`.

For a focused change, run a single [unit test](tests/unit) or [browser spec](tests/e2e).

```sh
npx vitest run tests/unit/spaced-repetition.test.ts
npm run test:e2e -- spaced-repetition-revision.spec.ts
```

See [GitHub Issues](https://github.com/YashwanthDevelops/Depth/issues) for current work and the [release checklist](RELEASE.md) for private deployment status.
