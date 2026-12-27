# Depth

## Problem Statement

Depth helps one developer decide what to practice today, solve problems on LeetCode and measure whether they can solve them again independently.

During long study sessions, I need to see what is due, where it fits in the curriculum and how much time I have. When every panel competes for attention, I lose my place. A calendar full of inactive dates can make a first week feel like a backlog. A solved count alone cannot tell me whether I can recall a solution without help.

## Solution

Give the learner a compact, desktop-first workspace. Start daily work from Today, explore the complete roadmap and inspect a branch without losing the overview. Keep the selected task prominent, explain the consequences of schedule changes and separate work completed from skills retained.

The v1 redesign includes Dark, Light, System and Pure Black themes. Dark and Compact are the defaults. These are product requirements for the redesigned experience. Existing learning rules, curriculum and saved history remain authoritative.

### V1 workflows

- **Plan.** Explore before starting. Choose a start date, see today's workload and reschedule tasks or rest days in daily, weekly and monthly calendar views. Opt into in-app and browser reminders for study, reviews and mocks.
- **Practice.** Pick any topic or follow the recommendation. Start a session, open LeetCode in a new tab, record the outcome manually, add optional notes or skip. End with a session summary.
- **Review.** Choose blind or guided practice. Blind mode hides patterns, topic, notes and prior solutions until explicitly revealed.
- **Assess.** Take a timed two-question mock without hints, difficulty, notes or templates. Record time per question and self-assess after submission. Release only attempted questions into ordinary review.
- **Maintain the library.** Search, filter, add, reorder, move, bookmark, flag and archive questions. Create subtopics and preserve history through edits.
- **Build knowledge.** Keep Markdown notes on intuition, mistakes, complexity, code and alternatives. Attach theory, links and recognition cues to topics. Search, copy and customize preloaded Java templates with syntax highlighting.
- **Reflect.** Inspect topic progress, solve times by difficulty, hint use, recurring mistakes, retention, streaks, study heatmap and projected finish. Weekly reports compare actuals with goals and suggest adjustments.

## User Stories

### Find and plan work

1. As a new learner, I want to browse the entire roadmap before choosing a start date, so that I can judge the scope of the curriculum.
2. As a learner, I want Fit, zoom, prerequisite tracing and Jump to current, so that I can move between the full tree and my current topic.
3. As a learner, I want a branch to open in the right panel and close back to Today, so that I keep my place on the map.
4. As a returning learner, I want a grouped daily queue with estimates and remaining time, so that I can choose a realistic next task.
5. As a planner, I want weekly Agenda by default with Calendar and Workload alternatives, so that I can inspect individual tasks and compare busy days.
6. As a planner, I want to move a task, selection or group by drag, click or keyboard, so that I can reorganize a week with my preferred input.
7. As a learner, I want a workload preview, confirmation for conflicts and Undo for valid moves, so that I can correct mistakes without losing the original due dates.
8. As a learner falling behind, I want to compare rebalancing, extra time and an extension, so that I decide how to recover without silently losing work.
9. As a learner, I want to schedule rest and opt into reminders, so that the plan fits my available days.

### Practice and assess

10. As a learner, I want to start from a recommendation or my own selection and return from LeetCode to the same session, so that I can record my attempt manually.
11. As a learner, I want focus mode, an eligible timer, outcome controls, optional mistake tags, notes and Skip, so that I can work without unrelated statistics.
12. As a learner, I want a session summary and journal, so that I can check what was recorded before moving on.
13. As a reviewer, I want due work in priority order with history available on demand, so that I can try recalling the solution first.
14. As a blind reviewer, I want clues hidden across navigation, accessibility labels and secondary panels until permitted reveal, so that the review measures my own recall.
15. As a mock candidate, I want two questions under one configured deadline with per-question elapsed time, so that switching questions preserves the time budget.
16. As a mock candidate, I want readable time warnings at ten and five minutes remaining, so that I can pace myself without flashing or sound.
17. As a mock candidate, I want self-assessment and a time breakdown after submission, so that I can reflect while unattempted questions stay protected.

### Maintain and understand knowledge

18. As a library maintainer, I want to edit questions and subtopics while retaining record identity, so that attempts survive moves, reordering, archiving and restoration.
19. As a learner, I want to return from problem details to the same filters and scroll position, so that I can work through a collection without rebuilding it.
20. As a learner, I want recurring mistakes linked to eligible problems and notes, so that I can revisit difficult concepts.
21. As a writer, I want a searchable topic library, notebook, backlinks and Markdown source access, so that I can organize and edit notes without losing content.
22. As a Java learner, I want searchable, editable templates with explanations and copy feedback, so that I can reuse techniques during eligible study.
23. As a learner, I want coverage, independent solves and mastery side by side for each topic, so that I can distinguish exposure from recall.
24. As a beginner, I want a compact four-week calendar that hides dates before I started and expands with my history, so that I can see progress without artificial gaps.
25. As a learner, I want full-year access and switchable study time, solved and independent metrics, so that I can compare activity in the right units.
26. As a learner, I want range comparisons, sample sizes and calculation details, so that I can interpret retention, mocks, study time and readiness without guessing.

### Control the workspace

27. As a learner, I want searchable Settings over my workspace, so that I can adjust learning, planning and reminder preferences without losing context.
28. As a learner, I want theme, density, typography, motion and chart preferences, so that I can study comfortably for hours.
29. As a keyboard or touch user, I want reachable controls and equivalent alternatives to dragging and hovering, so that I can complete the same workflows on smaller screens.
30. As a learner with reduced motion enabled, I want immediate state changes and stable focus, so that I can follow progress without animated travel.
31. As a learner with an unreliable connection, I want to distinguish a saved copy, a failed load and an empty queue, so that I know when to retry.
32. As a data owner, I want backup history, export, validation and explicit confirmation before replacement or reset, so that I can protect my study records.

## Implementation Decisions

- Keep a single workspace shell with collapsible navigation, contextual inspection and focus restoration. Use overlay panels on tablets and accessible bottom sheets on phones. Preserve keyboard commands and native editor behavior.
- Use Incision branding, graphite surfaces, neutral primary controls and labeled color indicators. System follows the device appearance. Pure Black is an explicit choice. Offer Comfortable density alongside Compact.
- Keep presentation preferences separate from study records. Appearance reset must leave progress intact. Reuse existing settings and backup boundaries. Review any required storage migration separately.
- Preserve the existing scheduler, study timezone, outcome semantics, review intervals, mastery criteria, mock eligibility and forecast calculations. Apply group moves as one reversible operation. Keep the previous plan on failed save.
- Keep analytics derived from eligible records. Show counts and units, distinguish unavailable data from zero and withhold readiness until all required categories have evidence.
- Keep motion interruptible. Use direct feedback for frequent interactions and reserve expressive movement for meaningful milestones. A visual transition must never commit an attempt or change a deadline.
- Keep blind and mock restrictions effective across all surfaces. Do not include protected content in diagnostics, screenshots, test fixtures or reports.

## Testing Decisions

Test what the learner can observe. Use existing Playwright journeys as the primary boundary and existing deterministic unit tests for rules involving time, eligibility and persistence.

| Area | Existing coverage to extend | Acceptance evidence |
| --- | --- | --- |
| Shell and roadmap | Desktop navigation, semantic zoom, topic drawer and keyboard workflows | Open, switch and close branches without losing camera position or focus. Interrupt movement mid-transition. |
| Planning | Planner onboarding, forecast recovery and planner engine | Move one task into available time, then try a conflicting group. Verify cancel, confirmation, Undo, rest protection and failed save recovery. |
| Learning | Attempt recording, blind revision, mock runner and self-assessment | Verify one write per attempt, unchanged due dates for equivalent inputs, no premature reveal and a shared deadline across switches. |
| Library and analytics | Collections, knowledge, mistakes, analytics and weekly reports | Retain history through edits, round-trip notes and reconcile exact counts for new and established learners. |
| Appearance and access | Visual language, focus mode and desktop polish | Check all four themes, both densities, keyboard and touch access, reduced motion and contrast. Include the 1920 × 1080 desktop and 390 px phone. |
| Resilience | Offline restart, backup restore, storage failures and reset | Distinguish empty, loading, error, offline and heavily populated states. Verify safe retry and cancellation with disposable data. |

## Out of Scope for v1

- Public registration, shared workspaces, leaderboards and social features.
- Integrated code execution, submission scraping, automatic LeetCode sync and browser extensions.
- AI hints, code review, coaching or generated reports.
- Native apps, mobile-first layouts and paid infrastructure dependencies.
- XP economies, prerequisite locks and predictions of interview success.

## Further Notes

The product design specification defines detailed journeys. The design system and motion specification supply presentation targets. The traceability matrix maps review decisions to verification, and the redesign roadmap defines approval gates. Revisit visual choices when comparison evidence warrants it. Product scope approval does not authorize implementation, publication or deployment.
