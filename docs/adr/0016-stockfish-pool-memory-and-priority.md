# 0016. One Stockfish on Render, explicit UCI options, crash replacement, requests before reviews

- Status: accepted
- Date: 2026-12-03
- PR: fix/engine-memory

## Context

- **Pool size.** Production runs `STOCKFISH_POOL_SIZE=2`; the code default was 4. Each instance
  is a process with its own NNUE network and hash table. Under 512 MiB, the old image with a
  pool of 2 did not start (ADR 0014 baseline).
- **Crashed instances.** An instance whose process died, or whose use raised, went back into
  the pool and broke every later request.
- **Reviews.** A full-game review held an instance for the whole game. With one instance, bot
  moves failed during a review: 19 failures in baseline scenario c. Several reviews could also
  run in parallel.

## Decision

- **Pool size and UCI options.**
  - `STOCKFISH_POOL_SIZE` defaults to 1, and `render.yaml` sets 1. It stays configurable.
  - Every instance gets `Threads=STOCKFISH_THREADS` (1) and `Hash=STOCKFISH_HASH_MB` (16).
    The `stockfish` package's defaults happen to be the same, so the saving comes from the pool
    size, not from these options.
- **Crash replacement.** An instance whose `with` block raised, or whose process is no longer
  alive when it is returned, is quit (UCI `quit`, then kill) and replaced by a new one. If the
  replacement cannot start, capacity shrinks and `/health` reports it truthfully. A regression
  test runs 300 leases with every 10th crashing and checks that live processes still equal the
  pool size.
- **Shutdown.** The FastAPI lifespan starts the pool and loads the weights before traffic, and
  quits every instance on shutdown.
- **Priority.** `engine.PriorityPool` replaces the `queue.Queue`. A background lease (a review)
  waits while any request is waiting.
- **Reviews.** A review leases an instance per move, so a bot move waits for at most one move's
  analysis. Reviews are serialised by a process-wide lock (`services/review.py`
  `_REVIEW_SLOT`).
- **Process.** The Dockerfile runs a single uvicorn worker with no reload, and sets
  `MALLOC_ARENA_MAX=2`, `PYTHONUNBUFFERED=1`, `OPENBLAS_NUM_THREADS=1` and `OMP_NUM_THREADS=1`.

## Consequences

- One analysis at a time on Render free. `/analyze` and bot moves queue behind each other. A
  bot move behind one review move at depth 18 can still exceed the 5 s queue timeout on 0.1 CPU.
  When it does, the frontend's backoff (PR #62) retries `engine_busy`.
- Two instances need about 512 MiB to themselves. Raise the pool size only with the plan.
