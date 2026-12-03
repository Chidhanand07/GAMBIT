# 0025. The analysis engine runs in the browser, in a Web Worker

- Status: accepted
- Date: 2026-12-03

## Context

The evaluation bar never seemed to move. It was wired correctly (`EvalBar` ← `useEngineAnalysis`),
but each evaluation was a POST to the game server's `/api/analysis/engine`, then to the Render
engine (0.1 CPU, one Stockfish) at depth 18. Measured in production: about **22 s** for one
position. The hook only shows a result for the current position, so while a player clicks
through moves every answer arrived too late and the bar stayed at 50/50. The bar also clamped
at ±6 and drew mates as a plain fill.

## Decision

- **Engine.** Stockfish.js 18.0.8, lite single-threaded build (`public/engine/`: 21 KB JS and a
  7.3 MB wasm with its network embedded), started as a **Web Worker**. It is unmodified and talks
  only UCI text (`lib/engine/stockfishEngine.ts`). Parsing is pure (`lib/engine/uci.ts`): scores
  are converted to White's view, mates kept as M#. A new position stops the running search; the
  stopped search's remaining output is ignored. The panel says "Stockfish 18", the version that
  runs.
- **Lazy.** The worker module is loaded with a dynamic `import()` only when the switch is turned
  on; the wasm loads only then. The worker is terminated when the switch is turned off. First
  paint never waits on it.
- **Debounce.** A position is analysed 150 ms after the board rests, so clicking through moves
  stays instant. Results stream in as the depth grows (shown in the readout).
- **Bar** (`features/analysis/evalBar.ts`): White's share clamped at ±10 pawns, a mate fills it
  and reads M#, it flips with the board, and the motion is skipped under reduced motion. Off:
  neutral, dimmed, `aria-disabled`, with a "Turn on Stockfish" hint.
- The game server's `/api/analysis/engine` and its client (`requestEngineAnalysis`) stay for
  other callers; the analysis page no longer uses them.

## Licence (to confirm)

Stockfish and Stockfish.js are **GPL-3.0**, and serving the wasm to browsers distributes it. The
files ship unmodified as a separate program, with `COPYING.txt` and the source location in
`public/engine/README.md`. This is the usual way to meet the GPL for a separately executed
program. The owner should confirm it with whoever handles licensing.

## Consequences

- Evaluation costs the player's CPU, not the engine server, and takes no network round trip.
- The first switch-on downloads 7.3 MB (cached afterwards).
- Browsers without WebAssembly or Workers see "Engine unavailable".
