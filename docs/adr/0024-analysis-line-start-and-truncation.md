# 0024. The analysis line remembers its start; a new move truncates (no variations)

- Status: accepted
- Date: 2026-12-03

## Context

Clicking a move in the analysis move list did not show the position after it once the line had
started anywhere but the standard position. `replayTo()` always replayed from the standard start,
so after a quick position, a loaded FEN, or a PGN with a `[FEN]` tag, the board jumped to a wrong
position (the start plus that move). The arrows went through the same function.

## Decision

- **Start position.** `useAnalysisBoard` keeps the line's `startFen`: the standard position, the
  loaded FEN, or the PGN's start (`history[0].before`). `replayTo(history, index, startFen)` replays
  from it. Clicking a move, the ← → buttons and keys, and Home / End all go through
  `navigateToMove`, so the board, the highlighted move, the FEN box and the engine (keyed by the
  FEN) stay in sync. Buttons and keys share one rule (`stepIndex`).
- **New moves truncate.** A move played from an earlier position replaces everything after it.
  Variations are not supported: the move list is a single line (`MoveList` has no tree), and
  adding a variation tree is a feature of its own.
- Stored games (`/analysis?game=<id>`) use the same container and get the same behaviour.

## Consequences

- An earlier line is lost when a new move is made from the middle of it. Undo is "Import game"
  again.
