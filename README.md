# Depth

Depth is a personal desktop DSA roadmap and practice companion. It helps you decide what to practice next, open problems directly on LeetCode, and track progress on your current pass separately from prior solves.

## Features

- **Dark desktop shell & focus mode** — Refined dark palette (`#0B0D10` canvas, `#13161B` surfaces, `#E6EAF0` / `#929CAB` typography, `#7FA2D6` muted blue accent, `#67B58B` subdued green progress) with Geist Sans and Geist Mono, a 52px header with clickable parent breadcrumbs, a collapsible 56px/208px navigation rail with remembered preference, a `Ctrl+K` / `/` command palette and search, and a `F` focus mode that hides sidebars while preserving keyboard access.
- **Interactive dependency roadmap (`Dependency` view)** — React Flow + ELK.js graph of all **25 topics** across **6 regions** with 28 rounded orthogonal prerequisite connectors, simplified `200×100` topic cards (`Next` label, selection outline, and keyboard focus ring visually distinct), progress-colored connections, and hover/keyboard prerequisite tracing.
- **Curated study sequence (`Study path` view)** — Accessible view switcher following contiguous practice order (`#1–#288`) across 26 serpentine steps, including the delayed return to `Strings` at `#101` (`LC 1044`) after `Binary search`.
- **Compact single-branch topic expansion** — Expand one topic at a time into compact subtopic cards showing names, attempted fractions, thin progress bars, and `Next` where relevant (fitting all **7 Dynamic Programming groups** without overlap). Opening another topic or selecting an expanded parent folds the previous branch, keeps `Today` visible, fades unrelated borders and edges while retaining readable labels and direct prerequisites, and preserves zoom and parent position—panning only to reveal clipped content.
- **Semantic zoom & viewport persistence** — Accessible pan, zoom, fit, and center controls (`Arrow` keys, `+`/`-`, `0`, `C`, `Escape`) with full `prefers-reduced-motion` support. Overview scale shows titles and progress rings; detail scale reveals progress bars, fractions, and percentages. Autosaves active view, expanded branch, and viewport per mode in IndexedDB.
- **Today queue, subtopic drawer & attempt persistence** — Start directly from `Today`, open any subtopic's questions in the right drawer, launch LeetCode in a new tab (`noopener, noreferrer`), and record manual outcomes (`Could not solve`, `Solved with help`, `Independent with difficulty`, `Confident and optimal`). Autosaves locally in IndexedDB with separate **Coverage**, **Independent**, and uncredited **30 prior solves** counts.
- **Complete practice curriculum (`All Problems`)** — Browse all **25 topics**, **46 subtopics**, and **288 unique practice questions** in **Original sequence (`#1–#288`)** or **By topic** views behind a practice-only allowlist.

## Solve a session

Choose **Start session** in Today. Pick a duration and timer, then use **Quick Start** for the current queue. Choose **Custom** to select specific questions. Opening a LeetCode link directly starts a single-question session when none is active.

Timing begins with **Open on LeetCode** or **Start timer**. Use Space to pause or resume and N to focus the quick note. The floating companion shares the session controls. Choose **Separate window** if the browser does not support Document Picture-in-Picture.

After an interruption, choose **Resume session**. Use **Adjust time** to correct the current question before recording an outcome. Pauses and breaks stay out of active time. End the session to see the summary, or revisit it through **History** in Today. Sessions and settings are local to this browser.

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

> **Curriculum source:** Depth ships with the checked-in, practice-only curriculum at [`src/lib/curriculum/practice-curriculum.json`](src/lib/curriculum/practice-curriculum.json). No private research files are required to install, test, or build the app.

## Verification

```bash
npm test            # Unit tests (Vitest)
npm run typecheck   # Static typecheck (tsc --noEmit)
npm run build       # Production build (Next.js)
npm run test:e2e    # End-to-end browser verification (Playwright)
```

## Project Structure

```text
src/
├── app/                         # Next.js App Router layout, styles, and entry page
├── components/
│   ├── curriculum/              # Practice curriculum browser, sequence table, topic list, badges
│   ├── roadmap/                 # React Flow canvas, topic/subtopic nodes, camera controls, edges
│   ├── session/                 # Full Today, solve controls, companion and history
│   ├── shell/                   # Desktop shell, Today panel, topic details, subtopic drawer, command palette
│   └── ui/                      # Shared UI primitives
└── lib/
    ├── curriculum/              # Practice-only allowlist, parser, loader, dependency graph, study path
    ├── learning/                # Attempt outcomes and coverage/independent progress calculations
    ├── roadmap/                 # ELK.js & serpentine layouts, single-branch expansion, semantic zoom math
    ├── shell/                   # Breadcrumbs, command palette, context panel, focus mode, Today queue
    └── storage/                 # DepthRepository interface, IndexedDB persistence, viewport & preferences hooks
tests/
├── unit/                        # Vitest unit tests
└── e2e/                         # Playwright end-to-end specs
```

## Private mock setup

Apply the Supabase migrations in order. With Node 24 or newer, run
`node scripts/validate-mocks.mjs` in a private checkout containing the research
source. This reports counts only. Supply a new file path outside the checkout
as the sole argument to write the validated JSON for secret provisioning.
Set the server-only `DEPTH_MOCK_BANK` secret to that JSON and keep its order
stable during a cycle. Never commit the file or expose it through public
environment variables. Sync the active plan before starting a scheduled mock.
Private sittings run continuously against the original server deadline. The
database start record contains timing and anonymous slot identifiers only. Local
practice mode continues to use fictional prompts.

## Tracking

Active work and milestones are tracked in [Depth GitHub Issues](https://github.com/YashwanthDevelops/Depth/issues).
