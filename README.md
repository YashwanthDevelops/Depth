# Depth

Depth is a personal desktop DSA roadmap and spaced-practice companion. It helps you decide what to practice next, open problems on LeetCode, and track progress on your current pass separately from prior solves.

## Current Status (Phase 1 Prototype)

- **Dark desktop shell** — Monochrome interface (`#080808` canvas, `#121212` surfaces, `#FAFAFA` / `#A3A3A3` typography) with Geist Sans for labels, Geist Mono for figures, reduced-motion transitions, a collapsible left navigation rail, and an independent right context panel (`Today` / topic details).
- **Interactive dependency roadmap (`Dependency` view)** — React Flow canvas laid out with ELK.js displaying all **25 topics** across the **6 regions** (`Foundations`, `Array techniques`, `Mathematical foundations`, `Linear structures`, `Recursive and hierarchical structures`, `Advanced algorithms`) with 28 rounded orthogonal prerequisite connectors, hover and keyboard-focus prerequisite tracing, and free navigation to any topic without prerequisite locks.
- **Curated study sequence (`Study path` view)** — Accessible `tablist`/`tabpanel` view switcher between `Dependency` and `Study path` views. Follows contiguous numeric practice order (`#1–#288`) across 26 steps (including the delayed return to `Strings` at `#101` after `Binary search`), highlights the next recommended topic/step, and retains the selected topic across view switches.
- **In-place topic expansion & internal learning paths** — Expand and collapse any of the 25 topics in either view into its ordered library subtopics (**46 subtopics** total). Exposes non-blocking dashed internal study paths for all 13 multi-step topics — including all **7 Dynamic Programming groups** (`Linear states` through `Tree, graph and subset states`) — with zero-overlap ELK and serpentine reflow, automatic branch centering, interleaved keyboard `Tab` order, and focus retention across expand/collapse.
- **Semantic zoom, accessible navigation & viewport persistence** — Navigate between the full map and a detailed topic using accessible toolbar controls (`Pan`, `Zoom in/out`, `Fit view`, `Center current topic`) and keyboard shortcuts (`Arrow` keys, `+`/`-`, `0`, `C`, `Escape`) with full `prefers-reduced-motion` support. Overview scale shows compact titles and progress rings; zooming into detail scale reveals counts, coverage/independent progress bars, and visual states across topics, study steps, and subtopics. Autosaves and restores the active view and viewport position across browser refreshes through an IndexedDB-backed repository interface.
- **Subtopic question drawer** — Select any curriculum subtopic from the Dependency roadmap, Study path roadmap, topic detail panel, or `All Problems` view to inspect only that subtopic's questions with practice numbers, LeetCode IDs, titles, difficulty badges, and uncredited prior-experience indicators. Open the matching LeetCode URL in a new tab (`noopener, noreferrer`) without losing the current selection or camera position, and dismiss by Close button or `Escape` to restore the previous panel (`Today` or topic details) and keyboard focus.
- **Attempt recording & local IndexedDB persistence** — Record any of the four manual outcomes (`Could not solve`, `Solved with help`, `Independent with difficulty`, `Confident and optimal`) directly on each question in the subtopic drawer. Autosaves through the shared IndexedDB-backed `DepthRepository` (`attempts` store) and restores saved outcomes and counts after reopening. Counts each distinct attempted question once for **Coverage**, counts only unaided successes for **Independent** progress, and keeps all **30 prior solves** visibly separate from this pass across the drawer, topic detail panel, and `All Problems`.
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

> **Curriculum source:** The app uses the checked-in, practice-only curriculum at `src/lib/curriculum/practice-curriculum.json`. The original `DSA-Library-V2.md` research file is private and is not required to install, test, or build Depth.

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
│   ├── roadmap/                 # React Flow canvas, semantic zoom nodes, camera/navigation controls, view switcher, edges
│   ├── shell/                   # Desktop shell, Today panel, topic detail panel, and subtopic question drawer
│   └── ui/                      # Shared UI primitives (Badge, Button)
└── lib/
    ├── curriculum/              # Practice-only allowlist, parser, loader, roadmap graph, study path, internal paths
    ├── learning/                # Pure attempt outcomes, record sanitization, and coverage/independent progress calculations
    ├── roadmap/                 # ELK.js dependency layout, serpentine study path layout, branch reflow, semantic zoom math
    ├── shell/                   # Context panel state machine and subtopic drawer data resolver
    ├── storage/                 # DepthRepository interface, IndexedDB implementation, and viewport/attempt persistence hooks
    ├── use-prefers-reduced-motion.ts
    └── utils.ts
tests/
├── unit/                        # Vitest unit tests for parser, tracing, study path, internal paths, layout, semantic zoom, context panel, attempts, and storage
└── e2e/                         # Playwright E2E specs for launch, curriculum, roadmap, view switching, expansion, semantic zoom, subtopic drawer, and attempt persistence
```

## Roadmap & Tracking

Active tickets and milestones are tracked in [Depth GitHub Issues](https://github.com/YashwanthDevelops/Depth/issues).
