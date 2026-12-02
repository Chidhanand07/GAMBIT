# 0017. /health reports memory; one warning above 80% of the limit

- Status: accepted
- Date: 2026-12-03
- PR: fix/engine-memory

## Decision

- `GET /health` adds `memory_rss_mb` and `memory_peak_mb`, in MiB.
  - They come from the container's cgroup when it is visible (v2 `memory.current` /
    `memory.peak`, v1 equivalents), because that is what Render enforces and it includes
    Stockfish.
  - Otherwise they come from this process's `VmRSS` / `VmHWM`.
  - They are `null` when unreadable. A reading never raises, so health never fails because of
    it.
  - The existing fields are unchanged.
- After every request, `MemoryWatch` logs **one** structured line when usage crosses 80% of
  `MEMORY_LIMIT_MB` (default 512):
  `{"event":"memory_high","memory_rss_mb":…,"memory_peak_mb":…,"source":…,"threshold_mb":…,"limit_mb":…}`.
  It re-arms only after usage drops below 90% of the threshold, so the log is not flooded.

## Consequences

The owner can confirm the fix on Render from `/health` alone. A `memory_high` line in the logs
is the early warning before the platform kills the service.
