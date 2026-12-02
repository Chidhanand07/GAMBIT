# 0008. At most 24 live hover traces, with a timed fallback removal

- Status: accepted
- Date: 2026-12-03
- PR: fix/hover-trail-css

## Context

Each cell the pointer leaves spawns a `.gtrace` that removes itself on `animationend`
(`lib/design/hoverTrail.ts`).

- A fast sweep across a wide screen stacks dozens of animating elements.
- When `animationend` never fires, traces leak and stay in the DOM until the page unloads. That
  happens when:
  - reduced motion sets `display: none`;
  - the tab is in the background;
  - the stylesheet failed to load.

## Decision

- `MAX_LIVE_TRACES = 24`. Spawning past the cap removes the oldest trace first. The live set
  is an insertion-ordered `Map`.
- Each trace also gets a `TRACE_FALLBACK_MS` timer (2.4 s keyframe + 0.4 s) that removes it.
  - `animationend` (`once`) and the timer share one idempotent `removeTrace`, which clears the
    timer.
  - The trail's cleanup removes every trace and cancels every timer.

## Consequences

The trail's DOM cost is bounded (about 24 nodes) whatever the pointer speed or motion setting.
The visible effect is unchanged: a trace normally fades out well before 24 newer ones exist.
