# Depth

Depth is a personal desktop DSA roadmap and spaced-practice companion. It helps you decide what to practice next, open problems on LeetCode, and track progress on your current pass separately from prior solves.

## Current Status (Phase 1 Prototype)

- **Dark desktop shell** — Monochrome interface (`#080808` canvas, `#121212` surfaces, `#FAFAFA` / `#A3A3A3` typography) with Geist Sans for labels, Geist Mono for figures, reduced-motion transitions, a collapsible left navigation rail, and an independent right context panel (`Today` / topic details).
- **Interactive roadmap canvas** — React Flow canvas laid out with ELK.js, currently launching with the interactive **Arrays** topic (`Topic 01`), click and keyboard (`Enter`) selection, and detail inspection.
- **Complete practice curriculum browser (`All Problems`)** —
  - Reconciles **25 topics**, **46 subtopics**, and **288 unique practice questions** across 6 regions in both **Original sequence (`#1–#288`)** and **By topic** views.
  - Flags **30 prior solves** with `Review` badges without crediting this pass (`0 / 288`).
  - Keeps practice item `#101` (`LC 1044`) in **Strings → Exact matching** with its **Binary search** dependency cue, recommends it immediately after `#100` in sequence order, and counts it once.
  - Enforces a server-side **practice-only allowlist** (`288` LeetCode IDs) so reserved assessments remain excluded from public assets, client payloads, fixtures, logs, and test reports.

## Tech Stack

- **Framework:** Next.js 16 (App Router) & React 19
- **Language:** TypeScript
- **Styling & UI:** Tailwind CSS v4, shadcn/ui primitives, Lucide icons, Geist & Geist Mono, Motion
- **Graph & Layout:** React Flow (`@xyflow/react`) & ELK.js (`elkjs`)
- **Testing:** Vitest (unit) & Playwright (end-to-end)

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a desktop browser.

> **Curriculum source:** Depth reads the local `DSA-Library-V2.md` file on the server through a strict practice-only allowlist. The source file is never modified or placed in `public/`.

## Verification Commands

```bash
# Unit tests (Vitest)
npm test

# Static typecheck
npm run typecheck

# Production build
npm run build

# End-to-end browser verification (Playwright)
npm run test:e2e
```

## Project Structure

```text
src/
├── app/                         # Next.js App Router layout, styles, and entry page
├── components/
│   ├── curriculum/              # Practice curriculum browser, sequence table, topic list, badges
│   ├── roadmap/                 # React Flow roadmap canvas and topic node
│   ├── shell/                   # Desktop shell, Today panel, and topic detail panel
│   └── ui/                      # Shared UI primitives (Badge, Button)
└── lib/
    ├── curriculum/              # Practice-only allowlist, parser, loader, roadmap graph metadata
    ├── roadmap/                 # ELK.js graph layout
    └── utils.ts
tests/
├── unit/                        # Vitest unit tests for parser, allowlist, and ELK layout
└── e2e/                         # Playwright E2E specs for shell launch and curriculum browsing
```

## Roadmap & Tracking

Active tickets and milestones are tracked in [Depth GitHub Issues](https://github.com/YashwanthDevelops/Depth/issues).
