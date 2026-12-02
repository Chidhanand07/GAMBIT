# 0014. Engine memory is measured in CI, in the real image, under 512 MiB

- Status: accepted
- Date: 2026-12-03
- PR: fix/engine-memory

## Context

Render restarts the engine with "exceeded its memory limit" (free plan: 512 MB). The fix had to
be measured first, in the real image, under the real limit. The development machine has no
container runtime (Docker Desktop is uninstalled and the disk is 97% full). The engineering
rule "docker build must pass before push" therefore could not be met locally.

## Decision

- `chess-engine/scripts/mem_profile.py` starts the image with `docker run --memory=512m
  --memory-swap=512m --cpus=1`, one fresh container per scenario. It reads the container's
  **cgroup** (`memory.current`, `memory.peak`, `memory.stat`, `memory.events` oom_kill), so the
  Stockfish child processes are counted, not just Python. Scenarios:
  - a: idle
  - b: 50 bot moves per difficulty
  - c: a full-game review during bot moves
  - d: 300 moves, as a leak trend
- Scenario c points Supabase at a PostgREST stub served by the script. No real database and no
  real secret are involved.
- The `Engine memory` workflow builds the PR's **base** and **head** images on an amd64 Ubuntu
  runner (the same architecture as Render) and profiles both.
  - The head must keep every scenario's peak under 350 MiB and grow less than 10% over the 300
    moves (`--max-peak-mb`, `--max-growth`).
  - The steps run under `bash -o pipefail`, so a breach fails the job.
- The first commit of the PR contains only the profile, so CI recorded the baseline before any
  fix.

## Consequences

- The before/after numbers in the PR come from CI, not from a laptop. Native macOS numbers
  (Homebrew Stockfish, arm64) are only used to compare inference backends (ADR 0015).
- The local `docker build` gate is met by CI's build of the same Dockerfile. This departure is
  recorded here and in the PR.
