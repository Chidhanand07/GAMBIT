# 0018. "Waking up the engine" only for a sleeping engine; a warm one is "thinking"

- Status: accepted
- Date: 2026-12-03

## Context

Players saw "Waking up the engine…" in the middle of games against MAVERICK. The page showed it in
two cases (ADR 0009):

- any move request still pending after 3 s (`WAKING_HINT_MS` in `useMaverickMove`);
- every silent retry, including a 503 "Engine busy".

Since ADR 0016 the engine runs one Stockfish on Render's 0.1 CPU. A normal medium or hard move can
take more than 3 s, and a move asked for during a game review gets 503 "Engine busy". Neither case
means the engine was asleep. A reply was also applied to `game` without checking that the position
was still the one it was asked for.

## Decision

- **Warmth state** (`features/offline/engineStatus.ts`): `unknown`, `awake` or `asleep`.
  - An answered move, or `GET /api/maverick-move` reporting `ready: true`, makes it `awake`.
  - A ping without an answer makes it `asleep`.
  - A 504/502 `engine_waking` reply makes it `asleep` only before the engine's first answer. After
    that, it triggers a health ping that decides.
- **Status line** (`pendingLabel`): "Waking up the engine…" only when `asleep`, or when `unknown`
  and the request has been pending for 3 s. An `awake` engine is "MAVERICK is thinking…" however
  long it takes.
- **Retries**: busy, waking and unreachable replies are asked again silently, waiting for the
  server's `Retry-After` (clamped to 1–15 s) or the 2/4/8 s backoff. The error with Retry appears
  only after `WAKE_DEADLINE_MS` (60 s) of failure.
- **No stale replies**: each request carries an id and the FEN it was asked for. A reply is
  applied only while both still match, so a new game or a takeback during a pending request drops
  its reply, and no move can be applied twice.
- **Keep-warm** (`features/offline/keepWarm.ts`): while a game against MAVERICK is on and the tab
  is visible, `GET /api/maverick-move` every 5 minutes (Render sleeps after 15 idle minutes).
  Hidden tab: no pings. Visible again: one ping at once. The pings stop when the game ends or the
  page closes.
- **Early wake**: `WakeMaverick` pings when "Computer" is chosen in the lobby; the setup page
  already pings when it mounts.

## Consequences

- A slow engine no longer looks like a broken one.
- Keep-warm costs one rate-limited GET per open, visible game every 5 minutes.
- If the engine falls asleep mid-game while the tab is hidden, the first move after returning may
  show "thinking" until the health ping (sent when the tab becomes visible) answers "asleep".
