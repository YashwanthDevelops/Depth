# Depth design system

[Product specification](DESIGN.md) · [Motion](MOTION.md) · [Visual references](VISUAL-REFERENCES.md)

The approved direction combines graphite surfaces, the Incision mark, compact grouped lists, vivid data and quiet controls. Numeric values below are starting targets for visual verification unless identified as an approved choice.

## Identity and surfaces

Keep the selected Incision silhouette and first wordmark treatment. Use the mark once in the shell, with clear space equal to one quarter of its height. Confirm the original vector against the approved study before replacing assets. The progress ring, segmented workload and prerequisite trace carry the identity inside the workspace. Avoid repeated logos, decorative gradients, purple primary buttons and floating cards around every statistic.

| Semantic role | Dark default | Pure Black | Light |
| --- | --- | --- | --- |
| Canvas | #101115 | #000000 | #FFFFFF |
| Navigation and grouped rows | #17181D | #0D0D0F | #F5F6F8 |
| Raised menu | #22242B | #18191D | #FFFFFF |
| Subtle separator | #2B2D34 | #242529 | #DFE1E6 |
| Main text | #ECEEF2 | #F4F5F7 | #191B21 |
| Supporting text | #ABB0BB | #B5B9C3 | #535B68 |
| Primary fill / label | #E9EBEF / #101115 | #FAFAFA / #101115 | #191B21 / #FFFFFF |
| Focus | #85D6FF | #85D6FF | #075FA8 |

System follows device light or dark changes while selected. Pure Black is explicit. Keep the initial choice Dark. Use subtle separators only for decoration. Essential boundaries and focus need independently verified contrast. For selected rows add a leading rule and selected semantics. Pair a disabled control with a reason. Place destructive text and confirmation apart from primary actions.

## Color in context

| Meaning | Dark starting value | Light starting value | Additional indicator |
| --- | --- | --- | --- |
| Independent with difficulty | #77C9FF | #1167A3 | Explicit outcome |
| Confident and optimal | #65DFA1 | #087249 | Check and label |
| Assisted | #FFCD65 | #885600 | Assistance label |
| Unsolved | #D7957E | #993C2D | Outcome text |
| Due | #84D5EF | #126581 | Date |
| Overdue | #FFAF5C | #964C04 | Time overdue |
| Destructive or critical | #FF9988 | #AF2E24 | Warning and consequence |

Planner segments use cyan for review, mint for practice and gold for reflection. Calendar scales use increasing luminance or saturation within one hue. Start with green for duration, blue for solved and gold for independent. Keep a visible legend whenever the metric changes. Reserve tinted backgrounds for status and selection. Give unknown values a distinct label. Show the same facts in an accessible table or text alternative.

## Hierarchy and density

- The selected study baseline is Inter for interface text and JetBrains Mono for timers, code and aligned figures. Keep the approved wordmark independent. Preserve natural tracking for reading and use −1% for problem titles.
- Use 13 px compact body text at weight 400, problem titles and group headings at 450 and page headings at 500. Reserve 550–600 for exceptional emphasis. Start with 20–24 px page headings, 12–13 px supporting text and 15–16 px reading text at 1.55 line height.
- Start with 30 px navigation entries, a 40 px header, 32 px toolbar, 28 px group headers, 36 px problem rows and 6 px group gaps. Use 14 px horizontal padding and 6 px corners on groups. Let labels wrap and touch targets grow when needed.
- Compact is the default. Aim for 34–38 px single-line desktop rows and 44–48 px Comfortable rows. Descriptions wrap and expand. Keep Planner weekday rows around 44–52 px and the heading gap at 12–16 px. Avoid the tall, empty weekly panel from the first study.
- Use 4–6 px control corners and 10–12 px for grouped settings. Use a single shared outline with fine row separators. Elevate only overlapping layers.

## Components

| Component | Required behavior |
| --- | --- |
| Header and rail | One current location, visible search, streak and account. Label icons on hover and focus. Preserve selection across collapse. |
| Tables and queues | Sticky groups for long lists. Left-align identifiers and titles, right-align numbers. Sort indicators announce direction. Keep filters and selected count visible. |
| Action controls | One dominant next action per task. Show pending state in place. Prevent duplicate submission. Keep keyboard equivalents for pointer actions. |
| Drawers and sheets | Attach to the selected record. Preserve the parent scroll anchor. Move focus into modal layers, contain it there and return it on close. Keep background inert only for modal layers. |
| Planner | Show grab handles and visible selection. Preview target load, state conflicts in text and announce successful moves and Undo. |
| Analytics | Use bars for comparison, lines for change, a calendar for activity and a matrix for topic comparisons. Include units and denominators. Keep crosshairs and tooltips reachable by keyboard. |
| Settings | Large overlay with persistent search, breadcrumb, close control and grouped sidebar. Bound the reading column near 960 px. Keep labels above descriptions and controls aligned at right. Stack on narrow screens. |
| Feedback | Ordinary success stays inline or uses a brief status message. Errors remain until resolved or dismissed. Keep a keyboard-accessible recovery action. |

## Responsive acceptance checks

1. **Hierarchy.** At each test size identify page, selection and next action without opening a menu. In focus mode the active problem and timer take priority. Avoid duplicate headings.
2. **Spacing.** At 1080 px height a populated compact Problems list should expose at least 12 complete rows with its normal navigation. Align repeated fields. No fixed-height clipping under longer labels or text zoom.
3. **Identity.** Compare Today, Planner and Analytics side by side. Match wordmark, section weights, numerals and bar geometry. Verify every status in grayscale.
4. **Desktop.** Check 1366, 1440 and 1920 px widths, especially 1920 × 1080 at 100%. Use the selected 176 px collapsible, resizable rail and 280 px general inspector as starting points. The roadmap has a dedicated 380 px inspector adjustable from 320 to 520 px, with 34 px problem rows. Keep prose near 65–80 characters per line. Keep durations near their titles and use available width for meaningful metadata.
5. **Tablet.** Check 768 and 1024 px. Collapse navigation before truncating the task. Overlay the inspector when two readable panes no longer fit. Retain a visible way back.
6. **Mobile.** Check 360, 390 and 430 px. Prioritize task, status and action. Move secondary fields into a bottom sheet with a labeled close control. Provide 44 px touch targets. Keep essential actions reachable above the keyboard. Allow local scrolling for code, graphs and wide comparison tables only.

## State and accessibility contract

| Condition | Show | Recovery or next action |
| --- | --- | --- |
| First use | A small relevant starting step, no fabricated progress | Choose a topic or start planning |
| Caught up | Acknowledge completion and next due date when known | Return to Today |
| Filtered empty | Query and applied filters | Clear filters without losing the parent view |
| Loading | Geometry-matched placeholders and one announced busy state | Preserve valid previous data during refresh |
| Failed read or save | What failed and whether the change stuck | Keep input, retry safely, never display an unknown count as zero |
| Offline | Last successful refresh and explicit stale status when a saved copy exists | Use supported local actions, explain unavailable ones and reconcile after reconnect |
| Heavy load | Accurate totals, sticky groups and consistent keyboard order | Keep focus and scroll while filtering or appending |

Target WCAG 2.2 AA. Check normal text at 4.5:1, large text and essential UI at 3:1, visible focus, 200% text enlargement and reflow at 320 CSS px. Test keyboard-only operation and a screen reader. Announce consequential changes once. Avoid announcing every timer tick. Check reduced motion across all four themes.
