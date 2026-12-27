# Depth decision and verification matrix

See the [study-by-study selection guide](design/SELECTIONS.md) for preferred variants, combinations and later corrections.

[Product stories](DESIGN.md) · [System](DESIGN-SYSTEM.md) · [Motion](MOTION.md) · [Plan](REDESIGN-ROADMAP.md)

This is a decision-level index. Numbers refer to interview rounds, not test results. Earlier rounds are grouped where individual options cannot be recovered reliably. Ratings express direction preferences. They do not certify shipped behavior.

| Decisions | Approved outcome | Stories | Phase | Existing test starting points |
| --- | --- | --- | --- | --- |
| 1–275, especially 63–74, 140, 165, 230 | Compact hierarchy, grouped lists, neutral primary actions, 1920 × 1080 reference | 1–5, 10 | 2–5 | visual-language, desktop-shell-navigation, today-practice |
| 276–308 and Incision follow-up | Preserve Incision and first text treatment | 2 | 2 | visual-language |
| 309–333 and color clarification | Vivid data, calm shell, state consistency | 1–32 | 2–4 | complete-desktop-polish, storage-failures |
| 334–368 | Whole tree, contextual branch inspection and restored viewport | 6–9 | 6 | explore-roadmap, browse-topic-drawer, navigate-semantic-zoom |
| 369–408 | Grouped library, tinted indicators and contextual workflows | 10–12 | 7 | all-problems-workspace, curriculum-collections-detail |
| 409–428 | Planner B, multiple views, optional drag, click and keyboard, group moves, compact spacing | 13–17 | 8 | planner-onboarding, forecast-recovery, planner-engine |
| 429–433 | Revision queue, optional history and recall focus | 18–19 | 9 | spaced-repetition-revision, blind-revision |
| 434–448 | Progress default, matrix, interactive charts, adaptive calendar | 22–26 | 10 | analytics, weekly |
| 449–458 | Topic library, optional backlinks, dedicated templates and Markdown | 27–29 | 11 | knowledge-and-mistakes, study-library-and-flashcards |
| 459–463 | Compact mocks, focus option, urgency thresholds and assessment | 20–21 | 9 | mock-runner, mock-self-assessment, mock-session |
| 464–477 | T3-inspired overlay, shortcuts, themes and Compact default | 30–32 | 12 | offline-and-backups, workspace-reset, reminders |
| 478–487 | Five remaining design risks, five state families and responsive layouts | All | 13–14 | complete-desktop-polish, focus-mode, cloud-offline-restart |
| 488–497 | Direct redistribution, stationary camera when visible, path trace and completion | 6–9, 15–16 | 6, 8 | expand-topics, topic-cards-and-connections |
| 498–507 | Direct navigation, Settings, switches and charts. Expressive completion. System motion default. | All | 2–14 | attempt-workflow-and-keyboard, live-progress |
| 508–510 | Verification strategy and six repository documents only | Governance | 1 | Documentation checks |

## Verification boundaries

Use Playwright at the complete journey level. Test observable outcomes rather than CSS class names. Use existing unit suites for deterministic clock, timezone, ordering, eligibility and storage invariants. The suite names above identify prior art. New checks below are proposed coverage.

| Scenario | Evidence to collect |
| --- | --- |
| Learning integrity | Compare the same fixed-time attempts before and after redesign. Check same-day retries, manual mastery, review intervals and streak day boundaries. |
| Blind safety | Check absence of restricted details in visible text, accessible names, search, tooltips and hidden panels. Use safe stand-ins only. Disable sensitive capture and avoid printing payloads. |
| Navigation | Open a branch, inspect detail, return and close Settings. Verify selected record, keyboard focus, camera and scroll. Test Escape one layer at a time. |
| Batch planning | Move a 30-minute item into 30 free minutes, then try two such items. Verify immediate success versus conflict confirmation. Cancel, undo, retry after storage failure and reload. |
| Calendar and analytics | Verify no pre-start cells, rest versus inactivity, timezone rollover, zero denominator, unavailable readiness, independent counts and comparison labels. |
| Long sessions | Use large lists, rapid search, repeated panel changes, interrupted movement and a lower-powered device. Record timing and stability under both motion settings. |
| Recovery | Exercise offline with and without a saved copy, a failed save, reconnect, validated restore and cancellation. Use disposable records for destructive tests. |
| Visual and accessible review | Check all themes and densities, mobile touch, keyboard-only navigation, screen-reader announcements, contrast and zoom. Compare settled screenshots and separately review motion recordings. |

## Evidence gates

For implementation, run applicable npm test, npm run typecheck, npm run build and npm run test:e2e checks. Capture actual output, scope and failures. No skipped check counts as a pass. For documentation-only changes verify local links, headings, table structure and change scope. No application test result is asserted here.
