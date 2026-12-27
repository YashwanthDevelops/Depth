# Depth product design specification

**Status** — Design direction approved with refinements through decision 510. Documentation only. Production visuals, implementation, publication and deployment each remain subject to review.

[Design system](DESIGN-SYSTEM.md) · [Motion](MOTION.md) · [Delivery plan](REDESIGN-ROADMAP.md) · [Decision coverage](DESIGN-TRACEABILITY.md) · [References](VISUAL-REFERENCES.md)

## Problem statement

I study for hours at a maximized 1920 × 1080 desktop. I want to find today's work immediately, see where it fits in the whole curriculum and judge what I can recall without help. Excess space separates related facts. Uniform headings make urgent work compete with navigation. A year of empty squares can make the first week feel like a failure.

## Solution

Use one compact workspace. The current task leads, the surrounding plan stays visible and supporting history opens on demand. Preserve position across inspections. Use Incision, aligned numerals, segmented measures and purposeful movement consistently. Let the learner recover from a missed day without changing the plan behind their back.

### Authority and scope

The [PRD](PRD.md) includes Dark, Light, System and Pure Black in the v1 redesign. System can resolve to Light. Responsive web remains desktop-first. This document supersedes the former dark-only and monochrome presentation rules and automatic recentering in this file.

[Learning rules](LEARNING-ENGINE.md) own outcomes, mastery, scheduling, readiness and time. [Curriculum](ROADMAP.md) owns relationships. [Architecture](ARCHITECTURE.md) owns storage and runtime boundaries. Preserve existing operations, identities, account isolation, backups and recovery. Treat the following as target behavior. Prototype numbers, topics and paths are illustrative.

## User stories and acceptance conditions

### Start and resume

1. As a learner, I want Today to group reviews, practice and reflection so I can start the highest-priority eligible task. Show remaining budget, estimates and Start Session together.
2. As a returning learner, I want search, commands, streak and account in a compact header so I can resume without navigating a dashboard. Keep the left rail collapsible to icons with accessible names.
3. As a learner, I want to pick a topic or accept a recommendation, open LeetCode in a new tab and return to the active task. Preserve the running session across view changes.
4. As a learner, I want to record any existing outcome, optional mistake tags and notes, or skip. A repeat click during save must produce one record. End with a summary and a route back to Today and the study journal.
5. As a focused learner, I want the task, timer, outcomes, quick note and next action visible while totals and streaks recede. Keep fullscreen optional and break reminders off by default.

### Explore and maintain the library

6. As a learner, I want Fit to show the whole connected roadmap at once. On first entry fit the tree. On return restore my last viewport and keep Fit and Jump to current available.
7. As a learner, I want pan, zoom, alternate roadmap views and keyboard traversal. Use a subtle dotted grid, rounded orthogonal connections and localized emphasis. Show titles and rings at overview scale, counts, bars and due markers at detail scale.
8. As a learner, I want distinct unvisited, recommended, active, covered and mastered states. Use outline, halo, partial ring, check and badge respectively. Show due status independently. Hover or keyboard focus traces prerequisites.
9. As a learner, I want the independent resizable right panel to start on Today. Selecting Arrays or any branch opens its details there. Selecting a subtopic shows its questions. Switch contents in place. Closing restores Today, focus and camera position. Canvas focus hides both sidebars.
10. As a learner, I want grouped Problems rows with search, filters, sorting and visible counts. Preserve filters, selection and scroll when returning from detail, editing or a collection.
11. As a library maintainer, I want to create subtopics and add, edit, move, reorder, bookmark, flag and archive questions without losing attempts. Keep restore available and explain the consequences before destructive changes.
12. As a learner, I want collection membership, recurring mistakes and eligible problem history to lead back to the relevant record. Preserve collection tools, flashcards and existing editor behavior. Give empty groups a relevant next action.

### Plan and recover

13. As a planner, I want to choose a local start date and see the existing 90-day plan. Default to weekly Agenda with selected-day tasks dominant and compact workload rows beside them. Keep Day, Week and Month ranges separate from Agenda, Calendar and Workload views. Remember my view.
14. As a learner, I want a shared budget marker, labeled review, practice and reflection segments, actual durations and explicit rest days. Show overload in text. Never round an estimate to the prototype's 30-minute segments.
15. As a learner, I want to move one task, a selection or a group by dragging, picking then choosing a date, or keyboard. Show the destination and resulting load before drop. Escape cancels and restores focus. Support moving beyond the visible week.
16. As a learner, I want a valid move to apply immediately with Undo. Confirm budget conflicts with before and after totals. Reject ineligible targets with a reason. Protect planned rest and original review dates. Undo restores the entire group. A failed save restores prior placement and keeps the selection available for retry.
17. As a learner facing a late forecast, I want a preview of rebalancing, extra time or an extension. Only apply my choice. Show what remains due and respect manual moves.

### Revision and assessment

18. As a learner, I want a compact queue in engine priority order with due context and optional history. Focus mode minimizes cues. History stays closed on entry and when switching questions.
19. As a blind reviewer, I want patterns, topic, prior answers and notes hidden until explicit permitted reveal. Apply this to search, breadcrumbs, previews, assistive labels and side panels. Preserve guided review and manual rescheduling.
20. As a mock candidate, I want a two-question list with optional focus mode, per-question time and one shared deadline. Switching keeps the deadline. Respect configured duration and pause eligibility. Show amber at ten minutes remaining and red at five with readable time and text, without flashing or sound.
21. As a candidate, I want no hints, difficulty, notes or templates during a mock. Confirm voluntary finish, honor expiry and allow self-assessment after submission. Show time allocation, performance history and factual feedback. Only attempted questions enter ordinary review.

### Understand progress

22. As a learner, I want Progress first, then Retention, Mocks, Study time and Readiness. Compare topics through a matrix of coverage, independent progress and mastery with aligned segmented bars and exact counts.
23. As a beginner, I want a compact four-week activity view that grows with my history. Hide dates before onboarding. Distinguish future, rest, missing data and zero activity. Offer the full year immediately on request.
24. As a learner, I want to switch the calendar between duration by default, solved count and independent solves. Update units, legend and color together. Keyboard, touch and pointer must expose the same date and value.
25. As a learner, I want range filtering, period comparison and a shared chart scale. A selected metric opens calculation, eligible numerator, denominator and permitted records on the right. Closing preserves the range. Keep mock data separate and withhold incomplete readiness aggregates.
26. As a learner, I want weekly goals, actuals, projected finish, streaks, hint use and solve times by difficulty so I can choose an adjustment. Show sample sizes and explain unavailable comparisons.

### Write and customize

27. As a learner, I want one searchable Knowledge Base with a topic library by default, notebook and Java workspace. Collapse navigation for reading. Open related notes and backlinks in an optional panel.
28. As a writer, I want Markdown shortcuts, source access, slash commands, inline code, collapsible headings and links. Preserve text and selection across modes. Keep intuition, mistakes, complexity, alternatives, theory and recognition cues discoverable.
29. As a learner, I want syntax-highlighted Java templates with usage and complexity, customization and copy feedback. Keep restricted content inaccessible during assessments.
30. As a learner, I want Settings to open over the current workspace. Search across categories. Group related controls below headings with descriptions and aligned values. Link to existing learning, budget, mock and reminder preferences.
31. As a learner, I want Appearance to preview theme, density, typography, motion and chart preferences. Restore the underlying view and focus on dismissal. Never reset study records when resetting appearance.
32. As a data owner, I want offline status, storage health, export, backup history and restore readily available. Preview replacement scope and validate files before confirmation. Separate workspace reset under Advanced. Preserve existing cloud and offline recovery paths.

## Implementation decisions

Keep the existing shell responsible for navigation, overlays and focus restoration. Reuse the graph layout, planner, learning engine, Markdown storage and chart data providers. Derive views from authoritative records. Keep unsaved selections separate from committed plan changes. Provide one shared presentation preference boundary and one motion policy. No learning schema, server API, authentication or sync changes are authorized. Review any persistence requirement separately.

Preserve Ctrl+K for commands, / for search, T for Today, R for Revision, M for Roadmap, N for notes, Space for an eligible timer and Escape for the top layer. Ignore global shortcuts in editors and preserve native control activation.

## Testing decisions

Use user-visible behavior as the contract. Exercise complete journeys through Playwright, then isolate date, persistence and eligibility boundaries in existing unit tests. The [verification matrix](DESIGN-TRACEABILITY.md) identifies prior art, states and evidence. A visual match alone cannot establish learning correctness.

## Out of scope

Preserve the PRD exclusions. No generated guidance, social features, integrated execution, automatic submission capture, native clients, prerequisite locks, XP or new scoring rules. No blind material in examples, logs, recordings, screenshots or reports.

## Further notes

The five remaining review risks are hierarchy, spacing, product identity, desktop proportions and mobile usability. Use the [acceptance checks](DESIGN-SYSTEM.md) at each screen gate. Earlier detailed screen approvals take precedence over simplified cross-screen examples. Reopen decisions when measured or visual evidence warrants it.
