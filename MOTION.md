# Depth motion specification

[Design system](DESIGN-SYSTEM.md) · [Decision record](DESIGN-TRACEABILITY.md)

## Intent

Selection and input respond immediately. Movement explains where something went, what changed or which learning milestone was reached. The final state must be equally understandable with animation disabled. Durations are approved study targets, subject to production review.

| Event | Normal target | Behavior |
| --- | --- | --- |
| Button and switch | 110 ms | Tint and slight press or thumb translation. No bounce. |
| Frequent navigation | 120 ms | Stationary shell. Short content transition, up to 6 px displacement. Skip on rapid repeat. |
| Settings | 190 ms | Small opacity and scale change over the preserved workspace. Restore focus on dismissal. |
| Planner move | 190 ms | Move directly into the new slot. Update both loads immediately. Undo follows the reverse path. |
| Roadmap panel | 200 ms | Enter once from the side. Subsequent selections replace content immediately. |
| Prerequisite trace | 320 ms | Trace the relevant connection once alongside panel entry. Leave a stable final highlight. |
| Analytics | 220 ms | Interpolate comparable marks together. Keep axes stable, update labels immediately. |
| Coverage milestone | 460 ms total | Fill ring, reveal check, briefly highlight the connection to the next recommendation if present. |

## Interaction rules

- Use a short decelerating ease for entries and direct moves. A candidate curve is cubic-bezier(0.2, 0.8, 0.2, 1). Timing starts on input. Do not wait for a transition to enable the next control.
- Keep the full roadmap stationary when the selection is visible. If obscured, pan only enough to reveal it. Manual camera input takes precedence. Reflow expanded branches from current positions. Cancel a stale path trace when selection changes.
- During drag, follow the pointer directly. Animate only the settle. Keyboard selection, group moves and Undo use the same destination and status logic. A rejected move returns to the original position with a reason.
- For small list changes, move surviving rows from their previous positions. Switch large result sets atomically. Preserve the visible anchor. Choose the cutoff using device measurements. Avoid cascades and per-row entrance delays.
- Crossing a real coverage milestone can play the signature sequence once. Routine solves get local confirmation. Restoring history, remounting, resyncing and switching themes never replay a milestone. Coverage and mastery remain distinct.
- Direct comparisons use synchronous chart transitions. When units or scales change, replace the chart without a misleading interpolation. Never count up statistics or flash the mock timer.
- No decorative loops, automatic celebratory effects, aggressive springs, repeated page entrances or animated loading shifts. Avoid layout work per frame. Keep focus outlines stable.

## Preferences and interruptions

System is the initial motion preference. Reduced removes travel, scaling, camera tweening and stroke drawing. Use immediate selection, static traces and text feedback. Full enables the standard motion set. Proposed precedence for accessibility is to respect an active OS reduction request even under Full and explain the effective setting. Confirm this detail at the foundation gate.

A new command cancels or retargets the current animation. The latest selection wins. Never queue visual effects behind rapid input. Cancel pending visual callbacks on unmount. A transition ending cannot commit study records, change the deadline or trigger navigation.

## Verification

Test normal speed first and half speed for inspection. Switch roadmap nodes repeatedly during entry, close with Escape mid-transition, undo a move before it settles and toggle reduced motion live. Verify final focus, selection, data and timestamps. Compare large-list filtering on a lower-powered device against motion disabled. Capture dropped frames, layout shifts and interaction latency. Verify no decorative work continues at rest. Record timings as measured evidence before claiming performance.
