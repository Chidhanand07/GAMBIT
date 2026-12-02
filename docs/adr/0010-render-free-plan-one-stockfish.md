# 0010. Render free plan: one Stockfish instance; the style model stays eager

- Status: accepted
- Date: 2026-12-03
- PR: fix/maverick-bot

## Context

The engine runs on Render's free plan: 512 MB and 0.1 CPU. `render.yaml` set
`STOCKFISH_POOL_SIZE=2`, and `engine._init_pool` starts every instance together on first use.

Measured locally, on macOS with Python 3.11, torch 2.15, CPU wheels, `STOCKFISH_POOL_SIZE=1`:

| Process stage | RSS |
|---|---|
| FastAPI + supabase imported | 60 MB |
| + torch | 217 MB |
| + style model (25 MB file) | 277 MB (peak 279 MB) |
| One Stockfish 19 (Homebrew), Hash 16 | ≈ 360 MB right after start |
| Engine after `/health`, Python + Stockfish | ≈ 510 MB |

Debian's Stockfish, the one in the image, has a smaller network, so the container should sit lower.
That was not measured; Docker was not available here.

The deployed service (`0461f60`, pool size 2) answers `502` from Render's origin long after
waking, which is consistent with the process being killed or failing to boot.

## Decision

- `render.yaml` sets `STOCKFISH_POOL_SIZE=1`. A build-config test pins it.
- **The style model stays loaded at startup.** Every MAVERICK move needs it, and torch, not the
  weights, is about 160 of the ~220 MB. Loading it lazily would only move that cost into the
  first move's wait. Analysis-only traffic would save memory, but that is not what keeps the
  instance up.
- `DEPLOY.md` §3d/§3f documents the required settings, how to check the URL (`curl -i …/health`;
  `x-render-routing: no-server` means a wrong host), and the cold-start behaviour.

## Consequences

- One Stockfish means analysis and MAVERICK share one instance. Concurrent requests queue
  (`ENGINE_MAX_QUEUE`, default 2) or get `503 Engine busy`, which the page now retries with backoff.
- An existing Render service keeps its old value until the owner changes it in the dashboard or
  syncs the Blueprint.
