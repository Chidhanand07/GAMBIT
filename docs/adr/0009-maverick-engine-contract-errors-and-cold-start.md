# 0009. MAVERICK: one engine route contract, coded errors, and cold-start backoff

- Status: accepted
- Date: 2026-12-03
- PR: fix/maverick-bot

## Context

`/offline` showed "Not Found" and MAVERICK never moved. Traced end to end:

- `features/offline/hooks/useMaverickMove.ts` → `lib/api/offline.ts` (`POST /api/maverick-move`)
  → `app/api/maverick-move/route.ts` → `lib/server/engine.ts` (`POST ${GAMBIT_ENGINE_URL}/computer-move`)
  → `chess-engine/routers/computer.py` (`@router.post("/computer-move")`).
- The path and method match on `main` and on the deployed engine commit `0461f60`.
- Production `POST https://gambit-jet.vercel.app/api/maverick-move` answered in 0.6 s with
  `502 {"error":"Engine error","detail":"Not Found\n"}`.
  - The plain-text `Not Found` is not FastAPI, which answers JSON. It is Render's edge: `404` with
    `x-render-routing: no-server`, meaning no service at that hostname.
  - The route relayed the body as `detail`, and the page shows `detail` verbatim.
  - So the Vercel `GAMBIT_ENGINE_URL` names a hostname with no Render service.
- The real service, `https://gambit-1-5nij.onrender.com`, answered `502` from Render's origin
  for more than two minutes. Its instance does not come up; see ADR 0010.
- The engine sleeps after 15 idle minutes and cold-starts in about 50 s. The old client had no
  timeout, made one attempt, and had no waking state.

## Decision

1. **Contract.**
   - `shared/engine-routes.json` (`computerMove`, `health`: method and path) is the single
     definition. `scripts/sync-shared.js` copies it to `frontend/lib/server/engineRoutes.data.json`
     and `chess-engine/engine_routes.json`.
   - The web client builds its URLs from it.
   - `chess-engine/tests/test_engine_routes.py` checks that every listed route answers something
     other than 404/405, and that its copy equals `shared/`.
   - The frontend test checks that its copy equals `shared/` and that the request uses it.
2. **One bounded attempt per request.**
   - `engine.ts` gives each attempt a 25 s timeout; the route's `maxDuration` is 30.
   - It strips trailing slashes from the URL.
3. **Coded errors.** Every error body is `{ error, code, detail? }`:

   | Engine answer | Code | Route status | Server log |
   |---|---|---|---|
   | 404 | `engine_not_found` | 502 | Names the host, plus `x-render-routing` |
   | 401/403 | `engine_rejected` | 502 | Secret mismatch |
   | 502/504 or timeout | `engine_waking` | 504, `Retry-After: 10` | — |
   | Connection failure | `engine_unreachable` | 502 | — |
   | 503 with `Retry-After` | `engine_busy` | 503 | — |
   | Secret unset | `engine_unconfigured` | 503 | — |
   | Anything else (400 kept) | `engine_error` | 502 | — |

4. **Backoff in the browser, not the serverless function.**
   - `engine_waking`, `engine_busy` and `engine_unreachable` are retried after 2 s, 4 s, then
     every 8 s, until 60 s have passed (`features/offline/engineErrors.ts`).
   - After 3 s without an answer, the status line reads "Waking up the engine…".
   - The page sends `GET /api/maverick-move` on open, which pings the engine's public `/health`
     to start the boot early (rate-limited like moves).
   - After the deadline, a plain sentence with Retry; never the raw engine text.
5. **Old clients and responses.** Responses without a `code` keep the old behaviour (shown at
   once, F13 retry policy), so the existing tests still pin it.

## Consequences

- The production URL problem shows up in the Vercel logs as
  `GAMBIT_ENGINE_URL does not point at a running engine`, instead of as "Not Found" on the page.
- A cold start costs the player up to about a minute of "Waking up the engine…", not an error.
- Rate limits without Upstash were already logged once per process (`warnedUnconfigured` in
  `lib/server/rateLimit.ts`, tested); unchanged.
