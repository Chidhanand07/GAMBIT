# In-browser Stockfish (analysis board)

`stockfish-18-lite-single.js` and `stockfish-18-lite-single.wasm` are **Stockfish.js 18.0.8**
(npm `stockfish@18.0.8`, file `bin/stockfish-18-lite-single.*`), unmodified. They are a separate
program: the analysis page starts them as a Web Worker and talks to them only through UCI text
messages (ADR 0025).

- License: GNU GPL v3, see `COPYING.txt`.
- Source: https://github.com/nmrugg/stockfish.js (tag v18.0.8) and
  https://github.com/official-stockfish/Stockfish.
- Network: the "lite" NNUE net by Linmiao Xu, embedded in the wasm.
