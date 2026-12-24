## Folder & Doc Map

- App code: `src/` (`src/app/` Next.js App Router pages & layout, `src/components/` UI and roadmap shell, `src/lib/` curriculum parsing and ELK layout).
- Tests: `tests/unit/` (Vitest) and `tests/e2e/` (Playwright).
- Source research: `DSA-Library-V2.md` at the repo root.
- Root specs: `PRD.md` (scope), `DESIGN.md` (UI), `ARCHITECTURE.md` (system and data), `ROADMAP.md` (curriculum), `LEARNING-ENGINE.md` (learning rules), `IMPLEMENTATION.md` (phase gates).
- Tickets: [Depth GitHub Issues](https://github.com/YashwanthDevelops/Depth/issues).
- Read the current ticket and only the docs relevant to it.

## Verification Commands

- Tests: `npm test` (single test file: `npx vitest run <path>`)
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- App verification: `npm run test:e2e`
- Nothing is done without real passing output from every applicable check.

## Workflow & Model/Skill Rules

- Work on one ticket per session. Keep future phases out of scope.
- Use the `tdd` skill for logic changes and bug fixes.
- Use the `blast-radius` skill before editing shared schemas or core modules.

## Non-Negotiable Guardrails

- Preserve `DSA-Library-V2.md` unchanged. Never expose blind questions in fixtures, screenshots, logs or test reports.
- Respect the v1 Out of Scope section in `PRD.md`.
- Never fabricate passing output or report skipped checks as passed.
- If a ticket conflicts with a spec, stop and ask before proceeding.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
