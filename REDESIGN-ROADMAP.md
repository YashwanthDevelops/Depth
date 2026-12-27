# Depth redesign delivery plan

[Specification](DESIGN.md) · [Verification matrix](DESIGN-TRACEABILITY.md)

**Planning only.** Documentation approval covers these six documents. No implementation, ticket publication, commits or deployment are authorized by this plan. Keep the existing [delivery history](IMPLEMENTATION.md) and [curriculum roadmap](ROADMAP.md) separate.

## Sequencing

Work in order unless the owner approves a revised dependency. Each row defines a review boundary. Future work should be split into scoped tickets with one ticket per session. Reuse existing working behavior. Confirm any conflict with governing specifications before coding.

| Phase | Deliverable and dependencies | Evidence required to advance |
| --- | --- | --- |
| 1. Baseline | Review this package against live workflows, existing changes and the PRD. Inventory current features and separate additions from restyling. | Owner accepts the design baseline, version scope and implementation boundaries. |
| 2. Foundations | After 1, establish typography, Incision assets, semantic colors, densities, appearance preferences and motion policy. | Compare all themes and densities with contrast measurements, reduced motion and original mark verification. |
| 3. Shell | After 2, preserve navigation, search, account, streak, commands, panel resizing and viewport restoration. | Demonstrate keyboard traversal, narrow layout and return to the same context. |
| 4. Shared controls | After 3, standardize lists, filters, forms, drawers, sheets, confirmation and status feedback. | Compare five states, editor shortcuts, focus return and pointer alternatives. |
| 5. Today | After 4, connect queue, journal, focus session, attempt recording and summary. | Complete and resume a session. Confirm one write per outcome and unchanged scheduling. |
| 6. Roadmap | After 3–5, integrate full-tree overview, zoom levels, topic panel and prerequisite motion. | Show first fit, rapid switching, manual pan interruption, close and restore at desktop and phone widths. |
| 7. Library | After 4–6, cover Problems, detail, editing, collections and mistakes. | Filter, edit, move, archive and restore without losing history, selection or scroll. |
| 8. Planner | After 4–5, integrate Agenda, date ranges, workload and alternate views. | Compare manual moves, group Undo, forecast recovery, protected rest and failed saves by keyboard and pointer. |
| 9. Revision and Mocks | After 5 and 8, implement queue, hidden context, shared timing and assessment. | Verify blind boundaries, switch, expiry, assessment and release eligibility with safe fixtures. |
| 10. Analytics | After 7–9, implement matrix, adaptive activity calendar, trends and calculation details. | Reconcile denominators and dates. Compare beginner and established histories. Verify missing data and keyboard access. |
| 11. Knowledge | After 7 and 9, connect notes, source mode, backlinks and Java reference. | Round-trip Markdown, copy and customize a template, verify assessment restrictions. |
| 12. Settings | After 2–4 and feature owners, connect Appearance, search, shortcuts and backup workflows. | Dismiss without losing position. Verify preference scope, offline behavior and protected restore and reset. |
| 13. Responsive refinement | After all workspaces, repeat full journeys at every target width and reduced motion. | Resolve clipping, focus traps, unreadable charts and keyboard obstruction. |
| 14. Regression | After 13, review visual baselines, performance, data integrity and all applicable checks. | Record real results, open defects and reviewer decisions. Request final acceptance. |
| 15. Release readiness | After 14, use the [release guide](RELEASE.md) and prepare rollback and recovery evidence. | Separate deployment authorization required. |

## Per-phase review

1. State the user journey, existing behavior at risk and decisions under test. Preserve unrelated working-tree changes.
2. Compare representative populated, empty, busy, failed and offline states where applicable. Use safe synthetic data. Include a native-size crop alongside scaled desktop views.
3. Record the viewport, theme, density, motion preference, input method and relevant commit for each comparison. Explain intentional differences.
4. Run applicable checks from the [verification matrix](DESIGN-TRACEABILITY.md). Review actual results before advancing.
5. Record accepted, accepted with refinements or reopen. For refinements, attach an observable completion criterion. Reopen prior choices when evidence changes.

## Decisions still requiring implementation review

- Agree where device preferences persist and what resetting them affects. The v1 redesign includes all four themes.
- Confirm the original Incision asset and font treatment. Validate proposed contrast, dimensions and motion precedence.
- Check existing capabilities for bulk scheduling, linked notes, editor shortcuts and adaptive calendar preferences. Scope missing behavior explicitly. Review new persistence or API needs separately.
- Review provisional secondary screens at full fidelity. Limit redesign rollback to presentation changes and preserve learning records, backup compatibility and manual scheduling choices.
