# High-risk fix phase — decision log

Decisions taken while fixing the HIGH-risk items from
[`docs/refactor/REPORT.md` §5](../refactor/REPORT.md) across three stacked PRs
(`fix/high-1-game-server-security`, `fix/high-2-web-engine-security`,
`fix/high-3-supabase-lockdown`). ADR style: context, options, decision, why.

Priority order used whenever two goals pulled apart: security correctness >
no regressions in existing user-facing features > rulebook MUST rules >
backwards-compatible rollout > simplicity.

The refactor's own log stays in [`docs/refactor/DECISIONS.md`](../refactor/DECISIONS.md).
This phase keeps its decisions in this one file (`F-0xx` ids), as the fix brief asked,
instead of one file per ADR under `docs/refactor/adr/`.

| ADR | Title | PR | Items |
|---|---|---|---|
| [F-001](#f-001) | Branch from `origin/main`, target `preprod` | 1 | — |
| [F-002](#f-002) | `GAMBIT_ENGINE_URL` is canonical; `ENGINE_URL` stays as a warned fallback | 1 | G5 |
| [F-003](#f-003) | Socket payload schemas: strip mode, slug-safe ids, brief's ack shape | 1 | S15 |
| [F-004](#f-004) | Socket identity: handshake token verified by Supabase Auth; no socket for signed-out users | 1 | S2, G13 |
| [F-005](#f-005) | `join_game`: non-participants are spectators and are never linked to the game | 1 | S9 |
| [F-006](#f-006) | Rematch/challenge: requests stored in Redis for 60 s; answers consume them and use stored terms | 1 | S4 (+F1, G16) |
| [F-007](#f-007) | Moves are validated on the server with chess.js; FEN is the authority, UCI history adds repetition | 1 | S1, S10 |
| [F-008](#f-008) | The server decides results; one finalizer; `games.result` = `white` / `black` / `draw` | 1 | S3 (+G1) |
| [F-009](#f-009) | No draw-offer or abort events: the UI has neither | 1 | S3 |
| [F-010](#f-010) | Pre-PR review of PR 1: what was fixed, what was deferred | 1 | S1, S2, S3 |
| [F-011](#f-011) | Next.js pinned to 14.2.35; `/login` gets the Suspense boundary the patch line requires | 2 | NEXT-CVE |
| [F-012](#f-012) | Route-handler identity: `requireUser()` on `auth.getUser()`; which routes stay public | 2 | S5 |
| [F-013](#f-013) | Route input validation with zod; `.or()` filters only from UUIDs; two username rules | 2 | S7 |
| [F-014](#f-014) | Response DTOs are allow-lists; invite token never leaves the server in a game response | 2 | S8 |
| [F-015](#f-015) | Engine endpoints require `X-Engine-Key`; reviews only for existing, completed games | 2 | ENG-AUTH |
| [F-016](#f-016) | `/health` returns its Stockfish instance to the pool | 2 | G18 |
| [F-017](#f-017) | Profiles: column privileges + owner policies; no client INSERT; dead server action removed | 3 | S11 |
| [F-018](#f-018) | Invite tokens move to `game_invites` (service-role only), expand → deploy → contract | 3 | INV-TOKEN |
| [F-019](#f-019) | Drop `matchmaking_queue`; a migration-time guard that every public table has RLS | 3 | MATCHMAKING-QUEUE |
| [F-020](#f-020) | Database CI job; `supabase/config.toml`; duplicate migration version `00005` renamed | 3 | Tests |
| [F-021](#f-021) | New Supabase key names with legacy fallbacks; JS client pinned to the last Node 20 line; `supabase-py` 2.34.1 | 3 | SUPABASE-KEYS |

**Medium-risk phase** (four local stacked branches `fix/medium-1-platform-upgrade` …
`fix/medium-4-scaling-ops`; PR column = M1..M4). Same priority order.

| ADR | Title | PR | Items |
|---|---|---|---|
| [F-022](#f-022) | Medium phase is based on local `fix/high-3-supabase-lockdown` @ `70a94f9`; local-only work | M1 | — |
| [F-023](#f-023) | Node 26 everywhere; Railway builds the Dockerfile; Supabase client pins lifted | M1 | NODE-RUNTIME |
| [F-024](#f-024) | Next.js 16.4.6 + React 19; `proxy.ts` with an allow-list matcher and verified claims | M1 | NEXT-16 |
| [F-025](#f-025) | `requireUser()` verifies claims (`getClaims`); `requireFreshUser()` keeps `getUser()` for account changes | M1 | IDENTITY-PERF |
| [F-026](#f-026) | Debug route deleted; builds type-check; CI builds the app | M1 | S12, NX-14 |
| [F-027](#f-027) | One time-control model (`shared/time-control.json`), canonical `M+S`, one set of category thresholds | M2 | TIME-CONTROL (G4, F7, F9) |
| [F-028](#f-028) | Clocks live in `white_clock_ms` / `black_clock_ms` only, written on every move; no column is dropped yet | M2 | G2 |
| [F-029](#f-029) | Flag falls and abandonment end games through the one finalizer (`endGameIf`) | M2 | G3 |
| [F-030](#f-030) | One clock view; a disconnect charges time once and a reconnect never starts a clock | M2 | G8, G9 |
| [F-031](#f-031) | First-move timeout (30 s per side) aborts the game unrated; time rules are a table in `domain/clockVerdict` | M2 | FIRST-MOVE |
| [F-032](#f-032) | A disconnect before both sides have moved is adjudicated as an abort | M2 | G10 |
| [F-033](#f-033) | A move that arrives after flag fall is refused and the game ends on time at once | M2 | G7 |
| [F-034](#f-034) | Final clocks include the time used in the last, unfinished move; the rest of G11 was already fixed | M2 | G11 |
| [F-035](#f-035) | Chat stores and relays the client's `text`; bounded; closed when the game is over | M2 | G6 |
| [F-036](#f-036) | `match_found` carries a minimal opponent DTO; a failed game insert sends `match_failed`; `??` for ratings | M2 | G12 |
| [F-037](#f-037) | Engine and database failures are HTTP errors with a code (`AppError`); the username check fails closed | M2 | G14 |
| [F-038](#f-038) | Private games: no `game_start` for a creator re-join, invite page only for waiting games, null expiry never expires | M2 | G15 |
| [F-039](#f-039) | The abandonment countdown starts only when a player's last socket at that board is gone | M2 | MULTI-SOCKET |
| [F-040](#f-040) | Session registry entries are removed when the socket goes, the game ends, or the game turns out to be gone | M2 | G17 |
| [F-041](#f-041) | A socket is closed when its token expires; the client reconnects with a fresh one; 5 s before that counts as leaving | M2 | TOKEN-LIFETIME |
| [F-042](#f-042) | Redis errors propagate; the finished row is retried 3× with backoff; nothing is announced before Redis commits | M2 | ERRORS |
| [F-043](#f-043) | Moves, resign, chat, rematch and queue joins wait for the server's ack; refusals are shown as a toast | M2 | ACKS |
| [F-044](#f-044) | Stale-game detection reads the last move from `moves`, lazily; a failed read keeps the game | M2 | G22 |
| [F-045](#f-045) | One `CORS_ORIGINS` allow-list for Express and the Socket.IO handshake; rejections are a plain 403 | M3 | S13 |
| [F-046](#f-046) | Rate limits in shared stores: Redis for the game server, Upstash REST for the web app, a bounded queue in the engine; the limiters fail open | M3 | RATE-LIMITS |
| [F-047](#f-047) | One FEN check at the HTTP boundary of the engine, answering 400 | M3 | G19 |
| [F-048](#f-048) | A mate on the top line scores ±10000 (White's perspective); moves are parsed as UCI first, then SAN | M3 | G20 |
| [F-049](#f-049) | A game without moves is never reviewed; a side without moves has no accuracy | M3 | G21 |
| [F-050](#f-050) | Render builds the engine's Dockerfile, which is the only place Stockfish is installed; the MAVERICK weights stay in git with a checksum-verified download as fallback | M3 | ENGINE-BUILD |
| [F-051](#f-051) | One pure helper decides post-sign-in redirects: a same-origin path with exactly one leading `/` | M3 | S6 |
| [F-052](#f-052) | No console output from browser code; ESLint enforces it | M3 | S14 |
| [F-053](#f-053) | Ratings and statistics are written once per game, atomically, by `public.apply_game_result`; closes the SEC-04 deviation in F-017 | M3 | RATING-ATOMIC |
| [F-054](#f-054) | Express 5; one error middleware; routes throw instead of wrapping | M4 | EXPRESS-5 |
| [F-055](#f-055) | Structured logs with pino; `/livez` and `/readyz` | M4 | OBSERVABILITY |
| [F-056](#f-056) | Graceful shutdown on SIGTERM within a drain window; fatal errors exit for a restart | M4 | SHUTDOWN |
| [F-057](#f-057) | Dependabot, CodeQL (advanced setup) and a dependency-audit gate with an expiring allow-list | M4 | SUPPLY-CHAIN |
| [F-058](#f-058) | Schema drift is checked against the linked Supabase project on a schedule, not on every PR | M4 | SCHEMA-DRIFT |
| [F-059](#f-059) | The game server can run as several replicas behind one Redis | M4 | MULTI-INSTANCE |
| [F-060](#f-060) | One evaluation perspective for the engine (`services/perspective.py`) | L1 | ENG-PERSPECTIVE |
| [F-061](#f-061) | Stored reviews re-run by an engine-side script, dry run by default | L1 | ENG-PERSPECTIVE |
| [F-062](#f-062) | `/classify-move` answers 400 for an illegal move | L1 | ENG-CLASSIFY-ILLEGAL |
| [F-063](#f-063) | `/analyze` depth bounded to 1..20 | L1 | ENG-DEPTH-BOUND |
| [F-065](#f-065) | Ack timeouts, one retry for idempotent events only; challenge acks; re-queue takeover | L1 | ACKS |
| [F-066](#f-066) | Redis outbox re-drives game results the database refused | L1 | ERRORS |
| [F-067](#f-067) | HTTP tests bind 127.0.0.1: the 404/429 flakes were another process answering | L1 | FLAKY |
| [F-068](#f-068) | Socket and request ids in logs and outgoing calls | L1 | OBSERVABILITY |
| [F-069](#f-069) | Error-reporting port with an optional webhook (SEC-12) | L1 | OBSERVABILITY |
| [F-070](#f-070) | Drop the legacy `*_time_ms` clock columns | L1 | SCHEMA-CLEANUP |
| [F-071](#f-071) | Railway healthcheck on `/readyz` | L1 | OBSERVABILITY |
| [F-072](#f-072) | Server analysis depth limit matches the engine (20) | L1 | ENG-DEPTH-BOUND |
| [F-075](#f-075) | Socket and fetch callbacks read state via `useEffectEvent`; one join per connection | L2 | F2 |
| [F-076](#f-076) | History steps: live is the last snapshot | L2 | F6 |
| [F-077](#f-077) | One queue request; reconnect re-sends it with an ack | L2 | F8 |
| [F-078](#f-078) | Offline engine errors: bounded manual retry | L2 | F13 |
| [F-079](#f-079) | Disconnect countdown keyed on "counting" | L2 | EXHAUSTIVE-DEPS |
| [F-080](#f-080) | Profile Online badge reads the shared presence set | L3 | F11 |
| [F-081](#f-081) | One outcome reader; aborted is not a loss | L3 | F12 |
| [F-082](#f-082) | Peak from `peak_<category>`, hidden without one | L3 | F12 |
| [F-083](#f-083) | Analysis client parses the engine's real `/analyze` body | L3 | F14 |
| [F-084](#f-084) | A different end-of-game clip for a win | L3 | F17 |
| [F-085](#f-085) | Images through `next/image`; 0 frontend lint warnings | L3 | LINT |
| [F-086](#f-086) | Profile edits as the user; `service_role` loses UPDATE on profiles | L3 | S8-PRIV |
| [F-087](#f-087) | `/login` shows OAuth errors by known code | L3 | F17 |
| [F-088](#f-088) | `/api/maverick-move` relays 503 Engine busy | L3 | MAVERICK-503 |
| [F-090](#f-090) | Audit green by upgrading direct dependencies; no overrides or exceptions | L4 | SUPPLY-CHAIN |
| [F-091](#f-091) | FastAPI 0.162.7 with Starlette and AnyIO floors | L4 | SUPPLY-CHAIN |
| [F-092](#f-092) | socket.io 4.8.4 and lockfile refreshes | L4 | SUPPLY-CHAIN |
| [F-093](#f-093) | Unused axios removed; nanoid stays on 3.x | L4 | SUPPLY-CHAIN |
| [F-094](#f-094) | zod 3 → 4 with identical validation | L4 | SUPPLY-CHAIN |
| [F-095](#f-095) | No automatic dependency PRs: Dependabot config removed (owner decision; GIT-06 deviation) | – | SUPPLY-CHAIN |
| [F-096](#f-096) | Visual parity harness: Playwright + pixelmatch, five widths, shared masks, PARITY.md | V2-A1 | PARITY-HARNESS |
| [F-097](#f-097) | TEST Supabase project guard: env files, fail-closed production check, `db push --remote` | V2-A1 | PARITY-HARNESS |
| [F-098](#f-098) | Idempotent TEST seed via the admin API; live game through the private-invite flow; local stack | V2-A1 | PARITY-HARNESS |
| [F-099](#f-099) | Opt-in `Parity (visual)` CI job: manual or `parity` label; not a required check | V2-A1 | PARITY-HARNESS |
| [F-120](#f-120) | Rated games store both ratings before/after; only `apply_game_result` writes them | B1 | RATING-SNAPSHOT |
| [F-121](#f-121) | Rating chart, Peak and Low from the stored snapshots (supersedes F-082) | B1 | RATING-HISTORY |
| [F-122](#f-122) | Best win = highest opponent rating at the time, per pool, from the snapshots | B1 | BEST-WIN |
| [F-123](#f-123) | Openings from stored moves via a built-in ECO table; `moves` index and browser writes revoked | B1 | OPENINGS |
| [F-124](#f-124) | `games.end_reason` written by the finalizer; game length from the final FEN | B1 | GAME-ENDINGS |
| [F-125](#f-125) | "All" = best pool with ≥ 1 rated game; `leaderboard_rank` for any place; friends carry every pool | B1 | RANKINGS |
| [F-126](#f-126) | Board country chip: two-letter code derived from `profiles.country` via Intl | B1 | COUNTRY-CHIP |
| [F-127](#f-127) | Public-profile fields (city, website, favourites, pronouns, style, experience): CHECK + zod, owner-only grants | B1 | PROFILE-FIELDS |
| [F-160](#f-160) | Achievements "N in a row" and "Top N" from the longest win streak and the best pool's `leaderboard_rank` | STACK | ACHIEVEMENTS |
| [F-140](#f-140) | Preferences live in `public.user_preferences` (owner-only RLS, column grants); browser copy uploaded once | B3 | SETTINGS-PREFS |
| [F-141](#f-141) | What each Notifications / Privacy switch does, and where it is enforced | B3 | SETTINGS-PREFS |
| [F-142](#f-142) | Weekly digest, "Appear in search" and sign-in e-mails are stored but have nothing to drive yet | B3 | SETTINGS-PREFS |
| [F-143](#f-143) | Change e-mail: `updateUser` on the session client, token-hash confirm route, strict rate limit | B3 | CHANGE-EMAIL |
| [F-144](#f-144) | Two-factor: Supabase TOTP enrolled in the browser; AAL2 enforced on account changes and at sign-in | B3 | TWO-FACTOR |
| [F-145](#f-145) | Delete account: re-authenticate, ban, one SQL transaction (games anonymised to NULL), then the auth user | B3 | DELETE-ACCOUNT |
| [F-146](#f-146) | `premoves` / `allow_takebacks` stored as typed preference columns for the game server | B3 | SETTINGS-PREFS |
| [F-147](#f-147) | Piece sets Gambit / Classic / Line art: SVG artwork and the mockup's Unicode glyphs, via a piece-set context | B3 | PIECE-SETS |
| [F-163](#f-163) | One leaderboard: the opt-out view carries B1's columns and `leaderboard_rank` counts only listed players | STACK | LEADERBOARD-AGREE |
| [F-164](#f-164) | `delete_account` re-checked on the stacked schema; a uuid-column guard joins the FK guard | STACK | DELETE-ACCOUNT |
| [F-168](#f-168) | Root-layout account code keeps the landing lean: lazy Supabase client, no `/api/settings` without a session | STACK | LANDING-LEAN |

**Redesign v2 — parity fixes** (branch `v2/parity-fixes`, track A2–A4; F-100–F-109).

| ADR | Title | PR | Items |
|---|---|---|---|
| [F-100](#f-100) | Board coordinates are off by default: the Game and Analysis mockups win over the Settings sample row | v2 | A2-1 |
| [F-101](#f-101) | Sign in with "Email or username": server-side lookup, one failure message, one timing class | v2 | A2-2 |
| [F-102](#f-102) | Game screen = Game.dc.html: sound lives in Settings, no bell in a game, no "You" chip, typed slots for watchers / rating risk / country | v2 | A2-3 |
| [F-103](#f-103) | Analysis engine readout rebuilt from the design's "Game info" rows; no Reset (the mockup has none) | v2 | A2-4 |
| [F-104](#f-104) | Remaining chosen deviations follow the mockups: Mark all read, guest presence, Games row, friend status, preview marks, one Reset | v2 | A2-5 |
| [F-105](#f-105) | Screens without a mockup are built from the mockups' components; the legacy theme is deleted | v2 | A3 |
| [F-106](#f-106) | Accessibility at parity: focus ring, reduced motion, AA contrast fixes, notifications panel as a dialog, axe tests | v2 | A4 |
| [F-110](#f-110) | Home.dc.html is the landing page; signed-in and signed-out variants; hero claims | v2 | C |
| [F-111](#f-111) | Landing performance: lazy Supabase/socket.io, no guest 401, lazy audio, 2 KB symbol font, no trail on touch | v2 | C |
| [F-112](#f-112) | The landing resolves its viewer on the server and renders a seeded header | v2 | C |
| [F-113](#f-113) | Intro splash: composited wordmark, Escape, 44 px Replay hit area | v2 | C |
| [F-114](#f-114) | Landing metadata: canonical, share images, icons, robots, sitemap, JSON-LD from NEXT_PUBLIC_SITE_URL | v2 | C |
| [F-115](#f-115) | Landing e2e (Playwright) and the Landing (Lighthouse) workflow, not required yet | v2 | C |
| [F-116](#f-116) | Bundle analyzer behind ANALYZE=true (webpack build) | v2 | C |

**Redesign v2 — landing** (branch `v2/landing`, track C; F-110–F-119).

| ADR | Title | PR | Items |
|---|---|---|---|

**Redesign v2, live data** (branch `feat/design-data-live`; PR column = B2).

| ADR | Title | PR | Items |
|---|---|---|---|
| [F-130](#f-130) | Spectator counts in Redis with a heartbeat; the lobby reads them over its socket | B2 | LIVE-1 |
| [F-131](#f-131) | Friend "Away": each tab reports idleness in its presence payload | B2 | LIVE-2 |
| [F-132](#f-132) | The lobby's rating range is the matchmaker's own window, pushed when it widens | B2 | LIVE-3 |
| [F-133](#f-133) | The resign dialog's "about N rating points" is a socket ack from the real Glicko-2 service | B2 | LIVE-4 |
| [F-134](#f-134) | `/analysis?game=<id>`: a finished game's moves and stored review, private games for players only | B2 | LIVE-5 |
| [F-161](#f-161) | The Overview's Away slot (F-104) is fed by presence's away set; the profile-only `friendStatus` goes | STACK | AWAY-WIRING |
| [F-162](#f-162) | Finished games open on `/analysis?game=<id>`: profile Games "Review" and the result page's "Open in analysis" | STACK | ANALYSIS-LINKS |

**Redesign v2, track B4 — game actions** (branch `v2/game-actions`; PR column = B4).

| ADR | Title | PR | Items |
|---|---|---|---|
| [F-150](#f-150) | Draw offers are approved: the owner kept the "Draw offers approved" line in the brief | B4 | DRAW-OFFER |
| [F-151](#f-151) | Server-side draw offers: state in Redis, one offer per side per two own moves, accepted through the finalizer | B4 | DRAW-OFFER |
| [F-165](#f-165) | An accepted draw offer is stored as `end_reason = 'agreement'` (CHECK extended); profile counts it as "Stalemate or draw" | STACK | DRAW-OFFER |
| [F-152](#f-152) | Takebacks: undo own last move (two plies after a reply), opponent's per-game opt-in, per-ply clock snapshots, `moves` rows deleted | B4 | TAKEBACK |
| [F-153](#f-153) | Premoves: one queued move per player in Redis, played in the opponent's move transaction at zero thinking time | B4 | PREMOVE |
| [F-166](#f-166) | Takebacks and premoves follow the players' stored preferences, read by the game server; the per-game `takeback_pref` declaration is removed | STACK | GAME-PREFS |
| [F-167](#f-167) | The game server keeps DELETE on `moves` and UPDATE on every `games` column the game actions write; no migration needed, pinned by pgTAP | STACK | GAME-ACTIONS-GRANTS |

---

## F-001

**Branch PR 1 from `origin/main`, target `preprod`.**

- **Context.** The brief says to branch from `origin/preprod` unless `origin/main` has
  commits `preprod` lacks. `origin/main` has one such commit: `416502a` (merge of PR #19,
  `preprod` → `main`). `git diff origin/preprod origin/main` is empty, so the trees are identical.
- **Options.** (a) branch from `origin/preprod`; (b) branch from `origin/main`.
- **Decision.** (b), as the brief prescribes for this case. PR 1 still targets `preprod`.
- **Why.** Following the stated rule keeps the branch a descendant of both. The PR diff is
  unaffected because the trees match; the PR's commit list shows the extra merge commit.

## F-002

**`GAMBIT_ENGINE_URL` is the canonical engine URL variable on the game server (G5).**

- **Context.** `server/src/config/env.js` read `ENGINE_URL`, while `server/.env.example`,
  `README.md`, `DEPLOY.md` and `setup.md` all document `GAMBIT_ENGINE_URL`. A deployment
  configured from the docs silently talked to `http://localhost:8001`.
- **Options.** (a) rename the docs to `ENGINE_URL`; (b) read only `GAMBIT_ENGINE_URL`;
  (c) read `GAMBIT_ENGINE_URL`, fall back to `ENGINE_URL` with a warning.
- **Decision.** (c). A warning is also logged when neither is set and `NODE_ENV=production`.
  Each warning is logged once per process, because the accessor runs on every engine call (ADR 0101).
- **Why.** Docs were already consistent, so the code moves to them. The fallback means a
  deployment that set `ENGINE_URL` by reading the code keeps working (backwards-compatible rollout).
  The server no longer needs the engine for move legality (F-006), so a missing URL degrades
  analysis and game review only; that is why it warns rather than refusing to boot.

## F-003

**Socket payload validation: zod in strip mode, slug-safe ids, `{ ok:false, error }` acks (S15).**

- **Context.** No socket payload was validated. A `null` payload or a non-string `result`
  threw inside an async handler, which is an unhandled rejection (Node ≥ 15 exits, ending
  every live game). NODE-08 asks for `.strict()` schemas and an ack of
  `{ ok:false, code:'VALIDATION' }`; the fix brief asks for `{ ok:false, error:'invalid_payload' }`.
- **Options.**
  1. Schema mode: (a) `.strict()` — reject unknown keys; (b) default strip — drop them.
  2. Id format: (a) `z.string().uuid()`; (b) bounded slug `^[A-Za-z0-9_-]{1,64}$`.
  3. Ack shape: (a) the rulebook's `code`; (b) the brief's `error`.
- **Decision.** 1b, 2b, 3b. Schemas live in `server/src/sockets/schemas.js`; `wrap()` and
  `guard()` in `server/src/sockets/wrap.js`; `unhandledRejection` logging in
  `server/src/processHandlers.js`, installed by `start()`.
- **Why.**
  - *Strip, not strict:* the shipped frontend sends extra fields (`join_queue.user` is a whole
    profile; `make_move` carries `fen`/`san`/`captured`). Strict mode would reject live clients
    during a rolling deploy (no regressions > rulebook wording). Stripping gives the same safety:
    a key the schema does not name never reaches a service, so it can no longer be relayed to
    another user.
  - *Slug ids:* production ids are UUIDs, but the 600-test server suite uses readable ids
    (`white-user`, `game-1`). The slug charset excludes every character that has meaning in a
    PostgREST filter or a Redis key separator, which is the property that matters here; socket
    ids only ever reach `.eq()` (parameterised) and Redis keys. Next.js route handlers, where ids
    are interpolated into `.or()` strings, use strict `z.string().uuid()` (S7, PR 2).
  - *Ack shape:* the brief is explicit and newer than the rulebook sketch; one shape is used for
    every failure (`invalid_payload`, `internal_error`, or a domain reason such as `illegal_move`).
  - `time_control` / `is_rated` accept `null` as "not given": the frontend builds them from
    optional chains.
- **Deviation recorded.** NODE-08 `.strict()` and the `code` key are not followed, for the
  reasons above. NODE-07 says unknown errors and `uncaughtException` must log and exit; only the
  `unhandledRejection` logger the brief asked for was added, and it logs without exiting so one
  stray rejection cannot end every live game. `uncaughtException` keeps Node's default (exit).

## F-004

**Socket identity comes from a handshake token verified by Supabase Auth (S2, G13).**

- **Context.** The `authenticate` event stored whatever user id the client sent. Every
  identity-dependent check on the game server (turn order, chat sender, queue ownership) sat on
  top of that claim, so anyone could act as anyone.
- **Options.**
  1. Verification: (a) verify the JWT locally with the project JWT secret; (b) verify against
     the JWKS with `jose`; (c) `supabase.auth.getUser(token)` on the server's Supabase client.
  2. Signed-out visitors: (a) allow anonymous connections with no identity; (b) refuse them.
  3. `leave_queue` / `join_queue` payload ids: (a) reject payloads that carry a different id;
     (b) ignore payload ids entirely.
- **Decision.** 1c, 2b, 3b.
  - `server/src/services/tokenVerifier.js` wraps `auth.getUser`; `server/src/sockets/auth.js`
    is the `io.use` middleware. It rejects with `unauthorized` when the token is missing,
    malformed, unknown, or when verification throws (fail closed, SEC-09), and stores
    `socket.data.userId`.
  - On connection the server registers the session, joins `user_<id>` and runs the reconnect
    logic that `authenticate` used to run. The `authenticate` handler and the `authenticated`
    reply are deleted.
  - Handlers overwrite the acting id from `socket.data.userId` (`join_queue.user`,
    `from_user_id` on requests, `to_user_id` on accepts); the schemas do not even name those
    keys, so they are stripped before a service sees them.
  - Frontend: `lib/socket/connection.ts` passes `auth: (cb) => cb({ token })`, read from the
    Supabase session on every connect and reconnect. `SocketProvider` creates the socket only
    while a profile is loaded and closes it on sign-out. All `emit('authenticate')` calls are gone.
- **Why.**
  - *`getUser`*: it works unchanged for legacy HS256 projects and for projects on asymmetric
    signing keys, needs no extra secret on the game server, and also catches revoked sessions.
    The cost is one Auth round trip per connection (not per event), which is acceptable.
  - *Refuse anonymous sockets*: no page uses the socket while signed out (the lobby player count
    comes from Supabase presence, not `queue_status`), so an anonymous connection has no feature
    to serve and would only be an unauthenticated entry point (least privilege).
  - *Ignore rather than reject payload ids*: the deployed frontend still sends
    `join_queue.user` and `leave_queue(<id>)`. Ignoring them keeps old tabs working through a
    rolling deploy while making the values irrelevant.
- **Known limits (logged for the next phase).**
  - The token is checked when the connection is made. A socket that stays connected past the
    token's expiry keeps its identity until it reconnects (NODE-14 territory).
  - socket.io does not retry a handshake the server refused, so the client retries an
    `unauthorized` refusal itself every 5 s (covers a token that was mid-refresh).
  - **Deploy order:** an old frontend cannot connect to the new server (it sends no token), and
    a new frontend works against the old server but is not protected by it. Deploy the server
    and the frontend together; see the report's manual steps.

## F-005

**`join_game` links only the two players; everyone else is a spectator (S9).**

- **Context.** `join_game` linked *any* caller to the game in `userActiveGame` before the game
  was even loaded. When that socket disconnected, the server recorded a disconnect for the
  "black" side (anything that is not white), and the global clock forfeited black after 20 s.
  A stranger could end any game by joining and leaving.
- **Options.** (a) reject `join_game` from non-participants; (b) let them into the room as
  spectators but never link them; (c) keep linking and fix only the side calculation.
- **Decision.** (b). The link is created after the game is loaded and only when the verified
  user is `whiteId` or `blackId`. `handleDisconnect` re-checks participation before touching
  the game (defence in depth). `spectate_game` is unchanged and never linked.
- **Why.** Spectating through the game URL is an existing feature (the page shows a
  "Spectating" badge and calls `join_game` for every visitor), so (a) would remove it.
  (c) leaves a non-player able to pause a game's clock. With (b) a spectator receives state and
  broadcasts but has no path to the disconnect, clock or result logic.
- **Not changed.** Games are still publicly watchable by anyone signed in who knows the id.
  Private-game creators waiting on their invite page still join the room before the game exists
  in Redis; they are linked when the game starts and their page joins again.

## F-006

**Rematch and challenge requests are stored server-side; answers consume them (S4).**

- **Context.** `rematch_accept` / `challenge_accept` created a game between the two ids in the
  payload with the payload's time control, rated flag and colour. No request had to exist, so
  any socket could start a rated game between two other people, or force a game on someone.
  `rematch_decline` was relayed to whatever id the payload named.
- **Options.**
  1. Store: (a) in-process `Map`; (b) Redis key with TTL.
  2. Atomic read-and-delete: (a) `GETDEL`; (b) Lua script; (c) `MULTI` / `GET` / `DEL` / `EXEC`.
  3. Terms source: (a) the accept payload, checked against the stored request; (b) the stored
     request only.
- **Decision.** 1b, 2c, 3b.
  - `server/src/repositories/pendingRequestsRepository.js`: key
    `pending:<kind>:<requester>:<target>`, value = the proposed terms, TTL 60 s. `take()` reads
    and deletes in one transaction. Redis errors are **not** swallowed here (fail closed).
  - `socialService`: `request` stores then relays; `accept` and `decline` first `take` the
    request from `<payload.from_user_id>` to the verified answerer. No pending request →
    `{ ok:false, error:'no_pending_request' }` and nothing is emitted or created.
  - Rematch vs challenge differences (events, stored terms, seating) are a strategy table, so a
    third request type is a new entry, not another `if` (SOLID-03).
  - Accept/decline schemas accept only `from_user_id`; terms and colours sent with an answer are
    stripped before the service runs.
- **Why.**
  - *Redis + TTL*: survives a redeploy inside the 60 s window and is shared across instances
    (NODE-17); the TTL gives expiry for free. 60 s comfortably covers the UI's 30 s toast.
  - *MULTI/EXEC*: atomic on every Redis version and on Upstash. `GETDEL` needs Redis ≥ 6.2 and
    the deployed version is not known; Lua would work but is harder to fake faithfully in tests.
  - *Stored terms only*: one source of truth; there is nothing left for an accepter to tamper with.
- **Side effects (medium/low items fixed because the fix made them unavoidable).**
  - **F1** — `rematch_decline` now reaches the opponent: the client names the requester and the
    server notifies that requester. Previously the client addressed it to its own id.
  - **G16** — challenge colours are now right: the stored `color` is the challenger's choice.
    The Navbar no longer sends an (inverted) colour, and a missing colour means random instead
    of "challenger is black".
- **Known limits.** `from_username` / `by_username` are still display strings supplied by the
  client (length-capped by the schema); the ids next to them are verified. A rematch request's
  terms come from the requester's payload rather than from the finished game, exactly like a
  fresh challenge; the target still has to accept.

## F-007

**The game server validates every move itself with chess.js (S1, S10).**

- **Context.** `make_move` asked the engine to validate only when the payload had a `move`
  field. The frontend never sent one, so validation was skipped on every move and the client's
  FEN was stored as the position. When the engine was unreachable the client FEN was accepted
  too, and with no client FEN the stored FEN was deleted. `moves.uci` (NOT NULL) was written as
  `undefined`, so move rows very likely never persisted.
- **Options.**
  1. Where legality is decided: (a) keep the engine call but make it mandatory; (b) chess.js in
     the game server.
  2. What the server trusts as the position: (a) the stored FEN only; (b) the UCI history
     replayed from the start; (c) the stored FEN, upgraded to the replayed history when the
     history reproduces exactly that FEN.
  3. Concurrency: (a) keep `getGame` → validate → `updateGame`; (b) one atomic
     read–decide–write per game.
  4. Rejections: (a) drop silently; (b) `move_rejected { game_id, reason }` to the sender plus a
     fresh `game_state_sync`.
- **Decision.** 1b, 2c, 3b, 4b.
  - `server/src/domain/chessRules.js` (pure): `positionOf(game)` and `playMove(game, {from,to,promotion})`
    return server-computed `uci`, `san`, `fen`, `flags`, `captured`.
  - `server/src/domain/moveAuthorization.js` (pure): game exists → active → caller is a player →
    it is their turn (side to move read from the FEN). Reasons are an ordered table.
  - `gameStateRepository.mutateGame(gameId, fn)`: read, decide and write under the per-game
    lock. `moveRecorder.submit` uses it, so the same move sent twice is applied once.
  - The state gains `startFen`; `moveLog` entries are `{ move: <uci>, fen, san }`, all computed
    by the server. The schema accepts only `game_id`, `from`, `to`, `promotion`; a client `fen`,
    `san`, `move` or `captured` is stripped before the service runs.
  - `move_made` keeps the field names the page reads (`from`, `to`, `fen`, `san`, `captured`,
    `flags`, `whiteMs`, `blackMs`) and adds `move` (UCI); `promotion` appears only on a promotion.
  - The engine is no longer a dependency of `gameService`. There is no fallback path.
  - Frontend: `make_move` sends squares only; `move_rejected` clears the optimistic markers and
    the resync restores the board.
- **Why.**
  - *chess.js in-process*: legality must not depend on a second service being up (S10), and a
    network hop per move is latency for nothing. The library is pure, so the rules live in
    `domain/` and are unit-tested without mocks (SOLID-07, TEST-03).
  - *FEN as authority, history as an upgrade*: games already in Redis at deploy time have move
    logs without UCI, and games restored from the database after a restart have no log at all.
    Requiring a replayable history would brick them. The FEN alone gives full legality; the
    history only adds what a FEN cannot carry (threefold repetition, needed by S3). A history
    that is missing, corrupt or inconsistent is ignored rather than trusted.
  - *Atomic transition*: two rapid `make_move` events could both pass validation against the
    same position. The existing lock only covered the write.
  - *Tell the sender*: the page updates optimistically; without a rejection plus resync a
    refused move would leave the two boards different.
- **Trade-offs / limits.**
  - Replaying the history is O(moves) per move (well under a millisecond for a normal game).
  - Repetition history is lost across a server restart (the restore starts a new history at the
    restored FEN). Legality is unaffected.
  - The lock is per process. A multi-instance deployment needs a Redis-side transition
    (NODE-17), which is out of scope here and listed for the next phase.
  - `engineClient.validateMove` and the engine's `/validate-move` endpoint are now unused by the
    game server; they are left in place (PR 2 protects the endpoint) and listed as dead code.

## F-008

**Results are decided by the server through one finalizer (S3).**

- **Context.** The page ran chess.js, decided the game was over and emitted `game_end` with a
  result string. The server accepted that event from any socket (no participant check), parsed
  the winner by substring (`includes('white')` first, so "black beat white" was a white win),
  rated the game, and fell back to the client's `time_control` / `is_rated`. Resignation was
  the same event with a different reason.
- **Options.**
  1. Who ends a game: (a) keep the client event but verify the claim; (b) the server
     adjudicates after each move, plus a `resign` event.
  2. Finalization code: (a) leave it inside `gameService`; (b) one `endGame(gameId, {winner, reason})`
     module used by move endings and resignation.
  3. `games.result` for a decisive game: (a) keep writing `null`; (b) `white_wins` / `black_wins`
     (the schema comment); (c) `white` / `black` / `draw` (the server's own vocabulary).
  4. Clock and abandonment endings: (a) leave untouched; (b) route through `endGame`;
     (c) keep their code but share the atomic active → completed transition.
- **Decision.** 1b, 2b, 3c, 4c.
  - `server/src/domain/adjudication.js` (pure): an ordered rule table — checkmate, stalemate,
    insufficient material, threefold repetition, fifty-move rule. `gameService.makeMove`
    adjudicates the position after every accepted move.
  - `server/src/services/gameFinalizer.js`: `endGame` moves Redis active → completed with
    `mutateGame` (only one caller wins), removes the game from the active set, broadcasts
    `game_end`, clears session links, updates the row with the existing `status = 'active'`
    guard, then triggers the review and the rating update once. Time control and rated flag come
    from server state, with fixed defaults.
  - `resign { game_id }`: active participant only; the opponent wins by "Resignation".
  - The client `game_end` handler and schema are deleted. `parseOutcome` is deleted.
  - Frontend: resign emits `resign`; the page no longer detects game over or emits `game_end`;
    the only source of a result is the server's `game_end`.
- **Why.**
  - *Adjudicate on the server*: verifying a client's claim needs the same rules as deciding, so
    the claim adds nothing but an attack surface (NODE-16).
  - *`white` / `black` / `draw`*: every reader was checked (`grep` for `result` / `winner_id`):
    `frontend/features/profile/format.ts` and `frontend/lib/server/profileStats.ts` only test
    `result === 'draw'` and otherwise use `winner_id`; the server's restore path calls
    `resultLabel(row.result)`, which already expects `white` / `black`. So writing the outcome is
    safe for all of them and makes the restore correct. `white_wins` / `black_wins` exists only in
    a schema comment and no code reads it.
  - *Clock path shares the transition, keeps its code*: the brief asked not to change timeout /
    abandonment behaviour. But while the clock wrote `status: 'completed'` with a plain `setGame`,
    a flag fall racing a mate or a resignation could broadcast a second, contradictory `game_end`.
    Using the same `mutateGame` guard there is a three-line change with no behaviour difference
    when there is no race; it is what makes "only one finalizer wins" true.
- **Side effect — G1 fixed.** Finished games used to come back as "Draw" when re-joined after a
  restart (wins were stored with `result: null`, and the restore query did not select the
  column). New rows carry the outcome; for old rows the restore now falls back to `winner_id`
  (`outcomeOfRow`). The restore query selects `result, winner_id`.
- **Behaviour users will notice.** The reason on a finished game is the real one after a
  re-join (it is stored now) instead of "Game over". Draws by insufficient material, threefold
  repetition and the fifty-move rule are detected and end the game; before, only checkmate and
  stalemate ended it, and the two boards could disagree about repetition. "You Lost" after
  resigning appears when the server confirms it (a network round trip) rather than instantly.
- **Not changed (still open).** Timeout / abandonment payloads, the missing review trigger for
  those endings (G3), clocks persisted without the elapsed deduction (G11), a move accepted
  between flag fall and the next tick (G7).

## F-009

**No `offer_draw` / `accept_draw` / `decline_draw` / `abort` events were added.**

- **Context.** The brief says: if the current UI has any other way to end a game (draw offer,
  abort), implement it server-side so no feature is lost.
- **What the UI has.** `features/game/components/ActionBar.tsx` and `SidebarActions.tsx` offer
  sound, flip, step back and **Resign**. There is no draw-offer or abort control anywhere in
  `frontend/` (`grep -ri "draw offer\|offer_draw\|abort"` finds only the `aborted` status type
  and profile-history labels).
- **Decision.** Nothing to port, so nothing was added.
- **Why.** Adding events with no UI would be new, untested product surface in a security PR
  (YAGNI, SOLID-09). `resign` covers the one existing manual ending. The adjudication rule table
  and the single finalizer are the extension points a draw offer would use later.

## F-010

**Independent review of PR 1 before it was opened: fixed vs deferred.**

- **Context.** Before pushing, the PR 1 diff was reviewed by a second, independent pass
  (read-only) focused on impersonation, fail-open paths and races. It found no way for a client
  to act as another user, move for the opponent, decide a result or force a game on someone.
  It did find races around the new atomic transition, reproduced by running the real
  `gameService` + `gameStateRepository` over a fake Redis with latency (not against a live
  server), plus one frontend regression.
- **Fixed in PR 1** (each with a regression test that failed first):
  1. *A disconnect could undo a move.* `handleDisconnect` read the game, then wrote that
     snapshot back with `setGame`; a move accepted in between was overwritten in Redis while
     both boards and the database kept it. Now the disconnect is a `mutateGame` transition.
  2. *A disconnect could make a finished game active again.* Same code; the `status === 'active'`
     check now runs inside the lock.
  3. *A reconnect racing a move forfeited a connected player.* `reconnect` cleared
     `disconnectInfo` with `setGame`; a concurrent move wrote the old marker back and the clock
     ended the game as Abandonment 20 s later. Now a `mutateGame` transition.
  4. *The clock decided on a stale read.* `tickGame` read the game without the lock and
     `endOnClock` only re-checked the status. The verdict (`clockVerdict`, a pure function) is
     now taken again on the state read inside the lock, so a reconnect or a move that lands
     just before adjudication wins.
  5. *The socket closed whenever the profile fetch failed* (regression from S2: the socket was
     keyed on `profile?.id`, and `ProfileProvider` nulls the profile on any failed
     `/api/profile/me`, which it refetches on every token refresh). Mid-game that started the
     abandonment countdown. The socket now belongs to the last profile id seen and closes only
     on Supabase's `SIGNED_OUT` event or an account switch.
- **Why these and not the rest.** 1–4 are what makes the "atomic transition / one finalizer"
  claim of S1 and S3 true; shipping the claim with a hole next to it would be worse than not
  making it. 5 is a regression this PR introduced. All five are small and local.
- **Deferred (pre-existing or outside the listed items; logged for the next phase).**
  - Any one of a player's sockets disconnecting (closing a second tab; an old socket timing out
    after the new one connected) starts the abandonment countdown. Pre-existing.
  - `gameStateRepository.setGame` swallows Redis write errors, so a move or an ending can be
    broadcast without being stored. Pre-existing (the repository's documented contract);
    changing it touches every caller (NODE-17).
  - A database error in finalization is treated like "already finalized": no log, no rating,
    the row stays `active`. Pre-existing in the clock path; the new finalizer kept the same shape.
  - `time_control` is a free string up to 16 characters; `"-5"` parses to a negative clock if
    the target accepts such a challenge. The parsing is pre-existing (`domain/timeControl`);
    tightening the schema risks rejecting values current clients send, so it needs its own pass.
  - A rejected `resign` shows nothing in the UI; a `make_move` can be acked `internal_error`
    after it was applied if finalization throws (the page ignores acks today). Low impact.

## F-011

**Next.js 14.0.3 → 14.2.35 (exact pin), and the one thing the upgrade broke (NEXT-CVE).**

- **Context.** 14.0.3 is exposed to CVE-2025-29927 (middleware authorization bypass, fixed in
  14.2.25) and CVE-2025-55184 / CVE-2025-67779 (RSC denial of service, fixed in 14.2.35). The
  brief limits this phase to the 14.2.x line.
- **Options.** (a) `^14.2.35` range; (b) exact `14.2.35`.
- **Decision.** (b) for `next`; `@next/eslint-plugin-next` moves to `^14.2.35`. The repository
  has no `eslint-config-next` (the flat config uses the plugin directly), so there was nothing
  else to bump.
- **Why exact.** The version *is* the fix. A range could resolve lower from a stale lockfile or a
  mirror, and a guard test (`__tests__/security/nextVersion.test.ts`) asserts both the installed
  version and the declared one.
- **What the patch upgrade broke.** `next build` failed prerendering `/login`:
  "useSearchParams() should be wrapped in a suspense boundary" (enforced since 14.1). Jest and
  `tsc` do not catch this; it was found by running a production build. `app/login/page.tsx` now
  renders its form inside `<Suspense>`. Nothing else needed changing: the full build completes
  and the test, type and lint gates are unchanged.
- **Not done.** NX-01 says 14.x must not ship after this stopgap; the move to 15.5 / 16.4 is
  out of scope here and stays at the top of the next phase. `typescript.ignoreBuildErrors` and
  `eslint.ignoreDuringBuilds` are still set in `next.config.js` (S12, not a listed item). CI does
  not run `next build`, which is why this break was invisible to the test suite.

## F-012

**Next.js route handlers identify the caller with `supabase.auth.getUser()` (S5).**

- **Context.** `lib/server/identity.ts` base64-decoded the access token in the
  `sb-<ref>-auth-token` cookie, read `sub` and `exp`, and never checked the signature. The
  handlers then queried with the service-role client (which bypasses RLS). A hand-made cookie
  with someone else's id acted as that user on every route. `/api/games/[id]` used
  `getSession()`, which also only reads the cookie.
- **Options.**
  1. Verification: (a) verify the JWT locally with the JWT secret; (b) `getClaims()` (local
     verification against the JWKS, falling back to a network call for HS256 projects);
     (c) `getUser()` (Supabase Auth checks signature, expiry and revocation).
  2. `@supabase/ssr`: (a) stay on 0.1.0 with the `get/set/remove` cookie API; (b) upgrade to
     current and use `getAll/setAll`.
  3. Cookie encoding after the upgrade: (a) the new default (`base64url`); (b) `raw`.
  4. Routes that used to answer signed-out callers with an empty 200 (`friends/pending`,
     `friends/status`, `games/active`, `friends`): (a) keep the soft answer; (b) 401.
  5. Public-profile routes (`profile/[username]`, `/games`, `/stats`), which had no check at
     all: (a) leave public; (b) require a signed-in caller.
- **Decision.** 1c, 2b, 3b, 4b, 5b.
  - `requireUser()` → `{ ok: true, userId } | { ok: false, response: 401 }`, built on
    `createSessionClient(cookies()).auth.getUser()`. Any error, missing user or thrown lookup is
    "not signed in" (fail closed). The old decoders and `getSessionUser` are deleted.
  - Every handler under `app/api/**` calls `requireUser()` before creating the service-role
    client, except four that are public on purpose, each marked with a comment:
    `auth/login` and `auth/signup` (they create the session/account), `leaderboard` (usernames
    and ratings, identical for every caller), `maverick-move` (the offline "play the computer"
    page works signed out and touches no user data).
  - `@supabase/ssr` 0.1.0 → 0.12.7. Its peer dependency forced `@supabase/supabase-js` in the
    frontend to ^2.119 here rather than in PR 3 (logged; the server and engine upgrades stay in PR 3).
  - Every identity-reading route exports `dynamic = 'force-dynamic'` (NX-11).
- **Why.**
  - *`getUser()`*: it is what the brief specifies, works for HS256 and asymmetric projects alike,
    and honours sign-out/revocation. Cost: one Auth round trip per API request, where there was
    none. `getClaims()` removes that cost once the project is on asymmetric signing keys; that
    switch is a one-line change in `getVerifiedUserId` and is listed for the next phase.
  - *`raw` cookie encoding*: `middleware.ts` parses the session cookie itself for its optimistic
    redirect, and existing browsers hold cookies in the old raw format. `base64url` would have
    logged everyone out and made the middleware redirect every protected page to `/login`.
    `raw` keeps both working with no migration (backwards-compatible rollout).
  - *401 instead of soft answers*: every caller already handles a non-OK response
    (`res.ok ? … : fallback`), so the UI is unchanged, and "unauthenticated → 401" becomes
    uniform and testable.
  - *Profile routes need a session*: `/profile`, `/challenge` and `/leaderboard` are behind the
    login wall in `middleware.ts`, so no signed-out page reads them. Leaving them open would let
    anyone enumerate users through a service-role query with no session at all.
- **Found while verifying (would not have been caught by Jest).** A production `next build`
  showed that a `try/catch` around `cookies()` swallowed Next's "dynamic server usage" signal,
  so GET handlers such as `/api/notifications` were candidates for prerendering: a 401 baked in
  at build time and served to everyone. `cookies()` is now called outside the `try`, the routes
  are `force-dynamic`, and a test asserts the signal propagates.
- **Not changed.** `middleware.ts` still makes its redirect decision from the unverified cookie.
  That is allowed as an optimistic check (NX-09) and is no longer the last line of defence, since
  every route handler verifies. `/api/debug/session` still exists in production (S12, not a
  listed item); it now answers only its own signed-in caller. `lib/supabase/middleware.ts`
  (unused `updateSession`) still uses the deprecated cookie API.

## F-013

**Every route param, query value and body is parsed with zod; filter strings take UUIDs only (S7).**

- **Context.** `GET /api/friends?userId=…` put the raw query value into a PostgREST `.or()`
  filter string (`requester_id.eq.<value>,addressee_id.eq.<value>`). A value containing `,`
  or `(` rewrote the filter, and the query ran with the service-role key. Elsewhere `limit` /
  `offset` went through `Number()` unchecked (NaN reached `.range()`), a `null` JSON body threw,
  and the signup route applied no username rule at all.
- **Options.**
  1. Where filter strings are built: (a) keep them next to each query and validate the inputs
     at each route; (b) one module of builders that itself refuses non-UUIDs.
  2. Usernames: (a) one strict regex everywhere; (b) a strict rule for *new* names and a wider,
     still safe one for *lookups*.
  3. Invalid route params: (a) always 400; (b) 400 for ids on mutating friend routes, 404 for
     "which resource" params (`games/[id]`, `profile/[username]`).
- **Decision.** 1b, 2b, 3b.
  - `lib/server/filters.ts`: `participantFilter`, `eitherSideFilter`, `betweenUsersFilter`. Each
    validates its arguments with `z.string().uuid()` and throws otherwise. No other code
    interpolates into a filter string.
  - `lib/server/validation.ts`: the schemas plus `parseInput` / `parseJsonBody`, which return
    the data or a ready 400. The rejected input is never echoed back.
  - Applied in every route: UUID params, enum `action` / `field`, integer `limit` (1–50, capped)
    and `offset` (0–100 000), bounded strings for bodies, a time-control pattern with a
    1–180 minute range for private games.
- **Why.**
  - *Builders that refuse*: validation at the route protects today's callers; a builder that
    cannot produce an unsafe string protects the next caller too (and the verified user id is
    checked as well, at no cost).
  - *Two username rules*: new names follow the rule the signup form already shows
    (`[A-Za-z0-9_]{3,20}`), now enforced on the server. Lookups go through parameterised
    `.eq('username', …)`, so they cannot inject; a single strict rule there would make any
    older account whose name contains `.` or `-` unreachable. The lookup rule
    (`[A-Za-z0-9_.-]{1,40}`) only keeps out separators and oversized values.
  - *404 for resource params*: a malformed game id or username names nothing, so "not found" is
    the accurate answer and matches what the pages already handle.
- **Behaviour changes.** A private game with a time control outside 1–180 minutes (or not of
  the form `10`, `5+3` or a preset id) is refused with 400. Signup with a username outside the
  form's rule is refused by the server too. `?limit=abc` is a 400 instead of an empty page.
- **Not changed.** `PATCH /api/profile/me` still nulls fields that are omitted (F18).

## F-014

**Game and profile responses are allow-listed DTOs (S8).**

- **Context.** `GET /api/games/[id]` returned the whole `games` row (`select *`) to anyone,
  signed in or not, including `invite_token` and `invite_expires_at`. The Express
  `GET /api/games/join/:token`, `POST /api/games/join/:token` and the `game_start` socket
  broadcast also sent the whole row. `GET /api/profile/[username]` returned every profile
  column of another user (`sex`, `is_public`, Glicko deviation/volatility).
- **Options.** (a) delete the secret keys from the row before responding (deny-list);
  (b) select only the needed columns; (c) build the response from an allow-list of keys.
- **Decision.** (c).
  - Frontend `lib/server/dto.ts`: `toGameDto` (game columns + a public summary of the embedded
    players) and `toPublicProfileDto`. Used by `GET` and `PATCH /api/games/[id]` and
    `GET /api/profile/[username]`. `GET /api/games/[id]` requires a signed-in caller (S5).
  - Server `src/domain/gameDto.js`: `toPublicGame`, exposed through the private-game service
    and used by both invite endpoints and by `socialService.announceGameStart`.
- **Why.**
  - *Allow-list over deny-list*: a deny-list protects only against the columns someone
    remembered. PR 3 moves the token to its own table; until then, and for any column added
    later, an allow-list fails safe.
  - *Not "select fewer columns"*: the live database has drifted from the migrations before
    (`clock_deadline`, `peak_*` are read by the code but created by no migration here).
    Selecting a column that does not exist is a 400 from PostgREST for every request, whereas
    picking keys from whatever `*` returns cannot break a page.
- **Audit of the other routes** (what each returns):
  - `games/active`: a fixed column list, no token. `games/private/create`: `{ token, game_id }`
    to the creator, which is the point of the route.
  - `profile/me`, `notifications`: the caller's own rows. `profile/[username]/games`, `/stats`,
    `leaderboard`, `friends*`: fixed column lists or computed values, no secret columns.
  - Socket `match_found` still spreads the inserted `games` row (its invite columns are null
    for matchmaking games) and the opponent's queue entry including `socketId` (G12, not a
    listed item; logged for the next phase).
- **Behaviour change.** None for the UI: the keys kept are the ones the game, result, review,
  join and profile pages read (checked with `grep` over `features/` and `app/`).

## F-015

**Every engine endpoint except `GET /health` requires a shared secret (ENG-AUTH).**

- **Context.** The FastAPI engine was open to the internet: anyone who knew the Render URL could
  run Stockfish analyses (CPU), ask for computer moves, and POST `/analyse-game` with any
  `game_id`, which **writes** accuracy and move classifications into that `games` row with the
  service-role key.
- **Options.**
  1. Caller authentication: (a) network allow-list; (b) a shared secret header; (c) per-caller
     signed tokens.
  2. No secret configured: (a) run open (as today); (b) refuse.
  3. `/analyse-game` target check: (a) trust the caller now that it is authenticated;
     (b) also verify the game exists and is completed.
  4. Callers without a secret: (a) send the request and let the engine refuse it; (b) do not
     send it.
- **Decision.** 1b, 2b, 3b, 4b.
  - `chess-engine/auth.py`: `require_engine_key`, a FastAPI dependency comparing `X-Engine-Key`
    with `ENGINE_SHARED_SECRET` using `hmac.compare_digest`. No secret → 503 and an error log;
    wrong or missing key → 401. `main.py` attaches it to every router except health, and a test
    walks `app.routes` so a new route cannot be added unprotected without failing.
  - `/docs`, `/redoc` and `/openapi.json` are switched off.
  - `/analyse-game`: `game_id` must be a UUID; `services/review.game_review_status` looks the game
    up first (404 unknown, 409 not completed, 503 if the database is unconfigured or the lookup
    fails); the write itself also filters on `status = 'completed'`.
  - Callers: the game server's `engineClient` (validate / analyse / analyze) and the Next.js
    `/api/maverick-move` proxy send the header. Both read `ENGINE_SHARED_SECRET` from server-side
    env only; neither sends a request when it is unset (the server rejects the call, the proxy
    answers 503). The frontend proxy also adopts `GAMBIT_ENGINE_URL` with `ENGINE_URL` as fallback.
- **Why.**
  - *Shared secret*: Render, Railway and Vercel have no shared private network or stable egress
    IPs on the plans in use, so an allow-list is not available; per-caller tokens add key
    management for two callers that are both ours. One secret, compared in constant time, is the
    smallest thing that closes the hole.
  - *Refuse without a secret*: "unset means open" is exactly the state being fixed.
  - *Still check the game*: authentication says who is calling, not that the request makes
    sense. The game server only asks for a review after it has completed the game, so the check
    costs one indexed lookup and removes "overwrite the review of any game" even for a caller
    that holds the secret.
- **Deploy consequence (see the report's manual steps).** Set the same `ENGINE_SHARED_SECRET` on
  Render, Railway and Vercel **before or together with** this deploy. An engine deployed without
  it answers 503 to everything except `/health`; a game server without it skips analysis and
  post-game review (moves and results are unaffected, they no longer use the engine).
- **Not changed.** `/validate-move` and `engineClient.validateMove` still exist but nothing calls
  them since F-007 (dead code, listed for removal). `scripts/test-deployment.sh` only probes
  `/health`, which stays public.

## F-016

**`GET /health` returns its Stockfish instance to the pool (G18).**

- **Context.** `/health` called `get_stockfish_instance()` and never released it. Render probes
  `/health` continuously, so after `STOCKFISH_POOL_SIZE` probes the pool was empty and every
  analysis answered 503 (after a 10 s wait) until the process restarted.
- **Decision.** The handler uses the pool's context manager (`with seams.get_engine(1) as sf`),
  which puts the instance back on exit, including on an exception.
- **Why the context manager and not an explicit release.** It is the pool's own acquire/release
  pairing, so there is no path that forgets the second half.
- **Test.** `tests/test_health_pool.py` runs against the *real* pool functions (filled with fake
  engines), not the acquire/release doubles the other tests patch in: it probes `/health` five
  times the pool size and then runs an analysis successfully. The old code fails it.

## F-017

**`profiles`: users can change four cosmetic columns of their own row and nothing else (S11).**

- **Context.** RLS decides which *rows* a role may touch, not which *columns*. The
  `profiles_update` policy (`USING (auth.uid() = id)`) therefore let any signed-in user update
  every column of their own row with the public API key: `rating_rapid`, `wins`,
  `games_played`, … The `profiles_insert` policy was `WITH CHECK (true)`: anyone, signed in or
  not, could insert a profile row for any id.
- **Options.**
  1. Protect ratings with: (a) a trigger that rejects changes to rating columns; (b) column
     privileges; (c) move ratings to a separate table.
  2. `INSERT` for `authenticated`: (a) grant it on the non-rating columns; (b) grant nothing.
  3. Revoke only `INSERT, UPDATE` (the brief's wording), or also `DELETE` / `TRUNCATE`.
- **Decision.** 1b, 2b, and revoke everything but `SELECT`.
  - `REVOKE ALL … FROM PUBLIC, anon, authenticated`; `GRANT SELECT` to both API roles;
    `GRANT UPDATE (display_name, bio, country, avatar_url)` to `authenticated`;
    `GRANT ALL` to `service_role`.
  - `profiles_insert`: `TO authenticated WITH CHECK ((select auth.uid()) = id)`.
    `profiles_update`: `TO authenticated`, the same predicate on `USING` and `WITH CHECK`.
- **Why.**
  - *Column privileges*: this is the mechanism Postgres has for exactly this, it is enforced
    before any policy or trigger runs, and it fails loudly (`42501`) rather than silently.
    SEC-04 asks for it by name. A separate ratings table is the cleaner long-term shape but a
    much larger change (every reader), so it is left for later.
  - *Which columns*: derived from the code. `PATCH /api/profile/me` is the only profile edit
    path and writes exactly `display_name`, `bio`, `country`, `avatar_url`. `sex` and
    `is_public` exist in the schema but no code edits them, so they are not granted.
  - *No INSERT grant*: every profile insert in the app goes through the service role (signup,
    the OAuth callback, the auto-create in `GET /api/profile/me`); `grep` finds no client-side
    `.from('profiles').insert`. The corrected policy stays in place as the second line of
    defence if a grant is ever added back.
  - *DELETE / TRUNCATE too*: no client path uses them, and `TRUNCATE` is not subject to RLS at
    all. Least privilege costs nothing here.
- **Unaffected.** The game server (ratings, statistics) and the Next.js routes use the
  service-role / secret key, which bypasses RLS and keeps full privileges. Reading profiles is
  unchanged.
- **Also removed: `frontend/app/actions/auth.ts`.** A `'use server'` action,
  `createProfile({ userId, username, email })`, that inserted a profile for **any caller-supplied
  user id** with the service-role key and no authentication. Nothing imports it, so Next.js
  does not expose it today and it could not have worked (it writes an `email` column that does
  not exist). It was found while listing every writer of `profiles` for this item; leaving a
  ready-made, unauthenticated service-role insert one import away from being live is the kind of
  thing this phase exists to remove.
- **Deviation from SEC-04, on purpose.** SEC-04 has two halves: revoke table-level `UPDATE` on
  `profiles` and re-grant cosmetic columns (done here), and write ratings and results only
  through a `security definer` function. The second half is not done: the game server still
  writes them directly with the secret key. Moving those writes into a database function
  changes the rating path of every finished game and is not needed to close S11 (clients can
  no longer write the columns either way), so it is left for the next phase.
- **Tests.** `supabase/tests/01_profiles_rls.test.sql` (31 assertions, as `authenticated`, `anon`
  and `service_role`): rating/statistics updates raise `42501` and the row is checked unchanged;
  display fields update; another user's row is affected 0 times; inserts are refused; the policy
  definitions and the exact set of updatable columns are asserted. Run against the old schema,
  22 of the 31 fail.

## F-018

**Invite tokens live in `public.game_invites`, not on `public.games` (INV-TOKEN).**

- **Context.** `games` has the policy "Games are viewable by everyone" (`USING (true)`), and it
  carried `invite_token` and `invite_expires_at`. With nothing but the public API key anyone
  could `select invite_token from games where status = 'waiting'` and join other people's
  private games. S8 stopped the *application* from returning the token; the *database* still
  handed it out.
- **Options.**
  1. (a) column privileges on `games` (revoke `SELECT (invite_token)`); (b) a narrower `SELECT`
     policy on `games`; (c) move the token to its own table.
  2. Rollout: (a) one migration that adds the table and drops the columns; (b) expand →
     deploy → contract in two files.
  3. Invites created by the *old* code between "expand" and the new deploy: (a) accept that
     they are lost; (b) mirror them with a trigger until "contract".
- **Decision.** 1c, 2b, 3b.
  - **(a) `20261112100100_game_invites_expand.sql`**: `game_invites(game_id pk → games on delete
    cascade, token unique not null, expires_at, created_at)`, RLS enabled with **no policies**,
    `REVOKE ALL` from `PUBLIC, anon, authenticated`, backfill from `games`, and a trigger that
    mirrors `games.invite_token` writes into the new table.
  - **Code**: the game server (`gameInvitesRepository`, `privateGameService`) and the Next.js
    `POST /api/games/private/create` insert the game without any token column and store the
    invite separately; a lookup goes token → `game_invites` → `games` by id. If the invite
    cannot be stored the game row is deleted again.
  - **(b) `20261112100300_game_invites_contract.sql`**: one more backfill, drop the trigger, the
    function, the index and both columns.
- **Why.**
  - *Own table*: column-level `SELECT` revokes break `select *` for the API roles (PostgREST
    answers 401/403 for the whole request), and every existing reader of `games` uses `*`. A
    row policy cannot hide a column. A separate table with RLS and no policies is invisible to
    the API roles by construction, which is also what the brief specifies.
  - *Two steps*: dropping the columns in the same migration would break the running server (it
    filters `games` by `invite_token`) for as long as the deploy takes, and makes the migration
    impossible to roll back without data loss.
  - *Mirror trigger*: invites are valid for 48 hours. Without it, an invite created in the
    minutes between applying (a) and the new server going live would be a dead link.
- **Deploy order (also in the report).**
  1. Apply `20261112100000`, `…100100` (expand) and `…100200`.
  2. Deploy the game server and the frontend from this PR.
  3. Apply `…100300` (contract).
  `supabase db push` applies every pending file at once, so do not use it for this release
  unless step 2 is already done; apply the files individually (SQL editor or `psql -f`) and then
  record them with `supabase migration repair --status applied <version>`.
- **Rollback.** Before (b): redeploy the old code; the columns are still there and the trigger
  kept them authoritative for anything the old code wrote, but invites created by the *new*
  code exist only in `game_invites`, so those links stop working (they can be copied back with
  one `UPDATE … FROM game_invites`). After (b): re-add the two columns and copy the tokens back
  from `game_invites` before redeploying old code.
- **Behaviour.** None visible. The creator still gets the token once, from the create route;
  the join page still resolves it through the game server. The server no longer logs the token
  when an invite has expired.
- **Tests.** `supabase/tests/02_game_invites.test.sql` (13 assertions): `anon` and `authenticated`
  get `42501` on any access to `game_invites`; a `games` row has no token columns;
  `service_role` reads the invite; one invite per game; cascade on delete.

## F-019

**`public.matchmaking_queue` is dropped; a guard fails the migration if any public table lacks RLS (MATCHMAKING-QUEUE).**

- **Context.** The initial schema created `matchmaking_queue` and never enabled RLS on it. With
  Supabase's default grants that means the public API key could read and write it freely.
  Matchmaking has always run in the game server's memory; `grep -rn matchmaking_queue` over the
  whole repository finds only the `CREATE TABLE` line.
- **Options.** (a) enable RLS and leave the table; (b) drop it. For the "all tables have RLS"
  check: (a) a pgTAP test only; (b) a check inside a migration; (c) both.
- **Decision.** Drop the table (`DROP TABLE IF EXISTS`), and (c): the migration ends with a `DO`
  block that raises, naming the tables, if any ordinary or partitioned table in `public` has
  RLS disabled; `supabase/tests/00_schema_guards.test.sql` asserts the same thing.
- **Why.** Dead, unprotected, API-reachable tables should not exist. The in-migration guard
  catches drift on the *real* database at the moment the migration is applied (the live schema
  has diverged from these files before), which a CI test against a freshly built database
  cannot. The pgTAP test keeps the property true for every future migration.
- **Operational note.** If the live database has some other table in `public` without RLS, this
  migration stops with `Row level security is not enabled on: …`. That is intended: enable RLS
  on it (or drop it) and re-run. Nothing has been changed at that point, because the migration
  runs in one transaction.

## F-020

**A "Database (Supabase)" CI job; `supabase/config.toml`; one existing migration file renamed.**

- **Context.** There was no automated check of the database at all (TEST-04), no
  `supabase/config.toml` (so the CLI could not start a local stack), and two migration files
  shared the version prefix `00005` (`00005_fix_rating_precision.sql`, `00005_schema_fixes.sql`).
- **Decision.**
  - `.github/workflows/tests.yml` gains a job that runs `supabase start`, `supabase db reset`
    and `supabase test db` (pgTAP) on every pull request and on pushes to `main` / `preprod`.
  - `supabase/config.toml` with only `project_id`; everything else is the CLI's default.
  - `00005_schema_fixes.sql` is renamed to `00006_schema_fixes.sql`. **Its content is unchanged**
    (`git` records a pure rename).
- **Why the rename, given "never edit an existing migration".** The Supabase CLI keys applied
  migrations by the numeric prefix. Two files with the same prefix cannot both be recorded, so
  `supabase db reset` cannot build the database from these files, and the new CI job could not
  run. The rename keeps the original order (`00005_fix_rating_precision` then the schema fixes),
  changes no SQL, and is the one-time reconciliation SEC-08 itself asks for. It is the smallest
  change that makes the listed CI job possible, so it is logged here rather than left out.
- **What the owner must do because of it.** Nothing if the remote project has no migration
  history (the old files say "run this in the SQL editor", which suggests it does not). If
  `supabase migration list` does show `00005` as applied remotely, run
  `supabase migration repair --status applied 00006` once so the renamed file is not re-run.
- **What was and was not run.** The pgTAP tests have **not** been executed with pgTAP on this
  machine: there is no Docker or Supabase CLI here, and downloading pgTAP was not permitted.
  What *was* run locally, on a throwaway Postgres 17 cluster with hand-made stand-ins for the
  Supabase roles, `auth.uid()` and the default grants:
  - every migration, old and new, applied in order from an empty database;
  - an invite created between "expand" and "contract" ends up in `game_invites`;
  - the three test files, through a small local stand-in for the pgTAP functions they call:
    8 + 31 + 13 assertions pass on the migrated schema, and 5 + 22 fail on the old one (the
    third file cannot even start there, the table does not exist).
  The first real pgTAP run is this PR's "Database (Supabase)" check. If it fails on something
  the stand-in could not model (the real `auth.users` columns, the exact text pgTAP expects),
  that is the place to look.

## F-021

**Publishable / secret keys under their documented names, with the legacy names as fallbacks (SUPABASE-KEYS).**

- **Context.** Supabase is deprecating the `anon` and `service_role` JWT keys by the end of 2026
  in favour of `sb_publishable_…` and `sb_secret_…` keys
  ([API keys guide](https://supabase.com/docs/guides/api/api-keys)). The app read only the legacy
  variable names, under three different spellings.
- **Decision: variable names.** New name first, legacy names as fallbacks; when both are set the
  new one wins.

  | Service | New (canonical) | Fallbacks |
  |---|---|---|
  | Frontend, browser + server | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
  | Frontend, server only | `SUPABASE_SECRET_KEY` | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_KEY` |
  | Game server | `SUPABASE_SECRET_KEY` | `SUPABASE_SERVICE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
  | Engine | `SUPABASE_SECRET_KEY` | `SUPABASE_SERVICE_KEY` |

  The names are the ones Supabase's guide recommends. Each service keeps its *own* historical
  fallback order, so a deployment that has two legacy names set resolves exactly as before.
- **Decision: keeping the secret key out of the browser.**
  - The secret key is read in one `server-only` module (`frontend/lib/server/env.ts`); the public
    key in `frontend/lib/supabase/publicEnv.ts`, which **throws** if the value starts with
    `sb_secret_` (a secret pasted into a public variable is refused, not shipped).
  - `createAdminClient()` throws when no secret key is configured, instead of building a client
    that fails later.
  - A test scans the source: no file outside `lib/server`, `app/api` and `app/auth/callback`
    mentions a secret variable, every `lib/server` module is marked `server-only`, and no
    `NEXT_PUBLIC_*SECRET*` / `*SERVICE*` name exists. A production build with new-style keys was
    checked by hand: the publishable key is inlined into client chunks, the secret key appears
    nowhere under `.next/static`.
- **Decision: client library versions.**
  - **`@supabase/supabase-js` `~2.109.0` in the frontend and the game server**, and
    **`@supabase/ssr` `0.12.0`** in the frontend. This *revises PR 2*, which had taken
    `@supabase/ssr` 0.12.7 and with it `supabase-js` 2.119.
  - **`supabase` (Python) 2.0.2 → 2.34.1** in the engine, with `httpx` 0.24.1 → 0.27.2 and an
    explicit `websockets==15.0.1`.
- **Why those versions.**
  - *Why not the newest `supabase-js`*: every release from 2.110 on declares `engines.node >= 22`
    (checked on the registry), and 2.119 prints a deprecation warning on Node 20 at every cold
    start. CI runs Node 20, the server's Dockerfile says Node 18, and the brief says not to
    upgrade Node. 2.109.0 is the last release that supports Node 20, and `@supabase/ssr` 0.12.0
    is the newest `ssr` release whose peer range (`^2.108.0`) accepts it. The game server's
    lockfile already resolved to 2.103.3, so this is a small step for it.
  - *Do the new keys need a newer JS client at all?* Supabase's guide states no minimum version.
    The pinned line was released in 2026, long after the new keys shipped, so I did not look
    for the oldest version that would work.
  - *Why the engine really had to move*: `supabase==2.0.2` validates the key against a JWT-shaped
    regular expression and raises `Invalid API key` for `sb_secret_…` (reproduced locally).
    2.34.1 has no such check and accepts both formats. It needs `httpx >= 0.26`; 0.27.2 is the
    newest that FastAPI 0.104's test client still works with. `websockets` is pinned because
    the realtime client imports `websockets.asyncio` (≥ 13) without requiring it: an upgrade in
    place kept 12.0 and failed on import, while a fresh install passed. All 191 engine tests
    pass on a fresh install and on an upgraded one.
- **What I could not verify.** No real `sb_publishable_…` / `sb_secret_…` key was available, so
  nothing here has talked to Supabase with one. What is verified is the plumbing (which variable
  wins, that the clients are constructed with it, that the Python client accepts the format, and
  that the secret stays out of the bundle).
- **Known follow-ups.**
  - Node: when the runtimes move to Node 22+, lift the `~2.109.0` pin (and `@supabase/ssr`).
  - `auth.getUser(token)` on the game server and `getUser()` in the route handlers work the same
    with either key type. Moving to `getClaims()` after enabling asymmetric JWT signing keys
    would remove an Auth round trip per request (SEC-05); not done here.
  - The Supabase *Realtime* presence channel in the browser uses the public key; with a
    publishable key, unauthenticated connections are limited to 24 hours by Supabase.

---

# Medium-risk phase

## F-022

**The medium phase is based on local `fix/high-3-supabase-lockdown` at `70a94f9`, and stays local.**

- **Context.** The brief for this phase forbids every network git operation (`fetch`, `pull`,
  `push`, `gh`): the owner is signed in to another GitHub account. So whether PR #22 has been
  merged into `preprod` cannot be checked.
- **Decision.** Base = the local branch `fix/high-3-supabase-lockdown`, SHA
  `70a94f97232db7a712e223ab9ef091675d81647b`. The local ref
  `origin/fix/high-3-supabase-lockdown` points at the same commit; there is no local `preprod`
  branch, and the local `origin/preprod` is older (it does not contain the high-risk work).
  The base contains `docs/fixes/HIGH_RISK_REPORT.md`, so it is not stale relative to the
  high-risk phase. Whether it is stale relative to the remote is unknown.
- **How the work is laid out.** One git worktree per branch under `../GAMBIT-wt/medium-<n>`,
  each branch created from the previous one. Nothing is pushed; no PR is opened. The PR title
  and description for each branch are in `docs/fixes/pr/M<n>.md`.
- **Consequence for the owner.** If `preprod` moved on the remote in the meantime, rebase
  `fix/medium-1-platform-upgrade` (and then the three branches above it) before opening PRs.
- **"CI" in this phase** means the gates run locally in the worktree. Docker and the Supabase
  CLI are not installed on this machine, so `supabase start` / `supabase test db` and
  `docker build` were **not** run; each PR description says so where it matters.

## F-023

**Node 26 for the frontend and the game server; Railway builds `server/Dockerfile`; the Supabase client pins are lifted (NODE-RUNTIME).**

- **Context.** NODE-01 asks for an Active or Maintenance LTS line, pinned identically for the
  frontend and the game server. The repo had no `engines`, no `.nvmrc`, CI on Node 20, a
  `server/Dockerfile` on Node 18 that Railway did not even use (`railway.toml` selected
  Nixpacks, which picks its own Node), and `@supabase/supabase-js` held at `~2.109.0` because
  later releases need Node 22 (F-021).
- **Which version.** Node 26 ("Lithium") is the newest LTS line (26.13.1 on the day of this
  change). Vercel's documentation lists 26.x as available and as the default for new projects,
  and reads the major from `engines.node`. Railway runs whatever image it is given.
- **Decision.**
  - `engines.node = "26.x"` in `frontend/package.json` and `server/package.json`; a root
    `.nvmrc` containing `26`; every CI `setup-node` step uses `node-version-file: .nvmrc`, so
    there is one place to change next time.
  - `server/Dockerfile`: `node:26-alpine`, `npm ci --omit=dev` (was `npm install --production`,
    which ignores the lockfile), runs as the unprivileged `node` user, and starts `node
    server.js` directly so SIGTERM reaches the process. `server/railway.toml` switches the
    builder from Nixpacks to this Dockerfile.
  - `@supabase/supabase-js` `^2.119.0` (server and frontend) and `@supabase/ssr` `^0.12.7`.
  - The engine stays on Python 3.11.
- **Why the Dockerfile and not a Nixpacks/Railpack setting.** A buildpack maps a version
  request to whatever it currently ships; whether Railway's builder has Node 26 today could not
  be confirmed from here. The official `node:26-alpine` image exists and is exactly what the
  tests ran on. It also makes the image reproducible and removes the duplicated, contradictory
  runtime definition.
- **Why a test for configuration.** `server/__tests__/config/nodeRuntime.test.js` reads the
  five places and fails when they disagree; it failed on all seven assertions before this
  change. Drift between them is the bug being fixed.
- **Not verified.** There is no Docker on this machine, so the image was **not built**. Both
  test suites, lint and `next build` were run on Node 26.13.1 with nvm. Railway's behaviour
  with the new builder setting is untested: the first deploy of this branch should be watched,
  and if the service was configured in the Railway dashboard to use Nixpacks, the dashboard
  setting may need to be changed to "Dockerfile" by hand.
- **Rollback.** Revert the commit; nothing persistent changes.

## F-024

**Next.js 16.4.6 and React 19; `middleware.ts` becomes `proxy.ts`, which refreshes the session and redirects only on verified identity (NEXT-16).**

- **Context.** NX-01: 14.x must not ship after the stopgap (F-011). `npm audit` listed
  advisories for the 14.x line that are fixed only in 15/16.
- **What was done.**
  - `next` pinned to exactly `16.4.6` (the brief asks for ≥ 16.4.5), `react` / `react-dom`
    `^19`, `@types/react*` `^19`, `@next/eslint-plugin-next` `^16.4.6`, `@types/node` `^26`.
  - Official codemods: `next-async-request-api` (14 files: `await cookies()`, `params` as a
    Promise in route handlers, `use(props.params)` in client pages) and `middleware-to-proxy`.
    Their output was reviewed and tidied by hand (a stray `;;`, import formatting).
  - `next.config.js`: the `eslint` key is gone (Next 16 rejects it; ESLint is a separate CI
    step), and `turbopack.root` / `outputFileTracingRoot` are set to `frontend/`, because the
    monorepo has a second lockfile at the repository root and Next otherwise guesses the root.
  - `tsconfig.json`: `jsx: react-jsx` and the `.next/dev/types` include, both written by Next.
- **Libraries that had to move for React 19** (their peer ranges excluded it): `framer-motion`
  10 → `^11.18.2`, `lucide-react` 0.292 → `^0.469.0`, `qrcode.react` 3 → `^4.2.0`. Each is the
  *smallest* step that accepts React 19, not the newest release (`framer-motion` is at 14,
  `lucide-react` at 1.x), to keep icon names and animation APIs unchanged. `recharts` and
  `@testing-library/react` already accepted React 19.
- **The proxy: options.**
  1. Keep the old logic (decode the cookie's JWT without verifying it, accept if not expired).
  2. Follow the current `@supabase/ssr` guidance: a server client on the request cookies with
     `getAll` / `setAll`, call `auth.getClaims()`, return the response the client built.
  3. Matcher: (a) everything except static files (the old matcher, and Supabase's example);
     (b) an allow-list of the protected page prefixes.
- **Decision.** 2 and 3b.
  - `lib/server/sessionRefresh.ts` (`server-only`) builds the client, lets it refresh an
    expired access token, copies refreshed cookies onto both the forwarded request and the
    response, applies the `Cache-Control: no-store` headers Supabase passes to `setAll`, and
    reports the verified user id. `proxy.ts` redirects to `/login?redirect=…` when there is
    none, carrying over any cookies Supabase set or cleared.
  - The matcher lists `/lobby`, `/game`, `/profile`, `/leaderboard`, `/settings`,
    `/challenge` (each with `/:path*`). API routes, public pages and static files never run
    the proxy.
- **Why.**
  - *Verified claims*: the old check accepted any well-formed cookie, so it was decoration.
    `getClaims()` verifies the signature (locally with asymmetric signing keys; through
    Supabase Auth otherwise). The proxy is still only an optimistic redirect: every route
    handler keeps its own `requireUser()`, which is where data is protected (NX-07, NX-09).
  - *Allow-list matcher*: NX-09 asks for one. It also bounds the cost: on a project that still
    uses the legacy symmetric JWT secret, `getClaims()` is a network call to Supabase Auth, and
    running it for every API request would double the calls `requireUser()` already makes.
    Route handlers refresh cookies themselves through their own `setAll`.
  - *Fail closed*: if verification errors or throws, protected pages redirect to `/login`
    (SEC-09). During a Supabase Auth outage signed-in users therefore land on the login page;
    the alternative is to show protected page shells to anyone, and the data routes would
    refuse them anyway.
- **Behaviour changes.**
  - A cookie that is well-formed but not verifiable no longer opens protected pages.
  - "A token that expired under a minute ago is still accepted" is gone; an expired token is
    refreshed with the refresh token, or the visitor is sent to `/login`.
  - `/login` and other public pages are not touched by the proxy at all.
- **Caching (NX-11).** Nothing in the app uses `"use cache"`, `unstable_cache`, `force-static`
  or `revalidate`; a source-scan test keeps it that way. Route handlers stay `force-dynamic`.
  `cacheComponents` is not enabled. The login and OAuth-callback responses now also carry the
  no-store headers Supabase supplies when it sets cookies.
- **Tests.** `__tests__/proxy.test.ts` (41 cases) replaces `middleware.test.ts`;
  `__tests__/security/nextVersion.test.ts` pins the line, React 19, the file rename and the
  no-caching scan. Page tests pass `params` as an already-settled promise
  (`__tests__/helpers/params.ts`); route tests pass `Promise.resolve(params)`.
- **Verified / not verified.** `next build` (Turbopack) passes on Node 26.13.1. The built app
  was started and probed with curl: protected pages redirect with the return path, a forged
  cookie redirects, `/api/profile/me` answers 401, public pages answer 200. **Not verified:**
  a real sign-in, a real token refresh through the proxy, the Vercel build, and how the pages
  look and animate under React 19 with the three bumped UI libraries (no browser was used).
- **Lint.** `@next/eslint-plugin-next` 16 adds a warning for `window.location.assign('/lobby')`
  in `features/auth/signup.ts`. It is intentional there (a full reload so the new session
  cookie is sent; documented in `readme_first.md`), so it stays a warning and is not changed.

## F-025

**`requireUser()` verifies the token's claims with `getClaims()`; `requireFreshUser()` adds `getUser()` for routes that change the account (IDENTITY-PERF).**

- **Context.** Since S5 (F-012) every route handler called `auth.getUser()`: one HTTPS round
  trip to Supabase Auth per API request. `getClaims()` verifies the same token locally when
  the project signs JWTs with an asymmetric key: the client fetches the project's JWKS once,
  caches it for 10 minutes at module level (so it survives across requests in a warm function),
  and checks the signature with WebCrypto. For a token signed with the legacy shared secret
  (`HS256`) the library itself falls back to `getUser()`. So one call gives local verification
  "where the project's keys allow it" and the old behaviour everywhere else, with no
  configuration switch to get wrong.
- **What verified claims do not tell you.** A token that verifies was issued by Supabase and
  has not expired. It does not prove the session still exists: after a sign-out, a ban or a
  deleted account, an already issued access token keeps verifying until it expires (one hour
  by default). `getUser()` does notice.
- **Options.** (a) `getClaims()` everywhere; (b) `getClaims()` for reads, `getUser()` for every
  mutation; (c) `getClaims()` by default and `getUser()` only where the account itself changes.
- **Decision.** (c).
  - `getVerifiedUserId()` / `requireUser()`: `getClaims()`; the subject must be a non-empty
    string and there must be no error. `getSession()` is still never used.
  - `getVerifiedUserId({ fresh: true })` / `requireFreshUser()`: the same, and then
    `getUser()` must return the same user id. Used by `PATCH /api/profile/me`, the only route
    that edits the account.
  - Any error or exception → 401 (SEC-09). The 401 body and status are unchanged.
- **Why not (b).** The other mutations (friend requests, notifications read, private game
  creation, draw offer) are bounded by RLS-independent ownership checks on the caller's own
  id and are low-value for a token that is at most an hour old; making them all pay the round
  trip gives back most of what this item removes. The stale-token window is the same one every
  JWT-verifying service has, and the game server has it too (F-004, addressed by
  TOKEN-LIFETIME in M2).
- **What the owner must do to get the benefit.** Enable asymmetric JWT signing keys in the
  Supabase dashboard (Authentication → Signing keys) and rotate to them. Until then
  `getClaims()` behaves exactly like `getUser()` did: correct, just not faster.
- **Tests.** `__tests__/api/cookieAuth.test.ts`: the forged-cookie matrix now has 14 kinds of
  unverified caller × 18 handlers (was 9 × 18), including claims without a subject, a
  non-string subject, a cookie that `getSession()` would accept, and "claims fail although
  `getUser()` would name a user". New `requireFreshUser` cases. `identity.test.ts`: the default
  path never calls `getUser()`.
- **Not verified.** No real token was verified: the tests mock `@supabase/ssr`. The local
  verification path was read in the installed `@supabase/auth-js` source (JWKS cache, HS256
  fallback) but not exercised against a project with asymmetric keys.

## F-026

**The debug route is deleted, production builds type-check, and CI runs `next build` (S12, NX-14).**

- **S12.** `app/api/debug/session` is deleted, not protected: since S5 it answered only the
  signed-in caller, but it still returned cookie names and session details that no feature
  uses. No other debug-only route exists in the three services (checked by search: the game
  server exposes health, matchmaking status, username check, analysis and invite routes; the
  engine exposes its documented endpoints). `security/noDebugRoutes.test.ts` fails if a route
  or page appears under a `debug`, `diagnostics`, `internal`, `dev` or `test` segment.
- **NX-14.** `typescript.ignoreBuildErrors` is removed (the `eslint` key went with NEXT-16
  because Next 16 rejects it). `next build` now runs TypeScript and fails on errors; it passed
  on the first run because `tsc --noEmit` was already a CI gate. ESLint stays a separate CI
  step (`npm run lint`), as the brief asks.
- **A build step in CI.** The frontend job now ends with `npm run build`, using placeholder
  public values (`https://placeholder.supabase.co`, `sb_publishable_placeholder`). No secret is
  needed: server secrets are read at call time, not at build time. Without this step nothing
  in CI would notice a change that breaks the production build, which is the point of NX-14.
- **Cost.** About half a minute of CI time (the build takes ~10 s locally with Turbopack).

## F-027

**One time-control model for the game server and the web app: `shared/time-control.json`, canonical `"M+S"`, one set of category thresholds (TIME-CONTROL: G4, F7, F9).**

- **Context.** A time control was a free string parsed with `parseInt` in five places.
  - *G4*: `join_queue` carries `time_control: "10"` plus a separate `increment`; the clock only
    read an increment written inside the string, so the increment was silently dropped, and
    the queue paired players on the string alone ("10" with any increment).
  - *F7*: three different minute → category tables: game page `<3 / <10 / ≥30`, profile and
    stats `≤2 / ≤5 / ≤15`, server rating pools `≤2 / ≤5 / ≤60`. The lobby's "Classical 30 min"
    card started games the server rated as *rapid*.
  - *F9*: the private-game dialog sent the option id (`"rapid"`, `"daily"`) as the time
    control; `parseInt("rapid")` is `NaN`, so every such game was played as 10 minutes.
  - `"-5"` produced a negative clock, `"0"` meant 10 minutes in some helpers and 0 in others.
- **Decision: the model.** A time control is `{ minutes, incrementSeconds }`, written
  `"M+S"` (always with the increment: `"10+0"`). Limits: 1–1440 minutes, 0–180 seconds.
  Categories by base minutes: **bullet ≤ 2, blitz ≤ 5, rapid ≤ 29, classical ≥ 30.**
  - Two entry points on each side. `parseTimeControl` is strict and is used for anything a
    client sends: an invalid value is refused (`invalid_payload` / 400), never defaulted.
    `timeControlOf` is for values the server stored itself: an old or unreadable row still
    gets a playable clock (the default, 10+0).
  - New games store the canonical text. Old rows (`"10"`) keep working: both forms parse.
- **Why these thresholds.** They are the smallest change that makes every surface agree with
  the lobby's own cards (1 → bullet, 3 → blitz, 10 → rapid, 30 → classical). Bullet and blitz
  are exactly what the server already used for ratings, so those pools are untouched. What
  changes: on the server, 30–60 minute games now count for the *classical* rating instead of
  rapid (which is what the lobby has always called them); on the profile, 16–29 minutes is
  rapid instead of classical; on the game page, 6–9 minutes shows the rapid rating instead of
  blitz. Past games are not re-rated; only which column the next game updates changes.
  Categories ignore the increment on purpose: weighting it (as Lichess does) would move
  existing presets between pools, which is a product decision, not a bug fix.
- **Decision: "defined once" across two deploy roots.** The game server is built from
  `server/` (Railway) and the web app from `frontend/` (Vercel); neither can import a file
  above its own directory, and there is no workspace package. So:
  - `shared/time-control.json` is the only file to edit: limits, default, thresholds, lobby
    presets, and a list of contract `cases` (valid and invalid inputs with expected results);
  - `node scripts/sync-shared.js` copies it to `server/src/domain/timeControl.data.json` and
    `frontend/lib/chess/timeControl.data.json` (`--check` fails when a copy is stale);
  - each side has a small module that implements the rules over that data, and each side's
    test suite (a) asserts its copy is byte-identical to the shared file and (b) runs the same
    contract cases (TEST-08). A change on one side that the other does not follow fails CI.
  - Options not taken: a workspace package (changes both hosts' build roots and install
    steps); importing across directories (breaks the Docker build context and the Turbopack
    root set in F-024).
- **Where the canonical form is produced.**
  - Server: `matchmakingService` (queue entries carry `"M+S"` and the increment; pairing
    compares both), `privateGameService` (rematch, challenge and invite games), and the socket
    schemas, which range-check `time_control` (and `join_queue`'s separate increment) through
    `services/timeControlRules.js`. That file exists because entry adapters may not import
    `domain/` directly (dependency-cruiser rule `entry-adapters-call-services-only`).
  - Web: the lobby sends `"M+S"` for presets and custom; the private-game dialog sends the
    option's real time control; `POST /api/games/private/create` canonicalises and
    range-checks. It still accepts a preset *name* and maps it to the preset's time control,
    so a tab opened before the deploy keeps working (backwards-compatible rollout).
- **Display.** The UI printed the stored string followed by " min". `displayTimeControl`
  prints `"10 min"` or `"5+3"` for both old and canonical values.
- **F8, touched only where required (brief rule 6).** The lobby's reconnect re-queue sent only
  the minutes (`"12"` for a custom 12+5), which now would pair the player in a different pool
  than the one they asked for. It sends the canonical value. The other F8 quirks (`{ id }`-only
  user, forced `is_rated: true`, no `leave_queue` on unmount) are left for the last phase.
- **Behaviour changes users can see.** Increments chosen in the lobby actually apply. Players
  are only paired with someone who chose the same increment. A "Classical" (30 min) game
  updates the classical rating. Private "Rapid" / "Classical" / "Bullet" / "Daily" games are
  played at that speed, not at 10 minutes. "Daily" is a 1440-minute clock, as its card always
  implied; there is still no per-move correspondence mode.
- **Not verified.** No browser run; the queue was exercised through the socket tests only.

## F-028

**Clocks are stored in one column pair, `white_clock_ms` / `black_clock_ms`, written with every move; the legacy pair is left in place, unused (G2).**

- **Context.** `games` has two pairs of clock columns. The disconnect snapshot wrote
  `white_time_ms` / `black_time_ms`; the restore after a server restart read
  `white_clock_ms` / `black_clock_ms`, which were written only when a game ended. So a game
  restored mid-play always came back with full starting clocks.
- **Decision.**
  - Canonical pair: `white_clock_ms` / `black_clock_ms` (the pair in the initial schema, and
    the one the finalizer and the restore already used).
  - The server writes that pair in three places: with every move (together with the FEN),
    at a disconnect, and when the game ends. It never reads or writes `*_time_ms`.
  - The web DTO no longer exposes `*_time_ms`.
- **Why write the clocks with every move.** "Read and written consistently" is only useful if
  the row is current. The move already updates the `games` row (the FEN), so this adds two
  integers to an existing statement, not a new query.
- **Why the legacy columns are not dropped here.** No migration is needed to *fix* G2, and
  dropping columns the previous release still writes would turn its (fire-and-forget)
  disconnect snapshot into a logged error during a rollback. They are dead weight, not a
  hazard. Dropping them is a one-line migration for a later release, once this one is the
  oldest version that can run; it is listed in the report's remaining issues.
- **Behaviour change.** A game restored after a server restart resumes with the clocks of
  its last move instead of full clocks.
- **Tests.** The characterization case "writes white_time_ms/black_time_ms (BUG pinned)" now
  asserts the canonical pair; a move's row update includes both clocks; a round-trip test on
  `gameStateFromRow`; the DTO test asserts the legacy pair is not exposed.

## F-029

**Timeouts and abandonment end games through the single finalizer (G3).**

- **Context.** After S3 there were still two ways to finish a game. Moves and resignations
  went through `gameFinalizer`. The clock had its own `finalizeExpiredGame`, which wrote only
  `status`, `winner_id`, `ended_at` and `final_fen` (no `result`, no clocks), never triggered
  the game review, did not store the reason in Redis, did not clear the session links, and
  sent a `game_end` payload with two extra fields on flag fall and none on abandonment.
- **Decision.**
  - `gameFinalizer.endGameIf(gameId, decide)`: `decide(game)` runs on the state read inside the
    per-game lock, in the same atomic active → completed transition, and returns a verdict or
    null. `endGame(gameId, verdict)` is `endGameIf(gameId, () => verdict)`.
  - `clockService` no longer finalizes anything. A tick broadcasts the clock and, when its
    pure `clockVerdict` says the game is over, calls `finalizer.endGameIf` with that same
    function, so the verdict is re-taken on fresh state (the guarantee F-010 added: a move or
    a reconnect that lands first wins).
  - `REASON.TIME` and `REASON.ABANDONMENT` join the other reasons in `domain/adjudication`.
  - The composition root builds one finalizer and gives it to both the game service and the
    clock. The legacy facade `services/clock.js` only owns the interval now;
    `finalizeExpiredGame` is deleted.
- **Why a function and not a verdict.** The clock's verdict depends on the time and on state
  that changes every move. Passing the verdict would reintroduce the stale-read race; passing
  the decision keeps one transition and one place that knows how a game ends (SOLID-01).
- **Behaviour changes.**
  - Games that end on time or by abandonment now have `result` and both clock columns in the
    database, get a game review, and show their real reason ("Time", "Abandonment") when a
    player re-joins later (it was "Game over").
  - The `game_end` payload is the same five fields for every ending. The `is_rated` and
    `time_control` extras on flag fall are gone; nothing in the web app read them.
  - A rating failure after a clock ending is logged as `[clock] game <id> error: …`.

## F-030

**One view of the clocks; a disconnect charges elapsed time once, and a reconnect never starts a clock that was not running (G8, G9).**

- **Context.** Clock state is `whiteClockMs` / `blackClockMs` (time left as of `lastMoveAt`)
  plus `lastMoveAt` (null before the first move). Three functions read it differently:
  `clocksAt`, the ticker's `tickerSnapshot`, and an inline special case in the state sync.
  - *G9*: on disconnect the service stored the already charged clocks but kept `lastMoveAt`;
    the ticker then subtracted `now - lastMoveAt` again in every `clock_sync`, so the
    disconnected side's clock visibly kept falling, twice as fast as it had run.
  - *G8*: on reconnect the service set `lastMoveAt = now` unconditionally. For a game with no
    move yet that *started* White's clock.
- **Options for G9** (the brief names both): (a) store the charged time and reset
  `lastMoveAt`; (b) store the raw time and keep `lastMoveAt`, subtracting the absence later.
- **Decision.** (a), with the rule in one place, `domain/clock.js`:
  - `isClockRunning(state)`: a move has been made **and** nobody is disconnected.
  - `clocksAt(state, now)`: the only view of the clocks. It charges the side to move only
    while the clock is running; otherwise the stored values are the answer. The ticker, the
    state sync and the snapshot all call it. `tickerSnapshot` is deleted.
  - `freezeClocks(state, now)` (disconnect): charged clocks, `lastMoveAt = now` if the clock
    had started, else null.
  - `resumeClocks(state, now)` (reconnect): `lastMoveAt = now` if the clock had started, else
    null.
- **Why (a).** With (b) every reader has to know about the absence, and the value in the
  database (written at disconnect, F-028) would not be the real remaining time. With (a) the
  stored clocks are always true as of `lastMoveAt`, and "frozen" is a single predicate.
- **Behaviour changes.**
  - While a player is disconnected both clocks stand still for everyone; the time away is not
    charged to either side (that part is unchanged, it is the 20 s grace period).
  - `game_state_sync.clockActive` is false while a player is disconnected (it was true). The
    web client uses it to decide whether to count down locally.
  - Reconnecting before the first move leaves both clocks full and stopped.
- **Tests.** Pure tests for the four functions, including the 3 s + 10 s away + 2 s case; the
  characterization cases "clock_sync subtracts the elapsed time AGAIN (pinned)" and
  "lastMoveAt is reset to now … starts white's clock before the first move (pinned)" now
  assert the correct behaviour.

## F-031

**A side that never makes its first move gets the game aborted, unrated, after 30 seconds (FIRST-MOVE).**

- **Context.** A game with no move had no running clock, and the ticker skipped it, so a
  player who was paired and walked away left the opponent in a game that never ended.
- **Decision.**
  - `FIRST_MOVE_TIMEOUT_MS = 30000` in `domain/clockVerdict.js`. White has 30 s from the moment
    the game becomes active; once White has moved, Black has 30 s from that move. After both
    sides have moved the rule no longer applies.
  - The game state gains `startedAt` (set when the game is created, or when it is restored
    from the database after a restart, which gives a fresh 30 s).
  - The verdict is `{ winner: null, reason: 'Aborted', aborted: true }`. The finalizer stores
    Redis `status: 'completed', result: 'aborted'`, writes the row with `status = 'aborted'`
    (a status the schema has always listed) and no result or winner, and does **not** rate or
    review the game. `game_end` carries `result: 'Aborted'`.
  - Time-based endings are now one pure, ordered table in the domain (`clockVerdict`):
    abandonment → first-move timeout → flag fall. The clock service only ticks; it walks every
    active game, started or not, and broadcasts `clock_sync` only once a clock has started.
- **Why abort instead of a win for the waiting player.** No chess was played. Awarding rating
  points for it would make "pair and wait" a way to farm rating against people with a bad
  connection, and "pair and leave" a way to give points away. An abort costs nobody anything.
- **Why Black's window is 30 s although Black's clock is already running.** After White's
  first move Black's clock counts down normally. In a 10-minute game a Black player who never
  shows up would otherwise make White wait 10 minutes for a flag fall. If Black's clock is
  shorter than 30 s the first-move rule still decides (abort), because it comes first in the
  table: a game with one move is not a game.
- **Disconnects.** While a player is disconnected the abandonment rule decides (20 s grace);
  what happens when that grace expires before both sides have moved is G10.
- **States created before this release** have no `startedAt` and are simply not subject to the
  rule; nothing is aborted retroactively at deploy time.
- **Web client.** `GameOverModal` treats `Aborted` as its own outcome: title "Game aborted",
  the line "No game was played · not rated", neutral icon. Before, any result that was not a
  win or a draw rendered as "You Lost". There is no on-board countdown for the 30 s; that is a
  UI addition for a later phase.
- **Not verified.** No browser run of the modal.

## F-032

**A disconnect before both sides have moved is adjudicated when the grace period ends, as an abort (G10).**

- **Context.** The ticker only looked at games whose clock had started (`lastMoveAt` set). A
  player who disconnected before the first move was therefore never adjudicated: the opponent
  saw "disconnected, 20 s" and then nothing, forever.
- **What FIRST-MOVE already changed.** The ticker now walks every active game, so the
  abandonment rule was reached for these games too, and it awarded the opponent a (possibly
  rated) win for a game in which no move, or one move, had been played.
- **Decision.** In `domain/clockVerdict`, when the 20 s grace period of a disconnected player
  runs out: if each side has made at least one move, the opponent wins by Abandonment (as
  before); otherwise the game is **aborted**: no winner, not rated, not reviewed. The
  threshold ("one move each") is the same one that ends the first-move rule (F-031).
- **Why not a win.** For the same reason as F-031: nothing was played, and a rated result for
  an unplayed game is exploitable in both directions. It also makes the two rules agree: it
  does not matter whether the absent player's tab was closed (disconnect, 20 s) or merely idle
  (first-move timeout, 30 s); the game is aborted either way.
- **Tests.** Pure cases in `domain/clockVerdict.test.js`; a ticker case; the characterization
  case that pinned "never adjudicated (BUG pinned)" asserts the abort. The existing
  abandonment tests now use a position with one move each, because that is when the rule
  awards a win.

## F-033

**A move that arrives after the mover's flag has fallen is refused, and the game ends on time immediately (G7).**

- **Context.** The ticker looks at each game once a second. A move sent after the mover's
  clock reached zero but before the next tick was accepted: the clock was clamped to 0, the
  increment was added, and the player went on with fresh time.
- **Decision.** Inside the per-game lock, after the authorization checks and before the
  legality check, `moveRecorder` asks whether the mover's remaining time at that instant is
  ≤ 0 (only for a clock that is running; a game before its first move, or frozen for a
  disconnect, cannot time out). If so the move is rejected with `time_expired`; the game
  service then calls `finalizer.endGameIf` with the same `clockVerdict` the ticker uses, so
  the game ends as "Time" for the opponent right away, through the one finalizer.
- **Why reject and finalize, not just reject.** Otherwise the outcome would depend on which
  comes first, the player's next attempt or the tick, and the opponent would wait up to a
  second for a result that is already decided.
- **Boundary.** Exactly 0 ms left is too late; 1 ms is in time. The increment is added only
  after a move is accepted, so it cannot rescue a move that was not.
- **Client.** The sender gets `move_rejected { reason: 'time_expired' }` and the `game_end`
  broadcast; no extra state sync is sent because the game is over.

## F-034

**Final clocks are the clocks at the moment the game ended; the other two parts of G11 were already fixed by S3 (G11).**

- **G11 has three parts** (docs/refactor/REPORT.md): (1) the reason was not stored in Redis;
  (2) the persisted clocks lacked the elapsed deduction; (3) the client's `time_control` /
  `is_rated` were used when Redis lacked them.
- **(1) and (3): already fixed** by the high-risk phase (S3, F-008): the finalizer stores
  `reason` with the finished state, and it takes the time control and the rated flag only
  from the stored game; no payload reaches it. New tests state both explicitly, and they
  passed before any change in this commit, which is the evidence.
- **(2): fixed here.** The stored clocks are "time left as of the last move". When a game
  ended by resignation, flag fall or abandonment, those values were written to the database
  as the final clocks, so a player who resigned seven seconds into a move kept those seven
  seconds, and a player who lost on time was recorded with time left. The finalizer now takes
  `clocksAt(game, now)` inside the transition and stores that, both in Redis and in the row:
  the loser of a flag fall has 0.
- **Frozen and unstarted clocks** are stored as they are (`clocksAt` does not charge them).
- **`now` is injected** into the finalizer (default `Date.now`), like in the other services.

## F-035

**Chat reads the field the web client sends, bounds it, and is closed once the game is over (G6).**

- **Context.** The client sends `{ game_id, from, text }`. The server persisted
  `data.message`, so every chat line was stored with a NULL content, and it relayed the whole
  payload as received. Chat kept working after the game had ended.
- **Decision.**
  - Schema: `text` (or an older `message`, read as the text) is trimmed and must be 1–500
    characters; otherwise `invalid_payload`.
  - Service: the same `playerRejection` rule moves and resignations use: the caller must be
    one of the two players of an **active** game. A refusal is an ack with the reason
    (`not_a_player`, `game_not_active`, `game_not_found`); it used to be silence.
  - The relayed `chat_message` is a fixed shape: `{ game_id, from?, text, from_user_id }`.
    `from_user_id` is the verified user. Nothing else a client adds is relayed.
  - The service takes the verified user id as an argument (the handler has it), so it no
    longer needs the session registry.
- **Closed after the game.** The brief asks for it. A finished or aborted game's room is a
  result screen; a channel that stays open there has no moderation and no end.
- **Left as is: `from`.** The display name next to a message is still the one the client
  sends (bounded to 64 characters). Identity is `from_user_id`; deriving the shown name from
  it is a web-client change (the game page would map the id to the player's username) and is
  listed for the last phase.

## F-036

**`match_found` is a minimal DTO, a failed game insert is reported with `match_failed`, and a rating of 0 is a rating (G12).**

- **Context.** Three small defects in `matchmakingService.createGame`:
  1. `match_found.opponent` was the raw queue entry: the opponent's socket id, queue timing,
     time control and rated flag. The game part was the raw inserted row.
  2. If the `games` insert failed, both players had already been removed from the queue, got
     no event, and kept showing "searching" forever.
  3. `rating: user.rating || 1200` turned a rating of 0 into 1200.
- **Decision.**
  1. `opponent` is `pairing.opponentView(entry)`: `{ user_id, username, rating,
     isProvisional }`. The game part is `toPublicGame(row)`, the allow-list the join endpoints
     already use (S8).
  2. On failure (an error result *or* a throw, which is also caught now so one failed pair
     cannot abort the whole pairing pass) both players receive
     `match_failed { reason: 'game_creation_failed' }`. They stay out of the queue.
  3. `??`.
- **Notify, not re-queue** (the brief allows either). If the database is failing, re-queued
  pairs would be paired and re-inserted every second, each attempt logging an error and adding
  load to the thing that is failing. Telling the players is honest and lets each decide; the
  lobby stops the search and shows a toast ("could not start the game, please search again").
- **Web client.** `useMatchmaking` listens for `match_failed`; `MatchFoundPayload.opponent` is
  typed as the four public fields. Nothing in the client read the removed fields.

## F-037

**Upstream failures are reported as errors with a status and a code; the username check fails closed (G14).**

- **Context.**
  - `POST /api/analysis/engine` returned whatever JSON the engine sent with status 200, also
    when the engine answered 4xx/5xx. Unreachable engine → 500 with the raw socket error text.
  - `GET /api/users/check-username` used `.single()`, for which "no row" is itself an error,
    and read only `data`: any database failure answered `{ available: true }`.
- **Decision.**
  - `services/errors.js`: `AppError(code, httpStatus)`, the operational error NODE-07 asks for.
    Services throw it; `http/respond.js` `sendError` answers `{ error: code }` with that
    status. Anything else that is thrown is logged and answered with a generic
    `500 { error: 'internal_error' }`: internal messages (socket errors, parser text, SQL)
    no longer reach the client.
  - Analysis: engine 400/404/422 → `400 engine_rejected`; 429/503 → `503 engine_busy`;
    anything else not OK, unreachable, or an unreadable body → `502 engine_unavailable`.
    A 401/403 from the engine means *our* shared key was refused, so it is a 502, not passed
    on as if the caller were unauthorized.
  - Username: the repository uses `.maybeSingle()`, so an `error` is always a real failure;
    the service turns an error result or a throw into `503 username_check_unavailable`.
  - Both routes validate their input with zod first (`http/schemas.js`): a FEN is a string of
    at most 100 characters, depth an integer 1–30, a username 1–64 characters. Invalid →
    `400 { error: 'invalid_request' }` before any dependency is called.
- **Why 503 and not `available: false`.** "Taken" would also be a lie, and it would tell a
  user to give up a name that may be free. The signup form already treats a non-OK answer as
  "not checked" (no tick, no cross), and signup itself enforces uniqueness in the database.
- **Compatibility.** Response *bodies* for failures changed shape (`{ error: <code> }`; they
  used to be `{ error: <message> }` or the engine's body). The analysis page does not check
  the status and renders missing fields as 0.0, exactly as it did for an error body before
  (F14, a low-risk item, untouched). A depth of 0 used to mean "default"; it is now invalid,
  and the web client always sends 18.
- **Not done here.** Routes still catch and call `sendError` themselves; a single Express
  error middleware replaces that with the Express 5 upgrade (M4, EXPRESS-5).

## F-038

**Private games: status checks around the invite link (G15).**

- **Three defects.**
  1. The creator opening their own invite link and pressing "join" got the waiting row back
     (correct) and the route then announced `game_start` to the game room (wrong): the
     creator's browser navigated into a game with no opponent.
  2. `GET /api/games/join/:token` served the invite page for a game in any status, including
     finished ones.
  3. An invite with `expires_at = null` was read as `new Date(null)`, i.e. 1970: "expired".
- **Decision.**
  1. `socialService.announceGameStart` announces only a game whose status is `active`. The
     check is in the one function that emits `game_start`, so every caller gets it.
  2. `getGameByToken` (what the GET route uses) returns the game only while it is `waiting`.
     Joining uses `findInvitedGame`, the lookup in any status, so a second player who is too
     late still gets the specific "Game already started" answer instead of "invalid token".
  3. `isExpired(null)` is false: an invite without an expiry does not expire. Every invite
     the code creates has one (48 h); null can only come from a row written by hand or by an
     older version, and "valid" is the reading that does not break a link someone was given.
- **Behaviour change.** An old invite link to a game that has started or ended now shows the
  "invite not found or expired" screen instead of an invite card whose button fails.

## F-039

**The abandonment countdown starts only when all of a player's sockets for that game are gone (MULTI-SOCKET).**

- **Context.** The registry kept one socket per user and "the user's active game". Any socket
  of a player disconnecting (a second tab closed, an old socket timing out after the new one
  had connected) froze the clocks and started the 20 s countdown, while the player was still
  sitting at the board in another tab. Listed as deferred in F-010.
- **Decision.**
  - The session registry records sockets per user and, per socket, the games that socket is
    *at the board of*. A socket is linked to a game when it joins it as a player
    (`join_game`), or when it resumes the game on connect (it cleared its own disconnect).
  - `unregister(socketId)` returns `orphanedGames`: the games that socket was linked to in
    which its user now has no linked socket left. The disconnect handler calls
    `gameService.handleDisconnect(userId, gameId)` for exactly those.
  - `handleDisconnect` takes the game id; it no longer looks up "the user's active game".
- **What counts as "a socket for that game".** A socket that joined the game, not any socket
  of the user. A lobby tab does not keep a game alive: if the only tab showing the board is
  closed, the opponent should not wait for a flag fall because another tab happens to be open.
- **Edge: paired but never arrived.** A player who is matched and closes the tab before the
  game page has joined has no linked socket, so no countdown starts. The first-move timeout
  (F-031) aborts that game after 30 s.
- **Per process.** The registry is in memory; with two server instances a player's tabs can
  be on different instances. That is addressed in the scaling phase (M4, MULTI-INSTANCE).

## F-040

**Nothing in the session registry outlives its reason (G17).**

- **Context.** `userActiveGame` (user → game) was only cleared by the move/resign finalizer.
  Games that ended on time or by abandonment, and games joined after they were over, left an
  entry per player for the life of the process.
- **What earlier items already fixed.** G3 routes every ending through the finalizer, which
  calls `sessions.clearGame`. MULTI-SOCKET removes a socket's entries when it disconnects.
- **What this commit adds.**
  - `join_game` links a socket only to a game that is `active`; joining a finished game
    (to see its result) creates no link.
  - When a player's last socket leaves a game and the game is not there or not active any
    more (it expired from Redis, or was closed by another writer such as the web app's
    stale-game cleanup), `handleDisconnect` calls `sessions.forgetGame(userId, gameId)`.
  - `sessions.stats()` reports the four map sizes; a test plays 1000 join/vanish/disconnect
    cycles and asserts all four are 0 afterwards.
- **Why keep the link across a disconnect of a live game.** It is what lets a player who
  reconnects on any page resume the game and cancel the countdown. It is removed when the
  game ends, which the countdown guarantees happens within 20 seconds.

## F-041

**A socket lives no longer than the token it was opened with; the client comes back with a fresh one (TOKEN-LIFETIME).**

- **Context.** The handshake verified the access token once (F-004). A socket then stayed
  authenticated for as long as the TCP connection lived: hours after the token had expired,
  and after a sign-out elsewhere or a ban.
- **Decision.**
  - *Deadline.* `domain/accessToken.socketDeadline(token, now)`: the token's `exp` claim, but
    never later than one default access-token lifetime (1 h) from now. The token has already
    been verified by Supabase Auth at that point; reading `exp` from it decides only how long
    the connection may live, never whether the token is genuine. A token whose `exp` cannot be
    read gets the 1 h cap, not "forever".
  - *Server.* The handshake stores the deadline in `socket.data.tokenExpiresAt`. The session
    handler starts one timer per socket; at the deadline it emits
    `token_expired { reason: 'token_expired' }` and calls `socket.disconnect(true)`.
  - *Client.* `lib/socket/connection.ts`: on a disconnect with socket.io's reason
    `io server disconnect` it calls `socket.connect()`. The handshake `auth` callback runs
    again and asks Supabase for the session, which by then holds a refreshed token.
  - *Not an abandonment.* A disconnect the server caused this way must not freeze the clocks
    and show the opponent a countdown. The session handler therefore waits
    `TOKEN_RECONNECT_GRACE_MS` (5 s) and starts the countdown only for games the player still
    has no socket in. The game page re-joins on every connect, so normally nothing is seen
    except a state re-sync.
- **Why disconnect instead of re-verifying in place.** A long-lived socket that accepts new
  tokens needs its own protocol (a refresh event, replay protection, a rule for late
  refreshes). Closing and re-opening reuses the one verified path that already exists.
- **Cost.** One reconnect per player per token lifetime (an hour by default).
- **Not verified.** The server side is tested end to end against the real server with a
  token that expires after 400 ms. The client half is tested against a fake socket; a real
  browser session crossing a real token expiry mid-game has not been observed.

## F-042

**Redis errors are errors; the database write of a finished game is retried; a game is announced as over only after Redis has committed it (ERRORS).**

- **Context.** `gameStateRepository` logged and swallowed every Redis error: `getGame` returned
  null ("no such game") when Redis was down, `setGame` resolved as if it had written, the
  active-set calls returned `[]` or nothing. A move could be broadcast without being stored.
  The finalizer treated a database error exactly like "already finalized": no log, no rating,
  the row stayed `active` (deferred in F-010).
- **Decision.**
  - *Store.* Every call rejects when Redis fails (and `getGame` when the stored value is not
    JSON). Callers already handle a rejection: socket handlers go through `wrap()`, which acks
    `{ ok: false, error: 'internal_error' }` and logs; the ticker logs per game and tries again
    next second; HTTP routes answer 500 through `sendError`. A move whose write fails is
    therefore *not* broadcast: `mutateGame` rejects before `moveRecorder` emits `move_made`.
  - *Finalizer, order of effects.* 1) the atomic active → completed transition in Redis (if it
    fails, the call rejects and nobody is told anything), 2) `game_end` to the room, 3) session
    cleanup, 4) leaving the active set (a failure there is logged; the ticker ignores finished
    games anyway), 5) the database row, rating and review.
  - *Database row.* `finishIfActive` is tried up to 3 times with pauses of 200 ms and 800 ms; an
    error result and a thrown call are both retried; "no row" (already finalized) is not an
    error and is not retried. If all attempts fail, the error is logged with the game id
    (`[finalizer] game <id>: result not persisted after 3 attempts: …`) and the game is **not
    rated**, because the rating is only idempotent together with that row (RATING-ATOMIC, M3).
- **Why announce before the database.** Redis is the authority for live games (NODE-17). Once
  it says "completed", no move can be applied any more; holding the players' result screen
  until Postgres answers would make an outage of the database look like a frozen game.
- **What is still missing.** A finished game whose row could not be written stays `active` in
  the database until the web app's stale-game cleanup or a manual fix; an outbox/retry queue
  is the full answer and is listed for the last phase. The log line names the game id so it
  can be found.

## F-043

**Client emits that the server can refuse wait for its ack, and a refusal is shown to the player (ACKS).**

- **Context.** Since S15 every game-server handler acks `{ ok: true }` or `{ ok: false, error }`,
  but the web client never passed an ack callback: a refused resign, a chat message in a
  finished game, or a queue join with an invalid time control did nothing visible.
- **Decision.**
  - `lib/socket/ack.ts`: `onRejected(handler)` builds the ack callback (it fires only on
    `ok: false`; a missing reason is `internal_error`), and `rejectionMessage(code)` turns a
    reason into one sentence. Unknown codes get a generic sentence; codes are never shown raw.
  - Game page: `make_move`, `resign`, `send_message`, `rematch_request`, `rematch_accept` and
    `rematch_decline` pass the callback; the page shows the message with the existing toast
    (`notify` is injected into the commands and the board hook). A refused rematch request
    also resets the button from "sent" to idle. For a refused move the board is already
    restored by the server's `move_rejected` + state resync (S1); the toast says why.
  - Lobby: a refused `join_queue` stops the "searching" state and reports the reason through
    the same callback as `match_failed` (F-036).
- **Not covered (logged for the last phase).** There are no draw offers (F-009). The
  challenge page and the challenge banner (`challenge_request` / `_accept` / `_decline`) and the
  lobby's automatic re-queue after a reconnect still emit without an ack. No timeout is set on
  acks: if the server never answers, nothing is shown (as before).

## F-044

**Stale-game detection uses the time of the last move, read from `moves` only when needed; a failed read keeps the game (G22).**

- **Context.** `GET /api/games/active` closes an "active" game that is evidently dead. "Has
  moves" was read from `white_time_ms` / `black_time_ms`, which were only written at a
  disconnect and are not written at all since F-028, so every active game older than two hours
  was auto-abandoned, mid-play included.
- **Options.** (a) infer "has moves" from `white_clock_ms` / `black_clock_ms` being non-null:
  says a move happened, not when; (b) the newest `moves.created_at`, queried always; (c) the
  same, queried only when the game started more than 2 h ago.
- **Decision.** (c). `lib/server/games.ts` `findLastMove(admin, gameId)`; `isStaleActiveGame`
  is async. Last activity = the newest move, else `started_at`; stale when that is older than
  the existing 2 h threshold. The `clock_deadline` branch is unchanged. A failed moves read
  keeps the game (abandonment is irreversible, SEC-09). No migration.
- **Why.** A game younger than the threshold cannot be stale, so the common path costs no
  extra query and the worst case one.
- **Consequences.** A game whose last move is more than 2 h old is now closed by this route
  (before, in intent, a game with any move was kept forever). The legacy fields are removed
  from the column list and the `Game` type.
- **Not verified.** The `moves` query shape is asserted against the mock only; whether
  `(game_id, created_at)` is indexed in production was not checked. The server's move insert
  is fire-and-forget (it logs on failure), so a game whose move rows failed to insert can look
  idle.
- *Implemented on a side branch by a helper agent (`wip/medium-web`, commit `44cfb7f`) and
  cherry-picked here; tests updated: three `GET /api/games/active` fixtures now express "has
  moves" as a `moves` row instead of `*_time_ms`.*

## F-045

**One `CORS_ORIGINS` allow-list for Express and the Socket.IO handshake; rejections are a plain 403 (S13).**

- **Context.** Express allowed `localhost`, `FRONTEND_URL` and **any** `*.vercel.app` origin with
  credentials (anyone can create a Vercel project); a rejected origin produced Express's 500
  HTML error page with a stack trace outside production. Socket.IO accepted every origin with
  credentials.
- **Decision.**
  - `CORS_ORIGINS`: comma-separated exact origins (`scheme://host[:port]`); a wildcard, a path
    or a malformed entry stops the server at startup. `FRONTEND_URL` is read only when
    `CORS_ORIGINS` is unset. In production one of them is required (fail fast); outside
    production `localhost:3000` / `127.0.0.1:3000` are added.
  - `CORS_PREVIEW_ORIGIN_REGEX` (optional): this project's Vercel previews. Accepted only if it
    is anchored, https, ends in `\.vercel\.app$`, compiles, and does **not** match a set of
    foreign probes (`https://evil.vercel.app`, `https://attacker-gambit.vercel.app`, …).
  - `services/originPolicy.js` decides; `http/app.js` answers a disallowed browser origin with
    `403 { error: 'origin_not_allowed' }` before any route, then runs `cors()` with the same
    policy; Socket.IO's `allowRequest` uses the same `allowsRequest(origin)` and its CORS uses
    `isAllowed`. A request without an `Origin` header (curl, server-to-server, native clients)
    is not a browser request and passes, as before.
  - The policy is rebuilt from the environment per request (cheap), like the old `FRONTEND_URL`.
- **Owner action.** Set `CORS_ORIGINS` on Railway before deploying (the production URL and any
  custom domain). Previews need `CORS_PREVIEW_ORIGIN_REGEX`; without it previews cannot reach
  the game server (they could before, as could everyone else's).

## F-047

**One FEN check at the HTTP boundary of the engine, answering 400 (G19).**

- **Context.** Six engine endpoints take a FEN; an unparseable one gave 500 (`/classify-move`,
  `/analyze`), 200 `{ valid: false }` (`/validate-move`) or 400 (the rest).
- **Options.** (1) a pydantic validator on the field (422); (2) per-endpoint try/except; (3) one
  helper `routers/fen.py::parse_fen` raising 400.
- **Decision.** (3), called first in every handler, before an engine is taken from the pool, so
  a bad request is 400 even when Stockfish is down and never holds a pool slot.
- **Why.** `/valid-moves` and `/computer-move` already answered 400 "Invalid FEN" and callers
  rely on it; 422 would be a second convention. `/validate-move` changing from 200 to 400 is
  safe: nothing calls it. "Valid" means python-chess can parse it; position legality (e.g. no
  kings) is not enforced, as in `/valid-moves`.
- **Test changed.** `test_validate_move_never_500s_on_bad_input` (garbage FEN → 200) split into
  "bad move on a valid FEN is still 200 `valid: false`" and "bad FEN is 400".

## F-048

**A mate on the top line scores ±10000 (White's perspective); moves are parsed as UCI first, then SAN (G20).**

- **Context.** `get_top_moves()` returns `Centipawn: None, Mate: N` for a forced mate, which the
  code scored as 0. The notation of the played move was guessed from its length (4–5
  characters = UCI), so `Nbd7`, `exd5`, `O-O-O` were misread and classified "Mistake".
- **Decision.** `top_line_cp`: `+MATE_CP` for `Mate > 0`, `-MATE_CP` for `Mate < 0` (the existing
  constant). `parse_played_move`: `parse_uci`, else `parse_san`; null moves are rejected.
- **Why.** The stockfish package reports top lines from White's side (checked in its source and
  against a real binary). No string is both a legal UCI move and a different legal SAN move.
- **Found while doing this, NOT fixed (outside the listed items):** `get_evaluation()` is also
  White-perspective, but `_eval_after_for_mover` always negates; with the real binary every
  White move in a review is mis-scored (e.g. 1.e4, the engine's own choice, "Inaccuracy",
  cp loss 89). `computer_engine.py` makes the same assumption when MAVERICK plays Black. The
  test fake encodes the same wrong assumption, so the suite cannot see it. Listed for the last
  phase with priority (see the report).

## F-049

**A game without moves is never reviewed; a side without moves has no accuracy (G21).**

- **Context.** python-chess parses non-PGN text into an empty game; the average accuracy of no
  moves was 100, so 100/100 was written.
- **Decision.** `parse_game_with_moves` returns None for empty/non-PGN/headers-only/illegal-first
  -move input; the background review then writes nothing (`no_moves`), and `POST /analyse-game`
  refuses such a PGN with 422 before queueing. A side that made no move gets `null` accuracy
  (the column is nullable and the web app already renders null). A partly parseable PGN is
  reviewed up to the bad token.
- **Why.** Fail closed in two layers: the endpoint can tell the caller; the task can only log.

## F-050

**Render builds the engine's Dockerfile, which is the only place Stockfish is installed; the MAVERICK weights stay in git with a checksum-verified download as fallback (ENGINE-BUILD).**

- **Context.** Three descriptions disagreed: the Dockerfile installed no Stockfish; the root
  `render.yaml` ran `apt-get install` in a native Python build with
  `STOCKFISH_PATH=/usr/bin/stockfish`; `chess-engine/render.yaml` installed nothing.
  `style_model.pt` (26 MB, tracked) was loaded at import; a corrupt file crashed the process.
- **Decision (build).** `chess-engine/render.yaml` deleted; the root blueprint is
  `runtime: docker` with `dockerfilePath: ./chess-engine/Dockerfile`, `dockerContext:
  ./chess-engine`, `healthCheckPath: /health`. The Dockerfile installs Debian's `stockfish`, sets
  `STOCKFISH_PATH=/usr/games/stockfish` and fails the build if the binary is missing.
- **Decision (model).** The tracked file keeps working. Optional `MAVERICK_MODEL_URL` +
  mandatory `MAVERICK_MODEL_SHA256`: https only, downloaded to a temporary name and renamed only
  after the SHA-256 matches, capped at 512 MB, one attempt per process; `torch.load(...,
  weights_only=True)`. Unavailable → `/style-move` 503, `/computer-move` keeps its Stockfish
  fallback.
- **Why.** An image is reproducible everywhere and Render's native build cannot `apt-get`.
  A checkpoint is a pickle: an unverified download would be remote code execution.
- **Not verified.** No Docker on this machine (image never built); no Render deploy; no real
  download.

## F-051

**One pure helper decides post-sign-in redirects: a same-origin path with exactly one leading `/` (S6).**

- **Context.** `/auth/callback?next=` (and the login and exchange pages' `redirect`/`next`)
  followed any URL.
- **Decision.** `frontend/lib/safeRedirect.ts` (not `server-only`, so client pages can use it):
  the value must start with one `/`, contain no backslash or control character, and still be a
  single-slash same-origin path after URL resolution (`/.//evil` resolves to `//evil` and is
  refused); otherwise `/lobby`. Used by the callback route and both pages.
- **Why one module.** Two copies of a security rule drift.

## F-052

**No console output from browser code; ESLint enforces it (S14).**

- **Decision.** All console calls removed from client code (signup flow, exchange page, invite
  helper, private-game hook, socket connection). `no-console: error` everywhere, with an
  explicit override allowing only `console.error`/`console.warn` in server-only paths
  (`lib/server/**`, `app/api/**`, route handlers, `proxy.ts`), and `off` for tests, scripts and
  config. A source-scan test asserts the same.
- **Why delete rather than replace.** The web app has no error tracker yet (NX-17/SEC-12 open);
  every removed call sat next to a message already shown to the user.
- *S6, S14 (and G22) were implemented on a side branch by a helper agent and cherry-picked; the
  two files that branch could not touch were cleaned here, which removed its temporary lint
  exemption.*

## F-046

**Rate limits in shared stores: Redis for the game server, Upstash REST for the web app, a bounded queue in the engine; the limiters fail open (RATE-LIMITS).**

- **Context.** No endpoint, socket event or engine path had a limit (NODE-12). The game server
  can run several instances, and Vercel runs many function instances, so per-process counters
  would not limit anything.
- **Game server.**
  - `domain/rateLimits.js`: one table of named rules and the pure decision. Socket events, per
    user and event type: moves 20 per 2 s, chat 5 per 10 s, queue joins 10 per minute,
    challenges/rematch requests 10 per minute, any other event 60 per 10 s. HTTP, per client IP:
    analysis 20 per minute, username checks 60 per minute, invite look-ups and joins 30 per
    minute.
  - Fixed windows in Redis: one MULTI (`SET key 0 PX window NX`, `INCR`, `PTTL`), so every
    instance shares the counter and every key expires with its window.
  - Sockets: a `socket.use` middleware runs before validation; a limited event is acked
    `{ ok: false, error: 'rate_limited', retryAfterMs }` and goes no further. HTTP: a middleware
    answers `429 { error: 'rate_limited' }` with `Retry-After` (seconds). Express trusts one
    proxy hop (Railway) so `req.ip` is the client.
- **Web app (Vercel).** Upstash REST pipeline (`INCR`, `PEXPIRE … NX`, `PTTL`) with `fetch`, a
  1 s timeout, keys `gambit:rl:<rule>:<sha256(subject)>` (no raw IP or e-mail stored). Rules:
  `/api/maverick-move` 60/min per IP; login 20 per 10 min per IP and 10 per 15 min per e-mail;
  signup 5/hour per IP; friend requests 30/hour per verified user. Client IP: the first
  `x-forwarded-for` entry, then `x-real-ip`. `maverick-move` is the web app's only engine proxy.
- **Engine.** An admission gate of `STOCKFISH_POOL_SIZE + ENGINE_MAX_QUEUE` (default twice the
  pool) and a wait of at most `ENGINE_QUEUE_TIMEOUT_SECONDS` (5): beyond either, `503 "Engine
  busy"` with `Retry-After`. `/health` no longer takes an instance. A full-game review is
  admitted (or refused with 503) when it is requested; once admitted, its background task waits
  up to 600 s rather than being dropped after "Analysis queued".
- **Fail open (the brief asks for this choice to be documented).** If a limiter's store is
  unconfigured (web: no Upstash variables) or failing, the request is allowed and logged.
  Rate limiting is overload and abuse protection, not authentication or authorization, which
  SEC-09 requires to fail closed. Failing closed would turn an Upstash or Redis hiccup, or a
  missing variable on a preview deploy, into an outage of sign-in, chat and moves. The
  protected resources keep their own defences meanwhile (Supabase Auth's limits, the engine's
  bounded queue, authentication).
- **Behaviour changes.** Bursts beyond these limits get 429 / `rate_limited` acks. A saturated
  engine answers 503 quickly instead of holding requests for 10 s; the web app's computer
  opponent currently maps that to 502 (passing 503 + Retry-After through is a follow-up).
- **Not verified.** A real Upstash database (`PEXPIRE … NX` support is inferred from "Redis
  protocol up to 8.4"); Vercel's `x-forwarded-for` handling; behaviour with several uvicorn
  workers (the engine gate is per process).
- *The web and engine parts were implemented on a side branch by a helper agent
  (`wip/medium-3-limits`) and squashed into this item's single commit.*

## F-053

**Ratings and statistics are written once per game, atomically, by `public.apply_game_result` (RATING-ATOMIC). Closes the SEC-04 deviation recorded in F-017.**

- **Context.** `ratingService` read both profiles, computed Glicko-2 in Node and wrote each
  profile with its own UPDATE. Two games of the same player finishing together both read the
  same old values and the second write overwrote the first (a lost rating change and a lost
  `games_played`). Nothing recorded that a game had been rated, so a retry rated it twice.
- **Options.** (a) port Glicko-2 to plpgsql; (b) keep Glicko-2 in Node, and let a database
  function apply the values under row locks with a compare-and-set on the inputs, setting
  `games.rated_at` in the same transaction; (c) `SELECT … FOR UPDATE` from Node (impossible:
  supabase-js has no interactive transactions).
- **Decision.** (b). Migration `20261113100000_rating_atomic.sql`: `games.rated_at`, and
  `public.apply_game_result(p_game_id, p_white_id, p_black_id, p_result, p_rating_field,
  p_white jsonb, p_black jsonb) returns text`, `security definer`, `set search_path = ''`,
  schema-qualified names, EXECUTE revoked from `public`/`anon`/`authenticated`, granted to
  `service_role`. In one transaction it locks the game row, refuses a game that is not
  `completed` or whose players, colours, result or rated flag do not match, returns
  `already_applied` if `rated_at` is set, locks both profiles in id order, compares the stored
  rating/rd/vol/games_played with what the server computed from (`stale` on any difference),
  updates both profiles (stats always; rating, rd, vol when rated) and sets `rated_at`. The
  server re-reads and recomputes on `stale`, at most 5 times; it broadcasts `rating_updated` only
  for an `applied` result. `profilesRepository.updateById` is removed: the game server has no
  other way to write a profile.
- **Why.** One Glicko implementation, unit-tested in `domain/rating/glicko.js`; the
  compare-and-set makes concurrent games equal to applying them one after another;
  `rated_at` under the game-row lock makes a second call a no-op; a fixed lock order prevents
  deadlocks; even the service role cannot rate an aborted, active or mismatched game.
- **Consequences / rollout.** Existing completed games are backfilled `rated_at =
  coalesce(ended_at, now())`. **Apply the migration before deploying the server**: it is
  additive, and older servers keep rating the old way. A server deployed before the migration
  rates nothing (every call fails, logged). A game that stays `stale` after 5 attempts or is
  refused stays unrated and is logged with its id. `service_role` still has table-level UPDATE
  on `profiles` (the web app's routes use it), so "only through the function" holds for the game
  server's code, not yet as a database privilege.
- **Tests.** Server: concurrent games of one player both count; double calls apply once;
  unrated games go through the function; refusals and endless `stale` are bounded and logged.
  pgTAP `03_rating_function.test.sql` (31 assertions). Run locally on a throwaway Postgres 17
  through a pgTAP shim, plus a two-session probe (blocked, then `stale`, then `applied`); real
  `supabase test db` runs in CI only.
- **Not verified.** PostgREST `rpc` end to end, in particular that float8 rd/vol round-trip
  exactly for the compare-and-set. If they do not, every rated game would come back `stale`
  and stay unrated after 5 attempts; check one rated game on staging first.
- *Implemented on a side branch by a helper agent (`wip/medium-3-rating`) and cherry-picked.*
## F-054

**Express 5; one error middleware; routes throw instead of wrapping (EXPRESS-5).**

- **Context.** NODE-02 asks for Express 5 (Express 4 is in maintenance). Every async route
  wrapped its body in try/catch because Express 4 did not forward a rejected promise.
- **Decision.**
  - `express` `^5.2.0` (resolves 5.3.0, released 2026-10-09).
  - `http/app.js` `attachErrorHandler(app)`, called after the routes: a JSON
    `404 { error: 'not_found' }` and one error middleware that calls `sendError` (AppError →
    its status and code; anything else → logged, generic 500). Express 5 forwards rejected
    async handlers to it, so the analysis and username routes lost their try/catch.
  - `express.json({ limit: '16kb' })` (NODE-12); a malformed body → `400 invalid_request` JSON,
    an oversized one → `413 payload_too_large` JSON (they were Express's HTML error pages).
  - `x-powered-by` disabled (NODE-09).
- **Kept on purpose.** The invite routes (`/api/games/join/:token`) still catch and answer 400
  with the service's message: that is their documented contract (the web app shows the
  message), not a wrapper. Turning those messages into codes is a client change.
- **Path syntax.** All routes use plain `:param` segments; nothing uses the patterns Express 5
  changed (`*`, optional `?`, regex strings), checked by search.
- **Not verified.** No deploy; Railway runs the same `node server.js`.

## F-055

**Structured logs with pino; `/livez` and `/readyz` (OBSERVABILITY).**

- **Context.** The game server logged with `console.*` (33 calls): plain text, no request or
  socket context, nothing redacted. There was one health route, `/api/health`, which said "ok"
  even with Redis down.
- **Decision.**
  - `src/observability/log.js`: pino, JSON lines on stdout, ISO time, `service: 'gambit-server'`,
    `redact` for authorization/cookie/engine-key headers and token/password/secret fields
    (`[REDACTED]`). Code uses a two-argument port, `log.error(message, detail?)`, written as
    `{ detail, msg }`, so every former console call kept its message and argument and tests
    assert the same pair on the logger. `log.child(bindings)` adds context.
  - Level from `LOG_LEVEL` (default `info`; `silent` under test). The config module cannot import
    the logger (the logger reads its level from config), so config warnings go through a sink
    the logger registers (`env.setWarningSink`).
  - Requests: `pino-http` with a request id (a sane incoming `X-Request-Id` is kept, otherwise a
    UUID), echoed as `X-Request-Id`. Sockets: a child logger with `socketId` and
    `userId` writes the connection line (not kept on `socket.data`, see F-059); finalizer lines name the game id in the message.
  - `/livez` (process up), `/readyz` (Redis `PING` and a one-row PostgREST `HEAD` request, 2 s
    timeout each; 503 naming the failed check; 503 while draining). `/api/health` stays for the
    current Railway healthcheck setting.
  - No `console` call is left in `server/src` or the legacy facades.
- **Not done.** The socket handler wrapper (`wrap`) logs through the process logger, not the
  socket's child (it does not receive the socket); the request id is not propagated to Supabase
  or engine calls. An error tracker (SEC-12) is not part of this item.
- **Owner action.** Point Railway's healthcheck at `/readyz` when convenient (NODE-21); keep
  `/api/health` until then. Optional `LOG_LEVEL`.

## F-056

**Graceful shutdown on SIGTERM within a drain window; fatal errors exit for a restart (SHUTDOWN).**

- **Context.** The process had no SIGTERM handling: a deploy killed live sockets mid-move.
  An unhandled rejection was logged and the process kept running (F-003 recorded that as a
  deviation from NODE-07).
- **Decision.** `src/shutdown.js`, wired in `start()`:
  1. `/readyz` starts answering 503 (the platform stops routing new connections here);
  2. matchmaking and clock intervals stop;
  3. every socket is told `server_shutdown { reconnect: true }`;
  4. `io.close()`, then the HTTP server closes (in-flight requests finish);
  5. Redis `QUIT`; logs are flushed; exit 0.
  A step that throws is logged and the next one runs. If the whole sequence takes longer than
  `DEFAULT_DRAIN_MS` (20 s, inside Railway's default 30 s drain), the process exits 1. A second
  signal does not start a second shutdown. An uncaught exception or unhandled rejection is
  logged at `fatal`, logs are flushed, and the process exits 1.
- **Clients.** The web client already reconnects after a server-side disconnect (TOKEN-LIFETIME,
  F-041); with a second instance (M4 MULTI-INSTANCE) it lands on the other one and re-joins its
  game. With one instance it reconnects when the new deploy is up; the 20 s disconnect grace
  period covers a fast deploy, a slower one can end games by abandonment.
- **The Dockerfile runs `node server.js` directly** (M1), so SIGTERM reaches Node rather than
  stopping at `npm`.
- **Not verified.** No real Railway deploy; Railway's drain window was not measured.

## F-057

**Dependabot, CodeQL (advanced setup) and a dependency-audit gate with an expiring allow-list (SUPPLY-CHAIN).**

- **Dependabot** (`.github/dependabot.yml`): npm `/server`, npm `/frontend`, pip `/chess-engine`,
  github-actions `/`; weekly (Mondays 06:00 UTC); one grouped minor+patch PR per ecosystem,
  majors individually; at most 5 open PRs per npm/pip entry, 3 for actions; target `preprod`.
  Security-update PRs ignore `target-branch` and open against the default branch: retarget them
  by hand.
- **CodeQL** (`.github/workflows/codeql.yml`): `javascript-typescript` and `python`,
  `build-mode: none`, `security-extended` queries, on PRs, pushes to `main`/`preprod` and weekly;
  `security-events: write` on that job only. *Deviation from GIT-06* ("default setup"): a
  workflow file keeps triggers and queries reviewable in the repo; default setup and a workflow
  cannot both be on, so keep the repository on advanced setup.
- **Dependency audit** (`.github/workflows/dependency-audit.yml`, job `Dependency audit`):
  `npm audit --omit=dev --audit-level=high` (server, frontend) and `pip-audit -r requirements.txt`
  (engine), through `scripts/dependency-audit.js`, which subtracts approved exceptions from
  `.github/dependency-audit-allowlist.json`. An exception needs `id`, `scope`, a reason of at
  least 20 characters, `approvedBy` and an `expires` date at most 90 days ahead; an invalid or
  expired entry fails the job; an audit that cannot run fails closed. pip-audit reports no
  severity, so the engine gate fails on **any** known vulnerability (stricter than SEC-11).
  Runs on every PR, pushes, Mondays and on demand; it is a separate workflow so it does not
  lengthen the test jobs (TEST-10).
- **State at the time of writing.** The audit is **red**: the server lockfile had 29 blocking
  advisories (28 high, 1 critical), the frontend 4 high, all transitive (ws, socket.io-parser,
  axios, body-parser, qs, …). Some are fixed by this phase's upgrades (Express 5, Next 16), the
  rest need dependency bumps that Dependabot will propose. Re-run after merging and either
  upgrade or add dated exceptions.
- *Implemented on a side branch by a helper agent and cherry-picked.*

## F-058

**Schema drift is checked against the linked Supabase project on a schedule, not on every PR (SCHEMA-DRIFT).**

- `scripts/schema-drift.sh` runs `supabase db diff` against the remote project for schema
  `public` (`--remote` on CLI v3+, where `--linked` is deprecated; `--linked` on 2.x; overridable
  with `SCHEMA_DRIFT_TARGET` / `SCHEMA_DRIFT_SCHEMAS`). Any non-comment line in the diff is drift:
  exit 1 and the SQL is printed; exit 2 when the check cannot run. `supabase migration list` is
  printed for information.
- `.github/workflows/schema-drift.yml` (job `Schema drift (Supabase)`): daily and on manual
  dispatch only, because it needs `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and
  `SUPABASE_PROJECT_REF`; without them it passes with a "skipped" notice. Do not make it a
  required check. The manual command is in DEPLOY.md.
- **Tested** with a fake CLI on `PATH` (`scripts/schema-drift.test.js`, run in the `Server (Node)`
  job): no drift → 0, SQL in the diff → 1, a failing diff → 2 (never "clean"), `--remote` on CLI
  v3 and `--linked` on 2.x, missing link or credentials → 2.
- **Not verified.** The real CLI never ran here (no Docker, CLI download not permitted); flags
  were taken from the CLI v3.1 reference. `supabase link` writes `supabase/.temp/`, which is not
  git-ignored. Run the workflow once by hand after adding the secrets.
- *Implemented on a side branch by a helper agent and cherry-picked.*

## F-059

**The game server can run as several replicas behind one Redis (MULTI-INSTANCE).**

Context: every replica kept its own copy of the parts that must be global: the matchmaking
queue (a `Map`), a per-process lock around each game's read-modify-write, the clock ticker,
and Socket.IO rooms. Two replicas meant players who never meet, moves applied twice, clocks
charged twice and broadcasts that reach half the room (NODE-15, NODE-17, TEST-06).

- **Game state: compare-and-set on the stored value, not a lock.** `mutateGame` reads the JSON,
  runs the pure mutation, then writes with the `casSetGame` Lua script, which writes only if the
  key still holds exactly the JSON that was read (`''` = absent) and keeps the TTL. On a lost
  race it re-reads and re-runs the mutation, with a jittered growing pause, at most 10 attempts,
  then throws; the socket handler's error path (F-042) turns that into an error ack, never a silent drop.
  Rejected: `WATCH`/`MULTI` (needs a dedicated connection per transaction with ioredis); a
  Redlock-style lock (correctness would depend on lock expiry and clock assumptions). A version
  counter was rejected as unnecessary: the whole value is the version and the script compares it
  in one step.
- **Clock ticker: one replica per game per tick.** Every replica keeps ticking its active set;
  before checking a game it takes `SET clocktick:<id> 1 PX 900 NX`. The verdict itself still
  runs inside `endGameIf`'s compare-and-set, so the lock only saves work; a lock that expires
  early cannot end a game twice.
- **Matchmaking queue in Redis.** One sorted set `{mm}:queue` (member user id, score
  `joined_at`) plus `{mm}:entry:<userId>` JSON with a 2-minute TTL refreshed every second by the
  instance that queued it (a crashed instance's players lapse). Five Lua scripts: join (no-op if
  queued), leave (only if the socket id matches), **claimPair** (both or neither, and only if
  each score still equals the `joined_at` the pass read), prune, unlock (compare-and-delete). A
  pairing lock `SET NX PX 5000` lets one replica run the pass and broadcast `queue_status`; the
  claim, not the lock, is what makes pairing correct: tests pass with the lock removed. The
  pairing rules stay in the pure `planPairs` (SOLID-07) instead of Lua. One sorted set rather
  than one per time control, because `position` and `players_searching` count the whole queue.
  `{mm}` is a hash tag so every key is in one Redis Cluster slot.
- **Socket.IO: `@socket.io/redis-streams-adapter`.** Chosen over the Pub/Sub adapter because it
  supports connection-state recovery (a client that reconnects within 2 minutes to any replica
  gets the missed events) and survives a short Redis disconnect (streams are replayed). Cost: one
  blocking `XREAD` connection per replica. `SOCKET_ADAPTER=none` (the default under test) keeps
  the in-memory adapter. `socket.data` must hold plain data only: the adapter serializes it for
  recovery (a stored pino logger made every disconnect throw; found by the two-instance test).
  The adapter connection closes with `quit` so recovery sessions written during shutdown are not
  dropped. The adapter fires some writes without awaiting them (recovery-session `SET`,
  heartbeat and response `XADD`/`PUBLISH`); with Redis unreachable each was an unhandled
  rejection, which F-056 makes fatal, so a Redis blip would have restarted every replica.
  `handleUnawaitedWrites` attaches a logging handler to those calls (found by the two-instance
  test under load; pinned by `clients/socketAdapter.test.js`). Each real-Redis test suite uses
  its own key namespace and adapter stream (`streamName`), because CI shares one Redis.
- **WebSocket transport only, server and client.** HTTP long-polling needs every request of a
  session to reach the same replica (sticky sessions), which Railway does not offer. All
  supported browsers have WebSocket; a network that blocks it cannot play (accepted). The
  frontend must be deployed before the server is scaled.
- **Presence across replicas.** Each player socket joins `player:<gameId>:<userId>`. A disconnect
  starts the abandonment countdown only if no socket of that player is left in that room on any
  replica (`fetchSockets`), so a second tab on another replica keeps the game alive.
- **Pending challenges and rematches** already lived in Redis (high-risk phase).
- **Proof.** `__tests__/integration/twoInstances.test.js`: two full server instances (game
  service, finalizer, CAS store, adapter) over one real Redis; White on A, Black on B play Fool's
  mate: every move reaches both, one `game_end`, the result is written once; the same move sent to
  both replicas at once is applied once; a resign racing the mating move ends the game once.
  `multiInstance.test.js` (concurrent moves and finalize on real Redis), `adapter.test.js`
  (cross-server rooms), `matchmakingTwoInstances.test.js` (31 players, two services, overlapping
  passes, with and without the lock: nobody paired twice). CI gets a `redis:7-alpine` service and
  `REDIS_TEST_URL`; without a Redis the real-Redis tests skip with a message.
- **Not verified:** Redis Cluster; Redis failover and network partitions; Upstash's handling of
  blocking `XREAD` (supported per its docs, but each call is billed: DEPLOY.md recommends a
  Railway Redis add-on for two or more replicas); the matchmaking test uses fake emitters, so
  `match_found` to a socket on another replica relies on the adapter (covered by
  `adapter.test.js`, not end to end).
- **Behaviour.** `joinQueue`/`leaveQueue` are async; `/api/matchmaking/status` reads a snapshot
  that may be up to ~1 s stale on a replica that does not hold the pairing lock.
- *The matchmaking part was implemented on a side branch by a helper agent and merged here.*

## F-060

**One evaluation perspective for the engine (ENG-PERSPECTIVE).**

- **Context.** The `stockfish` package (3.28.0) reports `get_evaluation()` and `get_top_moves()` from
  **White's** point of view whoever is to move (`stockfish/models.py`: `compare = 1 if "w" in fen
  else -1`, lines 499/512/546). `services/analysis.py` assumed side-to-move and always negated the
  evaluation after a move, so every White move in a game review was mis-scored (with the real binary,
  1.e4 was cp_loss ≈ 60, "Inaccuracy") and White's moves were drawn upside down on the eval graph.
  `computer_engine.py` mixed both conventions, so MAVERICK could choose the move best for its
  opponent. The test fake encoded the same wrong assumption, so the suite was green.
- **Options.** (a) Patch each call site's sign; (b) wrap the package so it returns side-to-move
  scores; (c) one pure helper that converts the package's White-view scores to a requested colour.
- **Decision.** (c) `chess-engine/services/perspective.py`: `white_score`, `line_white_score`,
  `for_color`, `evaluation_for`. Mate n is ±`MATE_CP` (10000, no distance-to-mate); `mate 0` (the side
  to move is checkmated; the package loses the sign) is resolved by the side to move; centipawns are
  clamped to ±9999 so any mate outranks them. Review cp_loss, accuracy, classification and
  `eval_before`/`eval_after` are the mover's view; `eval_white` (the eval graph, drawn `+` above the
  midline by `EvalGraph.tsx`) and `/analyze` stay White's view. MAVERICK converts each line to its own
  side. The fake now models the package (binary-style side-to-move inputs × the package's sign); with
  it, 15 existing tests failed on the old code. Eight tests run against a real Stockfish when one is
  installed (skipped in CI, which installs none).
- **Consequences.** Reviews stored before this fix are wrong until re-run (F-061). Any new code reading
  Stockfish scores must go through the helpers.

## F-061

**Stored reviews are re-run by an engine-side script, dry run by default (ENG-PERSPECTIVE).**

- The engine, not the game server, writes reviews (`services/review.py` updates `games` with the
  secret key). Options: a Node script re-POSTing `/analyse-game` (through the admission gate, no
  diff), a Python script reusing `review_pgn`/`save_review` in-process (chosen), or SQL (impossible:
  needs Stockfish).
- `services/rereview.py` + `scripts/rereview_games.py`: completed games with a stored review and a PGN,
  newest first, paged by 200; `--apply`, `--since`, `--limit`, `--game-id` (repeatable),
  `--concurrency` 1–8 (default 2). Writes only the review columns through `save_review` (which keeps the
  `status = completed` filter); never ratings, results or statuses; unchanged reviews are not
  rewritten; one failing game does not stop the batch. Exit 0 ok, 1 some failed, 2 Supabase not
  configured. Run from the engine's shell (DEPLOY.md §10). Not yet run against a real project.

## F-062

**`/classify-move` validates the move at the boundary.** An illegal or garbage move answered 200
"Mistake". `routers/fen.parse_legal_move` (the review's UCI-then-SAN parser) answers 400
"Illegal move: …" before an engine is taken, like the existing 400 "Invalid FEN";
`analyze_move_cp` raises `ValueError` instead of inventing a classification.

## F-063

**`/analyze` depth is bounded to 1..20.** Any depth was accepted (10000 worked; measured: depth 18 ≈
6 s, 20 ≈ 13 s, 24 ≈ 80 s, so a few requests could hold the whole pool). `config.MIN_ANALYSIS_DEPTH =
1`, `MAX_ANALYSIS_DEPTH = 20`, default 18; a pydantic `Field(ge, le)`, so out of range is 422 before an
engine is taken. A constant, not an env knob. The game server's boundary schema follows (F-072).

## F-065

**Ack timeouts with one retry, for idempotent events only; challenge acks; re-queue takeover (ACKS).**

- **Context.** F-043 added acks without a timeout; challenge emits and the banner had none; the
  challenge spinner never showed (set and reset in one tick, F17). On the server, `join_queue` from a
  new socket of an already-queued player was a silent no-op: the entry kept the dead socket, so
  `match_found` was lost and the old socket's late disconnect then dequeued the player. An unknown
  profile was acked ok and the client searched forever.
- **Decision.** `frontend/lib/socket/ack.ts` `emitWithAck(socket, event, payload, { onAccepted,
  onRejected })`: `ACK_TIMEOUT_MS` 8 s; `ACK_POLICY` retries once only the server-idempotent events
  (`join_queue`, `leave_queue`, `join_game`, `spectate_game`, `challenge_decline`, `rematch_decline`; a
  repeated decline answered `no_pending_request` counts as done). `make_move`, `resign`,
  `send_message`, `challenge_request`, `challenge_accept`, `rematch_accept`, `rematch_request` are
  never re-sent: the timeout is reported as `ack_timeout`. Unlisted events are not idempotent. The
  first ack settles the call. New messages: `ack_timeout`, `rate_limited`, `invalid_target`,
  `profile_not_found`. The challenge page logic is `features/challenge/hooks/useChallengeRequest.ts`
  (spinner until the ack; refusal or timeout → error toast). Server: `mmJoin` is a no-op only for the
  same socket; another socket takes the entry over (joining at the back); `requestMatch` refuses an
  unknown profile with `profile_not_found`; the challenge acks `wrap()` already sent are pinned.
- **Completed in L2:** the game and lobby callers (moves, resign, chat, rematch, queue) use
  `emitWithAck` too.

## F-066

**Durable re-drive of game results the database refused (ERRORS, completes F-042).**

- When `finishIfActive` still fails after the finalizer's 3 tries, the finalizer enqueues the result in
  a Redis outbox (`repositories/gameResultOutboxRepository.js`): `{outbox}:item:<gameId>` (JSON, no
  TTL), sorted sets `{outbox}:due` and `{outbox}:parked`, multi-key writes in Lua, lock `{outbox}:lock`
  (`SET NX PX`, a token per pass, compare-and-delete release), all in one hash slot.
- `services/resultOutboxWorker.js` runs every 5 s on the replica that takes the lock: write the row
  through the same `status = 'active'` guard; review only if this write finished the row; rate always
  (`apply_game_result` is idempotent per game via `rated_at`; the first attempt may have landed with
  its response lost); only then remove the item. A crash before removal re-drives harmlessly.
- Backoff (`domain/redrivePolicy.js`): 5 s doubling, capped at 5 min; after 12 re-drives (≈ 35 min) or
  1 h since the first failure the item is **parked**: kept, no more automatic tries, a `fatal` log line
  naming the game and an error report. A failed enqueue is logged at fatal and reported.
- The lock only saves work; correctness rests on the row guard and `rated_at` (a test with a lapsed
  lock and two workers on real Redis pins one write, one review). Operator re-drive: DEPLOY.md §4b-3.
- **Limits.** `processGameEnd` swallows its own errors, so a rating failure after a successful re-drive
  is not retried (as on the normal path).

## F-067

**The one-off 404/429 failures in `characterization/http.test.js` were another process answering
(FLAKY).** `supertest(app)` listens on the wildcard address and connects to `127.0.0.1:<port>`. On
macOS (BSD, `SO_REUSEADDR`) another process may bind `127.0.0.1:<that port>` explicitly and then
receives the connection; Linux refuses that bind, so CI never saw it. Captured in the act: the 404
had `x-powered-by: Express` and an HTML `Cannot GET /api/health` (our app sends neither), from a port
that `lsof` showed a VS Code helper listening on. Forced reproduction: 13–18 failures per run on the old
file, 0 on the fixed one. **Decision:** HTTP tests request a server bound to 127.0.0.1
(`request(ctx.server)`, `__tests__/helpers/loopback.js`), never `request(app)`; `loopback.test.js`
pins the platform behaviour. Ruled out: rate-limit windows, fake timers, env leaks.

## F-068

**Socket and request context in logs and outgoing calls (OBSERVABILITY follow-up).** `wrap()` and
`guard()` log through the connection's pino child `{ socketId, userId }`, passed as a dependency and
never stored on `socket.data` (F-059). The HTTP request id is kept in `AsyncLocalStorage`
(`observability/requestContext.js`, bound after the body parser, which would otherwise lose the
context) and sent as `X-Request-Id` to the engine and to Supabase (a supabase-js `global.fetch`
wrapper; whether Supabase records it is up to Supabase). Socket events, the clock and workers carry
socket or game ids instead.

## F-069

**Error tracking port (SEC-12) without a new dependency.** `observability/errorReporter.js` is a
process-wide port (no-op by default; `reportError` never rejects). With `ERROR_WEBHOOK_URL` set, the
composition root installs `clients/webhookErrorReporter.js`: one JSON POST per report (Slack/Discord
`text`/`content` plus service, release `RAILWAY_GIT_COMMIT_SHA`, hostname, level, error with a stack
up to 4 kB, redacted context), https only (http for localhost), 2 s abort, at most 20 reports a minute.
Wired: fatal process errors (awaited before exit), HTTP 500s, socket `internal_error` and guarded
handlers, token-verification outages, rating-function errors, parked or lost outbox results.
**Deferred:** a hosted tracker (Sentry: a dependency; one more implementation of the port), release
tags and source maps for the web app and the engine.

## F-070

**Drop `games.white_time_ms` / `black_time_ms` (SCHEMA-CLEANUP, follows F-028).** Nothing reads or
writes them since M2. `supabase/migrations/20261114100000_drop_legacy_clock_columns.sql` first raises
if any public function, policy or view names them, then `DROP COLUMN IF EXISTS`. **Apply only once
every game server and the web app run M2 or later** (a pre-M2 server writes `white_time_ms`). Rollback:
re-add as `integer` (the data was unused). Tests: pgTAP `04_legacy_clock_columns.test.sql`,
`scripts/legacy-clock-columns.test.js`.

## F-071

**The Railway healthcheck targets `/readyz` (NODE-21).** A new deploy goes live only when Redis answers
PING and Supabase a one-row query (2 s each) and the process is not draining. A deploy during a Redis
or Supabase outage therefore does not go live and the previous version keeps serving: intended, a
replica without Redis cannot run games. Railway uses the healthcheck at deploy time only. `/api/health`
stays for existing monitors.

## F-072

**The game server's analysis depth limit is 20, the engine's maximum (F-063).** The server allowed 30
and forwarded 21–30, which the engine refused (422 → `engine_rejected`). The boundary schema now
refuses them with the same 400 as other invalid input.

## F-075

**Socket and fetch callbacks read render state through `useEffectEvent` (F2).** The game page's
socket effect listed the colour, the sound setting and the profile as dependencies so its handlers
would not go stale, which re-ran `join_game` (and the resync it triggers) on seat resolve, sound
toggle and profile refresh. Effects that subscribe or fetch are now keyed only on identity (socket,
signed-in, game id); everything else is read when the event fires, through React 19's
`useEffectEvent` (for the handler context via getters, so `SocketHandlerContext` keeps its shape). The
join on mount is sent only when `socket.connected`; otherwise the `connect` handler sends it: one join
per connection. Removes the `exhaustive-deps` disables in the game hooks.

## F-076

**History steps: live is the last snapshot (F6).** `fenSnapshots` hold post-move positions, so index
length−1 is the live board. ← from live goes to length−2 (clamped at 0); → onto length−1, or from live,
returns to live; the forward button is disabled while live. With a single move the start position is
not stored, so the first ← shows move 1 (storing the initial FEN was out of scope).

## F-077

**One matchmaking queue request; a reconnect re-sends exactly it and reads the ack (F8).**
`queuePayload(userId, terms)` is the only builder (`{ user: { id }, time_control, increment, is_rated }`,
rated by default). The hook keeps the queued terms (searching = terms present); a reconnect re-sends
them through `emitWithAck` (F-065); a refusal or timeout clears the search and shows
`rejectionMessage(code)`. Leaving the lobby while searching sends `leave_queue`; `match_found` is
ignored unless searching. A refused first join is reported as a refusal, not as "found an opponent but
could not start".

## F-078

**The offline opponent's engine errors get a bounded manual retry (F13).** No automatic retries (they
would change timing and hammer a down engine). The error banner offers Retry for the same position, up
to `MAX_ENGINE_RETRIES = 3` consecutive failures, then "Start a new game to try again." A successful
move, a takeback or a new game resets the count. Takeback is disabled while the player has no move of
their own to undo, which removes the stuck-as-Black case.

## F-079

**The opponent-disconnect countdown is keyed on "counting", not on its value.** The effect depended
on nothing (behind a disable) to keep one interval per disconnect, so a second disconnect after a
countdown had run out never ticked. `counting = opponentDisconnected && countdown > 0` is the only
dependency; the interval decrements (clamped at 0) and stops when counting turns false.

## F-080

**The profile Online badge reads the shared presence set (F11).** The profile opened its own
`presence-watch-<id>-<Date.now()>` channel that nobody tracks into, so the badge never showed.
`PresenceProvider` now exposes `onlineUserIds` through context and the profile reads it. Rejected:
watching the shared topic from the page, because realtime-js reuses one channel per topic and the
page's cleanup would end the viewer's own presence. Signed-out viewers have no presence
subscription and never see the badge.

## F-081

**One reader for a player's outcome (F12).** `lib/chess/gameOutcome.playerOutcome` mirrors the
server's `outcomeOfRow`: status or result `aborted` → aborted; otherwise `result`, then `winner_id`
decide; a row with neither is a draw. Lists show "Aborted"; per-category stats skip aborted games
(they were counted as losses). History queries still exclude aborted rows (a product decision).

## F-082

**Peak = max(peak_<category>, current rating), hidden when there is no peak (F12).** "Peak" showed
the current rating. No migration creates `peak_*` columns yet, so the line stays hidden until one does.

## F-083

**The analysis client parses the engine's real `/analyze` body (F14).** The page read a `score`
field the engine never sends, so every evaluation showed 0.0. A zod adapter at the client boundary
maps `{ best_move, evaluation: { type, value } }` (White's view, F-060): centipawns / 100 → pawns; a
mate keeps `mate: n`, fills the bar at ±100 and shows "M<n>". A non-OK status or a missing/invalid
evaluation shows "Engine unavailable". The engine body has no PV, so no PV chips. Loading a position
clears the selection; the arrow-key hook only reports a step (no setters inside updaters).

## F-084

**`playGameEndSound(won)` plays a different clip for a win (F17):** promote.mp3 for a win,
checkmate.mp3 otherwise. No dedicated win clip exists; adding assets was out of scope.

## F-085

**Images through `next/image` (lint).** Avatars render at their box size, optimized only when the URL
matches `lib/imageHosts.json` (the single list `next.config` `remotePatterns` reads too) and
`unoptimized` otherwise, because avatar URLs are user data and `next/image` throws on an unlisted
host. Pieces use `next/image` `unoptimized`: 140 px static sprites, up to 32 per board; the optimizer
would add a request each and save nothing. Sign-up's intentional full reload (F-024) goes to an
absolute URL built from `location.origin`. The frontend now has 0 lint warnings and no
`eslint-disable` lines.

## F-086

**Profile edits run as the user; `service_role` loses UPDATE on `profiles` (S8-PRIV, closes the
F-053 deviation).** `PATCH /api/profile/me` writes through the signed-in user's session client (RLS
`profiles_update` plus column grants); migration
`20261114200000_profiles_revoke_service_role_update.sql` revokes `UPDATE` from `service_role`.
Ratings change only through `apply_game_result` (security definer, runs as its owner). INSERT (signup,
OAuth, auto-create) is kept. **Rollout: web app first, then the migration** (before it, edits from the
old web app fail with 42501). Rollback: `GRANT UPDATE ON TABLE public.profiles TO service_role;`.
pgTAP `05_profiles_service_role.test.sql`; `01_profiles_rls` now expects the direct service-role
rating write to fail. The PATCH also stopped nulling omitted fields (the avatar upload was wiping the
display name, bio and country, F18).

## F-087

**`/login` shows the `?error=` the OAuth flow sends back (F17).** Known codes (`oauth_failed`,
`no_code`) get a specific message, anything else a generic one; the raw parameter is never echoed
(attacker-controllable). `?error=` is removed from the URL, `?redirect=` kept.

## F-088

**`/api/maverick-move` passes the engine's 503 "Engine busy" through** as 503 with `Retry-After`
(only when it is plain delay-seconds, 1–4 digits). A 400 stays 400; any other status stays 502.

## F-090

**The dependency audit is made green by upgrading direct dependencies, not by overrides or exceptions
(SUPPLY-CHAIN, follows F-057).** The gate was red: server 27 high, frontend 4 high, engine 17. Options:
npm `overrides` on the transitive packages, allow-list exceptions, or upgrading/removing the direct
dependency that pulls each one. Chosen: the last, for every finding. The allow-list stays empty and
there are no `overrides`; an override pins a transitive version its parent never tested against, and an
exception only postpones the fix. DEPLOY.md §8b records the rule: overrides only when no direct upgrade
exists, each with an ADR and a removal condition. After: 0 / 0 / 0.

## F-091

**Engine: FastAPI 0.104.1 → 0.162.7, with floors for Starlette and AnyIO.** pip-audit reported
PYSEC-2024-38 (fastapi) and nine Starlette/AnyIO advisories (fixed in starlette 1.3.1, anyio 4.14.2).
`fastapi==0.162.7` plus `starlette>=1.3.1,<2` and `anyio>=4.14.2,<5`, because FastAPI's own floors are
vulnerable versions. FastAPI 0.16x no longer lists included routes in `app.routes`, so the
route-coverage auth test reads the OpenAPI document. **Revisit:** Starlette's TestClient warns that it
will move from httpx to httpx2.

## F-092

**socket.io / socket.io-client 4.8.4 and lockfile refreshes.** Bumping the direct ranges to `^4.8.4`
and refreshing engine.io(-client), socket.io-adapter, socket.io-parser and ws within their ranges clears
GHSA-r635-g3xr-vw7x, -gr94-w7qr-f4j3, -2gc4-cqfq-p2gv, -2m8v-j782-fhvr and -96hv-2xvq-fx4p without
overrides; source-map-js 1.2.2 (lockfile only, within postcss's range) clears GHSA-68fv-2mgg-jv7q. Same
protocol, minor/patch releases; the multi-instance and adapter tests run on them. Not yet exercised
across real Railway/Vercel hosts.

## F-093

**Server: the unused axios is removed; nanoid stays on 3.x.** axios 1.15.0 carried 14 high advisories
and pulled vulnerable follow-redirects and form-data; nothing required it (the engine client uses
`fetch`). Removing it takes an unused network client out of the production tree. nanoid `^3.3.20` (the
maintained legacy line; GHSA-xwg4-73v4-xw9w, -28wg-ghj8-5hjv, -2v37-7h3g-55p8): 4.x is ESM-only and the
server is CommonJS.

## F-094

**zod 3 → 4 on the server and the web app (GHSA-mrhx-c7xc-m3w5; no 3.x release has the fix).**
Validation behaviour is kept identical. Server: no change needed (0 differences over 600,630 generated
payloads through every socket and HTTP schema on both versions). Web app: `z.guid()` instead of
`z.string().uuid()` (zod 4 enforces RFC 9562 version digits, which would reject ids the app accepts
today) and `queryInt()` uses `.optional()` (an absent key must still take the default); 0 differences
over 480,944 inputs after the change, with regression tests. **Revisit:** `z.guid()` → `z.uuid()` once
every stored id is known to be RFC-valid.

## F-095

**No automatic dependency-update PRs: `.github/dependabot.yml` is removed (owner decision; supersedes
the Dependabot part of F-057).**

- **Context.** Once F-057's config reached the default branch, Dependabot opened 19 PRs at once against
  `preprod`, several of them major versions that can change behaviour silently even with green tests
  (`stockfish` 3 → 5 affects the evaluation perspective, F-060; `glicko2` 0.8 → 1.2 affects rating
  maths) and three that failed CI (eslint 10, websockets 17). The owner chose to stop automatic
  dependency PRs.
- **Decision.** Delete `.github/dependabot.yml`; close the open Dependabot PRs; keep the repository's
  Dependabot security updates off. Dependencies are upgraded by hand in a tested branch.
- **What still protects the supply chain.** The `Dependency audit` check (F-057, F-090) still fails CI
  on any high/critical npm advisory and any engine advisory; CodeQL still runs; Dependabot *alerts*
  (notifications only) may be enabled in the repository settings.
- **Deviation.** GIT-06 says Dependabot MUST be enabled. This ADR records the owner's decision to
  deviate. To restore it, re-add the file from F-057 (`git show 6746d8b:.github/dependabot.yml`).

## F-100

**Board coordinates default to off (A2-1).**

- **Context.** `Game.dc.html` and `Analysis.dc.html` draw their boards without rank or file labels.
  `Settings.dc.html` shows the "Show coordinates" row switched on in its sample. The app-wide
  default (`DEFAULT_SETTINGS.showCoordinates`) cannot match both.
- **Options.** (a) default on, as the Settings sample shows, and the default Game/Analysis boards
  differ from their mockups; (b) default off, and the Settings sample row differs; (c) hard-code
  "no coordinates" on the Game/Analysis boards and ignore the setting there.
- **Decision.** (b). The default app looks like the two screens people spend their time on; the
  Settings page is the place where a preference is *changed*, so its sample row is read as "a
  switch", not as "the default". (c) would make the switch do nothing on the main boards.
- **Consequences.** The switch still works everywhere (game, analysis, offline, result review),
  and the Settings live preview follows the draft value. A stored `showCoordinates: true` keeps
  working; only users with nothing stored see the change. "Reset to defaults" now turns
  coordinates off.

## F-101

**Sign in with "Email or username" (A2-2, `Signin.dc.html`).**

- **Context.** The mockup's first field is "Email or username" (`type="text"`,
  `autocomplete="username"`). The app signed in from the browser with an e-mail only. A username
  has to become an e-mail somewhere; doing that in the browser would hand anyone the e-mail of any
  username.
- **Decision.** The form posts `{ identifier, password }` to `POST /api/auth/login` (the older
  `{ email, password }` body is still accepted). The route:
  1. rate limits per client IP, then per identifier (lower-cased, across IPs) with the existing
     Upstash limiter (F-046), before any lookup;
  2. treats an identifier with `@` as an e-mail (usernames cannot contain `@`); otherwise
     `lib/server/loginIdentity.resolveLoginEmail` finds the profile with the secret-key client by a
     case-insensitive **exact** match (`ilike` with `_` escaped; `%`, `*`, `\` are refused by the
     username rule) and reads the auth user's e-mail with `auth.admin.getUserById`. When two
     names differ only in case (the column is case-sensitive UNIQUE) the exact spelling wins,
     otherwise nobody matches;
  3. always runs one admin lookup and one password check: an unknown user is checked against a
     fresh `<uuid>@login.invalid` address (RFC 2606 reserved TLD) and refused even if that check
     passed;
  4. answers every failure with 401 and the same `Invalid email, username or password` (only a
     correct password on an unconfirmed account gets "Please confirm your email"), after padding
     the response to at least `FAILED_LOGIN_MIN_MS` (800 ms) from the start of the lookup, so an
     unknown user, a wrong password and Supabase's own fast "no such e-mail" path share one
     timing class. Success is not padded.
  The e-mail is never returned or logged (a test checks every console call). The browser then
  refetches the profile (the session cookies came back on the response) and navigates as before.
- **Options rejected.** Resolving in the browser or through a public "email for username"
  endpoint (enumeration and e-mail disclosure). Also limiting the resolved account's e-mail key
  on the username path: a 429 there would reveal that a username belongs to an e-mail an attacker
  had just exhausted. So an account's e-mail and username have separate allowances (2 × 10 per
  15 min), which the per-IP limit still bounds.
- **Not changed.** Sign-up's username availability check (`GET /api/users/check-username` on
  the realtime server) stays as is: usernames are public (profile URLs), it answers only
  "available or not", and it is already rate limited (`httpUsernameCheck`).
- **Consequences.** A username login without `SUPABASE_SECRET_KEY` reads as unknown (logged
  once per request, without the identifier). The message text changed from "Invalid email or
  password" to "Invalid email, username or password".

## F-102

**The live game screen follows `Game.dc.html` control for control (A2-3).**

- **Context.** The previous pass kept two controls the mockup has no slot for (a sound pill above
  the board; the notification bell, unreachable because the header is hidden on `/game/<id>`) and
  added a "You" chip to the player's own strip. The brief: place such features only where the
  design system's patterns allow, without changing the mockup's layout.
- **Sound.** The mockup's row above the board holds one pill (Focus mode). The design system
  already has a home for this preference: Settings → Board & pieces → "Move sounds", a stored
  switch that `SettingsProvider` applies app-wide. The game page now reads it
  (`useBoardPrefs().sound`) and has no sound control of its own; the per-game `soundOn` state and
  its `soundToggled` action are gone. The F2 guarantees are kept and re-tested through the
  Settings switch: changing it mid-game never re-joins the room, and a game that loads after the
  switch was turned off plays no start sound. Rejected: a second pill (changes the layout), a
  popover (the game page has none to put it in).
- **Notifications during a game.** No bell: the mockup's game page has no header and no menu. A
  challenge still arrives as the design's toast (`ChallengeToast`, mounted app-wide); every other
  notification waits in the header bell, which is back as soon as the player leaves the game page.
- **"You" chip.** Removed: the mockup's strips show name, rating, country chip and colour swatch
  only. The player's strip stays identifiable to assistive tech through its clock ("Your clock"),
  which also follows a flip (F4).
- **Data the mockup shows that the app does not have yet** (data-live track): typed optional
  inputs that render exactly as the mockup once a value is passed, and render nothing otherwise
  (never a placeholder):
  - `GameViewInput.watching?: number | null` → the "N watching" pill;
  - `ConfirmDialogs.ratingRisk?: number | null` → "…and about N rating points…";
  - `ProfileSummary.country?` → the strip's country chip (`SeatView.country`).
- **Re-checked against the mockup, kept as is.** Flip / Draw / Resign grid and the focus column;
  status line; Rematch / New game after the result (`showEnd`); Game info rows; chat: last 5
  lines, 140 characters, quick replies send at once (the mockup's `say()` appends immediately);
  moves card. History navigation (clicking a move, the "Viewing move … Return to live" notice)
  adds no control to the layout and stays. Spectators get the read-only chat, an "A vs B" title
  and a "Spectating" pill. Nothing the mockup shows had been removed, so nothing was restored.

## F-103

**Analysis: the engine readout is kept and rebuilt from the design's label / value rows (A2-4).**

- **Context.** `Analysis.dc.html` shows the engine header (Stockfish 16, note, switch), the
  evaluation bar, the move list and the FEN; it has no engine-on output state. The app showed a
  bespoke readout card (coloured score, "Best", a "d18" tag, the line).
- **Search of the nine mockups for a matching component.** `Game.dc.html` "Game info" has the
  exact pattern for named values: a hairline row, muted label left, JetBrains Mono bold value
  right (Move, Captures, Material, Time control, Your clock). Profile, Leaderboard and Settings
  have stat tiles and setting rows, which fit worse (tiles are for totals, setting rows hold
  controls).
- **Decision.** Keep the readout, rebuilt as those rows: Evaluation (`+0.3`, `M3`), Best move,
  Depth, and Line when the engine sends one. The row is now a shared primitive,
  `components/ui/InfoRow`, used by the game's info card and the analysis panel (tokens only; the
  success/danger score colours went, the design's rows have none). The evaluation bar stays the
  visual of the score.
- **Reset.** The mockup has no Reset button, so the earlier choice stands: the Import tab's
  "Starting Position" preset is the way back to a fresh board.

## F-104

**The remaining deviations that were choices, not data gaps, now follow the mockups (A2-5).**

- **"Mark all read"** is always in the notifications panel's heading row (every mockup shows it);
  with nothing unread it is disabled (`disabled:opacity-50`, the design's disabled treatment)
  instead of disappearing.
- **Online count for guests.** The signed-out header follows `Signin.dc.html` / `Signup.dc.html`
  (no online pill; unchanged). Where a guest sees an online figure (the leaderboard's "Online
  now", a profile's Online badge) it is now real: `PresenceProvider` lets a guest *listen* to the
  public `gambit-online-users` presence channel without tracking itself, after the session is
  known. The old fallback "at least 1" (the viewer) applies only to a signed-in viewer; a guest
  sees the true count, 0 included, and the context default is 0. No new data is exposed: the
  channel is public to the publishable key already.
- **Profile Games row** second line follows `Profile.dc.html` ("Italian Game · 5 min · 34 moves")
  through `gameRowDetail()`, fed by two optional fields on `ProfileGameRow` (`opening`,
  `move_count`) that the data-profile track fills. Without an opening the speed bucket stands in
  ("Blitz · 5 min"), without a count the "N moves" part is left out; no placeholder.
- **Overview friends** show the mockup's three states with its dot colours (Online `success`,
  Away `accent`, Offline `ink-disabled`). "Away" comes from an optional `awayIds` set; presence
  has no away state yet (data-live track), so today a friend is Online or Offline.
- **Settings live preview** marks the selected piece's square and its legal moves in the
  mockup's green (`mark-preview-hint`, `mark-preview-dot`, 34 % dots), via `Board frame="preview"`.
  Game, analysis and offline boards keep the gold selection and dark dots of `Game.dc.html`.
- **"Reset to defaults"** works as in the mockup: one reset for every section. It puts the play
  preferences back to their defaults and unsaved profile edits back to the saved profile, stores
  nothing until Save, and says "Defaults restored." (the profile bar said "Changes discarded.").
- **Data items on the game page** ("3 watching", "about N rating points") have typed optional
  inputs since F-102.

## F-105

**Screens with no mockup reuse the mockups' components and tokens; the legacy theme is deleted (A3).**

- **Rule used.** No new visual language: every screen without a mockup is assembled from a
  pattern that some mockup already has. Logic and copy are unchanged (tests that pinned legacy
  class names now check roles and `aria-pressed` / `aria-checked` instead).
- **Mapping.**
  - Not found (`app/not-found.tsx`, new), error (`app/error.tsx`, new), invite and expired invite:
    the sign-in card (`components/layout/CenteredCard`, which `AuthCard` now wraps unchanged).
    The error page shows nothing of the error and logs nothing (S14).
  - Challenge page: Settings' card with option rows (label left; segmented `Tabs` or the
    `Switch`, now a shared `components/ui/Switch`), the game screen's notice row for
    sent / declined, the primary pill button.
  - Invite details: the "Game info" rows (`InfoRow`, F-103).
  - Offline setup: the lobby's "Play MAVERICK" choices, moved to
    `features/offline/components/MaverickChoices` (+ `features/offline/choices.ts`) and used by both
    the lobby card and `/offline` (the lobby re-exports the choices, so its imports still work).
  - Toasts: the header popover surface that `ChallengeToast` already used, with a coloured left
    rule per type; errors are `role="alert"`, others `role="status"`.
  - Loading: `components/ui/Spinner` (line track, gold arc) and `components/layout/PageSkeleton`
    (card-surface blocks in the page's outline) in a `loading.tsx` for every route that fetches
    data (lobby, leaderboard, profile, game, game review, settings, challenge, join). Both move
    only under `motion-safe`.
  - Game review: already on tokens; its ten classification colours became tokens too
    (`--color-review-*`), values unchanged.
- **Legacy theme deleted.** `--bg-page`, `--bg-surface`, `--bg-elevated`, `--bg-hover`,
  `--accent`, `--accent-hover`, `--text-*`, `--border*`, `--green`, `--red`, the Tailwind names
  that pointed at them (`page`, `elevated`, `hover`, `text-*`, `border-*`, `accent-hover`), the
  legacy `rounded-lg`, `shadow-board`, the 0.5px default border width and the `.btn-press` /
  `.toast-enter` utilities. A test fails if any of them comes back.

## F-106

**Accessibility at parity (A4).**

- **Focus.** One rule in `globals.css` gives every control without its own focus style a 2px
  solid accent outline (offset 2px; inside the square on the board) plus the design's
  `--shadow-focus-ring` halo. The halo alone (gold at 28 %) is under 3:1 on the dark surfaces,
  so the solid outline carries the contrast (accent ≥ 6.3:1 on every surface). Fields keep the
  mockups' own focus (accent border + halo).
- **Reduced motion.** A global `prefers-reduced-motion: reduce` rule stops every animation,
  transition and smooth scroll; components also use `motion-safe:` for spinners, pulses and
  transitions, and a test fails on an unguarded `animate-*` or `transition-[…]` class.
- **Keyboard and names.** The notifications panel was `role="menu"` (as in the mockups) but
  holds a heading, the "Mark all read" button and status / alert messages, which a menu may not
  contain (axe `aria-required-children`). It is now a non-modal `role="dialog"` named
  "Notifications" (the bell says `aria-haspopup="dialog"`), and the notifications themselves stay
  a `role="menu"` list with arrow-key navigation. The settings avatar file input got a name.
- **Contrast (WCAG AA), checked from the tokens** by `__tests__/a11y/contrast.test.ts` (jsdom
  cannot measure rendered colour). Only pairs the mockups themselves fail were changed:

  | Pair (mockup values) | Mockup | Now |
  |---|---|---|
  | `ink-faint` #7C8E83 on `surface` #183026 (chat empty line, move numbers, slider ticks) | 4.06:1 | #87998D, 4.68:1 (also 5.72:1 on `bg-base`) |
  | coordinate `board-dark` #B58863 on `board-light` #F0D9B5 (maple) | 2.29:1 | `on-accent` #10140F, 13.55:1 / 5.90:1 on the dark square |
  | coordinate on green squares | 2.84:1 | `on-accent`, 15.76:1 / 5.55:1 |
  | coordinate on slate squares | 2.06:1 | `on-accent`, 14.38:1 / 6.99:1 |
  | coordinate on walnut squares | 3.69:1 | `on-accent` on light 10.06:1, `ink` on dark 6.00:1 |

  Everything else the screens use passes as designed (e.g. `ink-muted` ≥ 5.89:1,
  `accent` ≥ 6.35:1 on every surface, `on-accent` on `accent` 10.87:1, `success-ink` on
  `success-bg` 7.37:1, field border `line-field` on `bg-base` 3.34:1).
- **Tests.** `jest-axe` (devDependency) runs axe-core on each page's main composition: game
  (player, resign dialog, spectator), analysis, lobby, profile, leaderboard, challenge, invite,
  offline (setup and game), game review, sign-in / sign-up, every settings section, the header
  with notifications open, 404, error, a loading skeleton and the challenge toast. `region` is off
  (pages render without the root layout's landmarks) and `color-contrast` is off (no layout in
  jsdom; covered by the token test).
## F-110

**Home.dc.html is the landing page (`/`); its signed-in and signed-out variants; what the hero claims.**

- **Context.** `design/design/Home.dc.html` is the only mockup of `/`. It is drawn with a signed-in
  header (avatar, bell, "1 online") and yet the hero offers "Create Account". The signed-out header
  exists only in `Signin.dc.html`. The brief asks for real numbers only and for every call to action to
  go to the right place for both kinds of viewer.
- **Decision.**
  - `/` is Home.dc.html, pixel for pixel: intro splash, header, hero, "Why Gambit", footer.
  - Signed out: the header is the Signin.dc.html guest header ("Sign in", "Create account"); the hero
    shows "Play Now" → `/lobby` (the proxy sends a guest to `/login?redirect=%2Flobby`) and "Create
    Account" → `/signup`. Parity is measured against Home.dc.html with Signin's guest header in place.
  - Signed in: the header is the account cluster of Home.dc.html; "Play Now" → `/lobby` with no detour;
    the second hero button becomes **"My Profile"** → `/profile/<username>` (the label of the account
    menu's own item), same style and size. A verified viewer whose profile row cannot be read gets no
    second button rather than a sign-up offer.
  - Footer: Play → `/lobby`, Leaderboard → `/leaderboard`, Analysis → `/analysis`, Offline →
    `/offline` (play the computer offline).
  - Live numbers: the only live number Home.dc.html shows is "N online" in the signed-in header; it
    already comes from Supabase presence (at least 1: the viewer). The guest header shows no number in
    the design, so no new public endpoint is needed.
  - Claims, each kept because it is literally true and drawn: "∞ games available" (no game cap exists),
    "6 time controls" (computed: the 5 lobby presets + Custom; a test fails if that stops being 6) and
    "Free always" (nothing in the app is paid).
- **Why.** A signed-in player offered "Create Account" is a dead end; the closest drawn element is the
  account menu's "My Profile". Everything else follows the mockups as drawn.

## F-111

**Landing performance: no avoidable bytes or work before the first paint.**

- **Context.** Lighthouse (mobile) on the old landing: performance 44, LCP 6.0 s, a console error
  (`401` from `/api/profile/me` for every guest), 235 KB of symbol font, 77 KB of game audio, the
  Supabase client (69 KB gz) and socket.io-client (14 KB gz) in every page's first-load JavaScript,
  and a client `Board` for a static picture.
- **Decision.**
  - The hero board is a Server Component with the mockup's own DOM (grid of 64 cells, pieces at 86%).
  - Root providers load `@supabase/supabase-js` lazily (`lib/supabase/lazyClient.ts`) and
    `SocketProvider` imports socket.io-client only when it opens a socket (NX-18).
  - `ProfileProvider` asks `/api/profile/me` only when the browser holds a session: guests no longer
    get a 401 (which browsers log as a console error).
  - `lib/sounds.ts` creates and preloads the clips on the first sound, not at import.
  - The trail font is Noto Sans Symbols 2 cut to U+265A–265F (2 KB, `next/font/local`, not preloaded;
    OFL text in `frontend/assets/fonts`). The other fonts stay on `next/font/google`, preloaded, with
    the metric-matched fallbacks (`size-adjust`, ascent/descent overrides) that keep CLS at 0.
  - `HoverTrail` builds no cells on touch-only devices (`(hover: hover) and (pointer: fine)`).
  - On `/` a guest does not listen to the presence channel (F-104's guest presence): the guest
    header shows no count, and the realtime socket otherwise logs browser errors when the page is
    left mid-handshake (WebKit) or its CDN cookie is refused (Firefox). Signed-in viewers still join.
- **Measured.** First-load JS of `/`: framework + 21 KB of app code (+1 KB page); the bundle analyzer
  (F-116) shows no Supabase, socket.io or audio. Lighthouse results are in the landing report.
- **Limit.** Lighthouse's default *simulated* throttling (Lantern) counts every async script that
  starts before the observed LCP; with Next.js's own runtime alone (all app code removed) it estimates
  LCP 2.8 s on `next start` (HTTP/1.1, gzip). Under applied throttling of the same mobile profile the
  real LCP is 1.7–1.8 s. CI asserts LCP < 2.0 s under applied throttling and warns under simulation.
- **Rejected.** `experimental.inlineCss` (no measurable gain, and it changes every route);
  re-subsetting the Google fonts (16 KB saved app-wide, glyph coverage at risk).

## F-112

**The landing resolves its viewer on the server and renders its own seeded header.**

- **Context.** The header lives in the root layout and learns the session on the client: the first
  paint shows a placeholder, then the guest buttons or the account cluster. On a phone the signed-in
  cluster wraps to a second row, so the whole page moved down by 54 px after hydration (CLS), and the
  hero could not know which buttons to show.
- **Decision.** `app/page.tsx` calls `getViewer()` (`lib/server/viewer.ts`): verified claims
  (`getVerifiedUserId`, NX-07/NX-10), then the viewer's own profile read as that user (RLS and the
  column grants apply, NX-08), mapped to an allow-listed `ViewerProfile` DTO (NX-04). The result is
  `guest`, `signed-in` or `unknown` (verified but unreadable). `hidesAppHeader('/')` is true; the page
  renders `SeededAppHeader`, the same connected header seeded with that viewer until
  `ProfileProvider` has loaded (`unknown` keeps the placeholder). `/` is therefore rendered per
  request (it reads cookies) and is never cached (NX-11).
- **Cost.** A guest request does no network work (no cookie, no claims); a signed-in one adds one
  profile query to the TTFB.
- **Trade-off.** The landing's header is rendered inside the layout's `<main>`, so it is not a
  `banner` landmark there (and the footer is not `contentinfo`); the navigation keeps its "Main"
  label. Rejected: reading cookies in the root layout (would make every route dynamic).

## F-113

**Intro splash: composited wordmark, Escape, a 44 px hit area for "Replay intro".**

- **Context.** Home.dc.html animates the wordmark's `letter-spacing` from .7em to .3em. That relayouts
  every frame, moves the centred column (Lighthouse counted layout shifts) and, at 64 px, makes
  "GAMBIT" the page's largest text when it fades in at 2.6 s, so Lighthouse reported it as the LCP
  (6.0 s). "Replay intro" is drawn 40 px tall, under the 44 px touch target.
- **Decision.**
  - The wordmark keeps `letter-spacing: .3em`; each letter is an inline-block that starts at
    `translateX((i − n/2)·0.4em)` and slides to 0 with the same easing, delay and duration. In a
    centred line with trailing spacing that is exactly the letter-spacing animation (unit-tested for
    any letter widths), but composited: no relayout, no shift, and each letter is too small to be an
    LCP candidate. The wordmark is one `role="img"` named "GAMBIT".
  - Escape ends the splash, like Skip. It still mounts after hydration, plays once per session
    (sessionStorage) and never under `prefers-reduced-motion`.
  - "Replay intro" stays drawn at 40 px; a `::before` strip 3 px above and below makes the hit area
    44 px without painting anything.
- **Measured.** Splash key frames (0.5–4.6 s) differ from the mockup by ≤ 0.17% at 375 and 1440 px.

## F-114

**Landing metadata: canonical, share images, icons, robots, sitemap and JSON-LD from one site URL.**

- **Decision.**
  - `NEXT_PUBLIC_SITE_URL` (an http(s) origin; else Vercel's production domain; else localhost) feeds
    `metadataBase`, the canonical link, `robots.txt` and `sitemap.xml` (`lib/siteUrl.ts`).
  - `/` sets title, description, canonical `/`, Open Graph and a `summary_large_image` Twitter card.
    `app/opengraph-image.tsx` and `app/twitter-image.tsx` render one 1200×630 card with `next/og`:
    the page background, the logo tile, "Gambit / Chess, perfected." and the gold knight, in Space
    Grotesk and Inter (static subsets committed under `frontend/assets/fonts`, OFL). Colours come
    from `lib/design/brandColors.ts`, which a test keeps equal to the `globals.css` tokens.
  - Icons: `app/icon.tsx` (32 px logo tile), `app/apple-icon.tsx` (180 px, opaque) and
    `app/favicon.ico` built from the same tile.
  - `robots.txt` allows the site and disallows the signed-in, per-user and API routes;
    `sitemap.xml` lists only `/`, `/offline`, `/analysis`, `/signup` and `/login`
    (`lib/seo/publicRoutes.ts`).
  - JSON-LD: a `WebSite` and a free `SoftwareApplication` (GameApplication, Chess, web browser),
    serialised with `<`, `>`, `&`, U+2028 and U+2029 escaped so no value can end the script element.

## F-116

**Bundle analyzer behind `ANALYZE=true` (webpack build only).**

- **Decision.** `@next/bundle-analyzer` is a devDependency; `npm run analyze` runs
  `ANALYZE=true next build --webpack` and writes `.next/analyze/{client,nodejs,edge}.html`.
  `next.config.js` requires the analyzer only when `ANALYZE=true`, so a production install without
  dev dependencies never loads it. Webpack because the analyzer is a webpack plugin; Turbopack's
  `next experimental-analyze` is the alternative.
- **Result for `/`.** Initial chunks: Next/React runtime, 8 KB gz of shared app UI (header, nav,
  icons), 7 KB tailwind-merge, 6 KB layout providers and 1 KB for the page (the splash). No
  Supabase, socket.io, chess.js or audio.

## F-115

**Landing end-to-end tests and the `Landing (Lighthouse)` workflow (not a required check yet).**

- **Decision.**
  - `frontend/playwright.config.ts` with projects chromium, firefox, webkit and iphone (iPhone 13,
    WebKit, touch), against `next start` on port 3203. Tests in `frontend/e2e/landing/`: every call
    to action, the splash (first visit, Skip, Escape, ends by itself, once per session, Replay and its
    44 px hit area, reduced motion), zero console errors/warnings and no hydration mismatch, metadata,
    share images and icons, JSON-LD, robots.txt, sitemap.xml, and an Event-Timing INP check (< 200 ms,
    Chromium). The parity track adds its own Playwright config; the lead reconciles the two.
  - `.github/workflows/landing-lighthouse.yml` ("Landing (Lighthouse)"): a production build, then
    Lighthouse CI (`@lhci/cli` 0.16.1 through npx, no new dependency) three times: mobile simulated
    (`lighthouserc.json`: performance ≥ 0.95, accessibility, best practices and SEO = 1, CLS = 0,
    TBT ≤ 200 ms, no console errors; LCP ≤ 2 s as a warning, see F-111), mobile with applied
    throttling (`lighthouserc.applied.json`: LCP ≤ 2 s, CLS = 0, TBT ≤ 200 ms as errors) and desktop.
    The landing e2e runs on chromium, firefox and webkit.
  - It is **not** a required status check yet: Lighthouse's simulated mobile score varies by a few
    points between runs on shared CI machines. Make it required once it has been stable on `preprod`.
- **Signed-in e2e** needs the test Supabase project (`frontend/.env.test.local`) and is pending; the
  signed-in variant is covered by component tests.
## F-097

**Scripts that write to a database only ever reach the owner's separate TEST Supabase project; the
guard reads the env files and fails closed (SEC-08, NODE-16).**

- **Context.** The parity harness (F-096) needs real signed-in pages and a live game, so it needs a
  database with seeded rows. Local Supabase needs Docker (unavailable here) and production must never
  be touched. The owner provides a TEST project in `frontend/.env.test.local` and `server/.env.test`
  (git-ignored), plus `SUPABASE_TEST_DB_URL` (the Postgres connection string) in `server/.env.test`.
- **Decision.** `scripts/test-db/env.js` is the only loader. `loadTestEnv()` refuses unless: both test
  files exist; the frontend file has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  and `SUPABASE_SECRET_KEY` and the server file `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and
  `SUPABASE_TEST_DB_URL`; both files name the same project; at least one production URL is known
  (`frontend/.env.local`, `server/.env`, or `PRODUCTION_SUPABASE_URL` in CI) and the test project differs
  from it in URL (normalised origin), in secret key, and the DB URL does not contain the production
  project ref. With no production URL to compare against it refuses (fail closed). Messages never
  contain keys or connection strings.
- **Migrations.** `scripts/test-db/migrate.js` runs
  `supabase db push --remote=<SUPABASE_TEST_DB_URL> --include-all --yes`. CLI v3.2.0 still accepts
  `--db-url` but prints a deprecation warning ("removed in v4"); `--remote=<url>` is its documented
  replacement and targets the same database. `--yes` because hosted pushes do not prompt otherwise.
- **Why canonical key names are required.** `next dev` loads `.env.local` (production) too; process
  variables win over it, so the test file must override all three Supabase variables by their canonical
  names, or a production key could leak in through a legacy fallback name.
- **Tests.** `scripts/test-db/env.test.js` (`node --test`, in the Server job's script self-tests):
  refuses missing files, a missing DB URL, the production URL in any spelling, a production key, a DB URL
  naming the production ref, mismatched projects and an unknown production URL; never prints a secret.

## F-098

**The TEST project is seeded through the Supabase admin API with fixed ids and ON CONFLICT DO NOTHING;
the harness's live game is a real private-invite game played on a local game server.**

- **Seed (`scripts/test-db/seed.js`, data in `seed-data.js`).** Six accounts (`parity_white`,
  `parity_black`, `parity_viewer`, `parity_rival_1..3`) on the RFC 2606 domain `gambit-parity.test`, with
  passwords from `crypto.randomBytes(24)` stored only in the git-ignored `frontend/e2e/.auth/accounts.json`
  (mode 600). Users are created with `auth.admin.createUser` (email confirmed) or, when they exist, get
  their password reset to the stored one, so CI (fresh file each run) and local runs both work. Profiles
  (ratings 1199-1611, counters computed from the seeded games), ten completed rated games with real
  chess.js move rows, PGN and final FEN, friendships (accepted and pending) and notifications (read and
  unread) use fixed `7a1e…` UUIDs or natural keys and `upsert(..., { ignoreDuplicates: true })`.
  Re-running changes nothing, and nothing needs UPDATE (service_role has none on `profiles`,
  migration 20261114200000). `rated_at` is set so the rating worker never re-rates seeded games.
- **Why the private-invite flow for the live game.** Matchmaking pairs whoever is queued, so a parallel
  player could be paired instead; an invite is addressed by token. White creates a rated 3+0 game as
  white with the lobby's own call (`POST /api/games/private/create`), black opens `/join/<token>` and
  presses "Accept & Play" (the game server's join), then both play 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 by
  clicking squares: the mockup's position, so only clocks, names and ratings need masks. After the
  capture black resigns, so each width starts from no active game.
- **Stack (`scripts/test-db/stack.js`).** A throwaway `redis-server` (port 6390, no persistence) and
  `server/server.js` on port 3202 with `server/.env.test` on top of the environment, CORS for the
  harness's web port, run from an empty temp directory so dotenv never loads the production
  `server/.env`. Playwright starts it as a webServer only when the guard (F-097) accepts the env files.
- **Tests.** `seed-data.test.js` (counters agree with games, winner matches result, mating lines are
  wins for the mating side, UUIDs unique and valid, reserved domain), `stack.test.js` (test values and
  local ports override the inherited environment).

## F-096

**A committed visual parity harness: Playwright (Chromium) screenshots of each app page and its
mockup at 375, 768, 1024, 1440 and 1920 px, diffed with pixelmatch; target at most 0.5 %.**

- **Context.** The redesign must match `design/design/*.dc.html` at five widths. Until now parity was
  checked by eye from headless-Chrome screenshots. The owner asked for a repeatable, committed check.
- **Options.** (a) Playwright's own `toHaveScreenshot`: compares against committed baselines of the
  *same* page, not against a second page, and its threshold is per-test pixel counts. (b) A bespoke
  Puppeteer script: no test runner, fixtures, web-server management or projects. (c) `@playwright/test`
  driving both pages, with `pixelmatch` + `pngjs` for the comparison. Chosen: (c). Playwright gives
  projects (one per width), `webServer` (next dev, and the game stack of F-098), storageState for signed-
  in pages, multi-context fixtures for a two-player game and built-in screenshot masks; pixelmatch gives
  an anti-aliasing-aware count and a diff image. Versions pinned exactly (`@playwright/test` 1.64.1,
  `pixelmatch` 8.0.0, `pngjs` 7.0.0, `@types/pngjs` 6.0.5): all older than two weeks; 1.65.x was not.
- **Comparison.** Full-page screenshots at device scale 1, `reducedMotion: reduce` (the mockups and the
  app both switch motion off, and the splash is not shown), animations disabled, caret hidden, the
  Next.js dev overlay hidden. Different sizes are padded onto one canvas with a colour that always
  differs, so a height or width mismatch counts. pixelmatch threshold 0.1 (its default). Each result
  lists the three 160 px grid cells with the highest share of differing pixels ("worst regions").
- **Masks.** Data-driven regions are painted `#FF00FF` on both sides by Playwright's `mask`. A mask is
  one selector per side; where the app and the mockup share accessible names, text or structure (the
  header's "Account menu, …" button, "N online", "Welcome back, …", the "Live games" list, clocks,
  "@handle", the rankings rows) one Playwright selector serves both, so no app component needed a
  `data-parity-mask` attribute; `appMaskSelector()` falls back to `[data-parity-mask="<key>"]` for a
  region with no such hook. A selector that matches nothing is reported, not fatal. Masks cover only
  the data, so the layout around them still counts; exceptions are documented in `config/pages.ts`
  (Home signed out masks the header, because Home.dc.html draws the signed-in header; the Profile
  Games/Stats/Friends tabs compare only the panels' frames, because everything inside is data).
- **States.** Each page has a default state plus scenario steps (click) for dialogs, menus, panels,
  focus mode and every Profile and Settings tab. Header menus are captured once, on the lobby.
- **Output.** `PARITY_OUT_DIR` (default `<repo>/design`, which is untracked by the owner's choice):
  `PARITY.md` (page × state × width table, failures worst first with diff image paths and worst
  regions, mask misses, pending reasons) and `parity/` (app, mockup and diff PNGs, one JSON per case).
  CI points it at a workspace folder and uploads it (F-099). `PARITY_MOCKUP_DIR` locates the mockups.
- **Without the TEST project** (F-097) only the signed-out pages run; signed-in cases still capture
  the mockup and are reported as "pending". One worker: the seeded accounts play one game at a time.
- **Tests.** Jest: `__tests__/e2e/parityCanvas.test.ts` (padding, percentages, worst regions),
  `parityReport.test.ts` (PARITY.md), `parityPages.test.ts` (page list, tabs, roles, masks).

## F-099

**`Parity (visual)` runs in CI only on demand (`workflow_dispatch`, or a PR labelled `parity`) and is
not a required check.**

- **Context.** A full run starts next dev, the game server and Redis, migrates and seeds the TEST
  project and takes ~100 screenshot pairs: minutes of runner time, and it writes to a shared TEST
  database. Visual parity is also a moving target while the redesign tracks land.
- **Decision.** `.github/workflows/parity.yml`, job `Parity (visual)`: one run at a time
  (`concurrency: parity`, the accounts play one game at a time); writes `frontend/.env.test.local` and
  `server/.env.test` from secrets with `umask 077`; installs Chromium, Redis and Supabase CLI 3.2.0;
  runs `test-db:migrate`, `test-db:seed` and `test:parity` with `PARITY_OUT_DIR=parity-report`; uploads
  `PARITY.md`, the PNGs and the per-case JSON as the `parity-report` artifact (14 days) even on failure.
  Not added to branch protection.
- **Secrets.** `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_SUPABASE_SECRET_KEY`,
  `TEST_SUPABASE_DB_URL` (the TEST project), `PRODUCTION_SUPABASE_URL` (so the guard of F-097 can refuse
  production; it fails closed without it) and `PARITY_MOCKUPS_URL` (a `.tar.gz` whose single top folder
  holds `design/design`, because `design/` is not in the repository). Pull requests from forks get no
  secrets, so the job cannot run there.


## F-120

**Rated games store both players' ratings before and after, written only by `apply_game_result`
(B1 item 1; SEC-04, NODE-16, NX-07).**

- **Context.** The profile design shows a rating history chart, a rating change per game and a
  "best win" (opponent rating at the time). The database kept only the current rating per pool.
- **Options.** (a) Columns written by the finalizer from the values the rating service computed;
  (b) a separate `rating_history` table; (c) columns written inside `apply_game_result`.
- **Decision.** (c). Migration `20261118100000_game_rating_snapshots.sql` adds
  `games.rating_category` (`bullet|blitz|rapid|classical`, CHECK) and
  `games.{white,black}_rating_{before,after}` (`numeric(7,2)`, like the profile columns). The
  function, still security definer with the same signature and compare-and-set, fills them in the
  transaction that writes the profiles: "before" is the stored value the compare-and-set just
  verified, "after" the value written. `already_applied` and `stale` calls write nothing.
- **Why.** One writer, one transaction: a snapshot can never disagree with the profile, and the
  idempotency (`rated_at`) already covers it. The game server needs no change. A history table
  would duplicate what one game row can carry.
- **Privileges.** `anon`/`authenticated` lose INSERT/UPDATE/DELETE/TRUNCATE on `games` (no policy
  ever allowed a write). `service_role` loses table-level INSERT/UPDATE and gets them back per
  column on every existing column except `rated_at`, `rating_category` and the four snapshots. A
  later migration that adds a column the server writes must grant it to `service_role`.
- **Old games.** Glicko-2 depends on each player's RD and volatility at that moment, which were
  never stored, so old games stay NULL. The UI shows no change for them and the rating chart says
  history starts with the first game rated after this migration.
- **Rollout.** Migration first, then the web app (it only reads the columns). Rollback:
  `GRANT INSERT, UPDATE ON TABLE public.games TO service_role;` and re-create the function from
  `20261113100000_rating_atomic.sql`. pgTAP `060_game_rating_snapshots.test.sql`.

## F-121

**The profile's rating chart is drawn from the stored snapshots; Peak/Low come from them too
(B1 item 2; supersedes F-082).**

- **Context.** "Rating over time" (Profile.dc.html) needs a series per pool. F-082 read
  `profiles.peak_<pool>`, a column no migration ever created, so Peak never showed.
- **Decision.** `GET /api/profile/[username]/stats` returns `ratingHistory` per pool, built in
  `lib/server/ratingHistory.ts` from the player's finished games: the rating before the first game
  with a snapshot (F-120), then the rating after each one, ordered by `ended_at`. The page draws it
  with the mockup's geometry (`features/profile/ratingChart.ts`): "Peak · Low · ±change over N
  games", where N is the number of rated games (the mockup counted points). `peakRating` and the
  `peak_*` reads are removed.
- **Empty pool.** Without a recorded game the card keeps the grid and says that history is recorded
  for rated games from now on and earlier games have none (they cannot be recomputed, F-120).
- **Cost.** No extra query: the stats route already reads the player's finished games; it now also
  selects the snapshot columns.

## F-122

**"Best win" is the highest opponent rating at the time of a win, per pool, from the snapshots
(B1 item 3).**

- **Decision.** `lib/server/gameFacts.ts` reads the player's won games that carry a rating snapshot
  (F-120) and keeps, per pool, the opponent's rating *before* the game. The stats route returns
  `bestWins` per pool and `facts.bestWin` (the best over all pools), shown as the "Best win · vs N"
  tile in the mockup's order. The opponent's current rating is not used: it says nothing about the
  game, and it changes after it.
- **Old games.** Without a snapshot the opponent's rating at the time is unknown, so those wins are
  not candidates; the tile is left out until a recorded win exists.

## F-123

**Openings are named by a small built-in ECO table, server-side, from the stored moves; `moves` gets
an index and loses its browser write privileges (B1 item 4).**

- **Context.** The profile shows each game's opening and an "Openings" table (games, win rate,
  average accuracy). Games store no PGN (`games.pgn` is never written); the game server stores one
  `moves` row per ply with the SAN.
- **Options.** (a) an ECO dependency (e.g. a full 3,000-line database); (b) classify in the game
  server at finalization and store the name; (c) a small table plus a pure classifier, run in
  `lib/server` on the stored moves.
- **Decision.** (c). `lib/chess/openings.data.ts` lists ~90 common lines (ECO, family, name, SAN);
  `lib/chess/eco.ts` picks the longest line the game follows (check marks ignored) and needs only the
  first `MAX_BOOK_PLIES` (11) plies. `lib/server/openings.ts` reads those plies for the requested games
  (`moves.game_id IN (…) AND move_number <= 11`, chunked to stay under PostgREST's 1,000-row cap) and
  builds the table: most played families first, at most five rows, the rest counted in "Other" (also
  used for lines outside the table). A failed read gives `openings: null` and the card is left out
  rather than showing a partial table. The games route adds each game's family as `opening`.
- **Why.** No new runtime dependency; works for every game already played (moves exist for all of
  them, unlike a column written at finalization); the table is data and is tested move by move against
  chess.js, so a typo cannot ship.
- **Database.** Migration `20261118100100_moves_book_index.sql`: `idx_moves_game_ply (game_id,
  move_number)` for that read, and `anon`/`authenticated` lose INSERT/UPDATE/DELETE/TRUNCATE on `moves`
  (no policy ever allowed a write; this keeps the openings server-written even if one were added).
  pgTAP `061_moves_book_index.test.sql`.
- **Limits.** Families are coarse by design (the mockup groups by family). Transpositions reach the
  line they end in only if the move order matches a row.

## F-124

**How a game ended is stored as a code with the result; game length is read from the final FEN
(B1 item 5).**

- **End reason.** Migration `20261118100200_game_end_reason.sql` adds `games.end_reason` with a CHECK
  on the server's verdict codes (`checkmate`, `stalemate`, `insufficient_material`,
  `threefold_repetition`, `fifty_move_rule`, `resignation`, `timeout`, `abandonment`, `aborted`).
  `server/src/domain/adjudication.js` maps each `REASON` to its code (`endReasonCode`, null for
  anything else, never free text) and the finalizer writes it in the same guarded `finishIfActive`
  update as the result, so the outbox re-drive (F-066) replays it too. The web app's
  stale-game cleanup writes `abandonment`. `service_role` gets column INSERT/UPDATE on it (F-120 made
  `games` writes column by column); the browser roles get nothing.
- **Old games.** Backfilled only where certain (`status = 'aborted'` → `aborted`, `result =
  'abandoned'` → `abandonment`); the rest stay NULL and the "How games end" card shows them as
  "Not recorded" (a row that appears only when there are any). Aborted games are not counted, like
  everywhere else on the profile (F12).
- **Rows.** The card groups codes as the mockup does: Checkmate, Resignation, On time, Stalemate or
  draw (stalemate, insufficient material, threefold, fifty-move), Abandoned.
- **Game length.** No new column: the number of moves is read from `final_fen` (or `fen` for rows
  written before `final_fen`), counted like a score sheet (`lib/chess/fen.ts`). The stats route adds
  "Average game length" and "Fastest win"; the games route returns `move_count` per game instead of the
  positions.
- **Rollout.** Migration, then the game server and web app. pgTAP `062_game_end_reason.test.sql`.

## F-125

**"All" ranks every player by their best pool with at least one rated game; a SQL function gives any
player's rank; friends carry every pool's rating (B1 item 6).**

- **Context.** The "All" tab ranked by the rapid rating, a player outside the top 50 had no rank, and
  `/api/friends` returned the rapid rating only, so the lobby showed it whatever time control was picked.
- **Options for "All".** (a) the highest rating across pools; (b) a games-weighted mean; (c) (a) with a
  minimum number of rated games per pool.
- **Decision: (c) with a threshold of 1.** `profiles.rating_all` is a stored generated column: the
  greatest rating among the pools where `rated_games_<pool> >= 1`, NULL before any rated game.
  Without the threshold an untouched pool's 1200 default would count (a 1,050 rapid player would rank
  as 1,200). A higher threshold would hide most players of a small community; Glicko-2's deviation
  already damps the first games. A weighted mean was rejected because it mixes pools that are not
  comparable and changes when a player tries a new pool. The rule's constant also lives in
  `lib/chess/ratingPools.ts` (`MIN_RATED_GAMES_FOR_ALL`), which names the pool the rating comes from.
- **Counters.** `profiles.rated_games_{bullet,blitz,rapid,classical}` are incremented only by
  `apply_game_result` (same signature) when it rates a game; backfilled from finished, applied, rated
  games with the pool read from `time_control` exactly like the server's model. No role can write them
  directly (the browser roles have no column grant; `service_role` has no UPDATE on profiles, F-086).
- **Rank.** `public.leaderboard_rank(profile, board)` (STABLE, security invoker, service-role only):
  1 + players with a higher rating, + players with the same rating and an earlier username, the
  order every list uses (`rating desc, username asc`, NULLs left out). Both counts are range scans on
  new `(rating, username)` indexes, one per board (partial on `rating_all IS NOT NULL`).
  `GET /api/leaderboard/me?field=` returns the verified user's `{ rank, rating, pool }`; the standing
  card prefers the row's position when the viewer is in the top 50.
- **API.** `GET /api/leaderboard` defaults to `rating_all`, leaves out players without a rating on the
  board, and counts only those for `X-Total-Count`. `GET /api/friends` returns all four ratings; the
  lobby's friend list shows the one of the selected time control's pool.
- **Database.** Migration `20261118100300_leaderboard_ranking.sql`, pgTAP
  `063_leaderboard_ranking.test.sql`. Rollout: migration, then the web app.

## F-126

**The board's country chip is a two-letter code derived from `profiles.country` (B1 item 7).**

- **Context.** Game.dc.html shows a mono "IN" chip next to each player's rating; the game API did not
  return the country, and `profiles.country` is free text ("India"), edited in Settings.
- **Decision.** `GET /api/games/[id]` embeds `country` for both players (allow-listed in the player
  DTO), and `lib/chess/countryCode` turns it into the chip: a two-letter value is upper-cased, a few
  common aliases are mapped (USA, UK, …), and an English country name is looked up in a table built
  once from `Intl.DisplayNames` (current ISO codes only: DD/UK/YU-style replaced codes are skipped,
  so "Germany" is DE and "United Kingdom" GB). Unknown text gives no chip rather than a guess.
- **Why not store a code.** Changing the column to ISO codes would need a data migration of free text
  and a picker in Settings; the derived chip needs neither and the profile keeps showing the full name
  (its hero chip, as before).

## F-127

**The public-profile fields the design shows are real columns, validated twice and writable only by
their owner (B1 item 8).**

- **Fields.** Profile.dc.html and Settings.dc.html show a city, a website, a favourite opening and
  player, pronouns, a playing style and an experience level. Migration
  `20261118100400_profile_extra_fields.sql` adds them as nullable columns with CHECK constraints:
  city 1–60, website `https://` + host, no whitespace, ≤ 200, favourite opening 1–80, favourite player
  1–60, pronouns `he/him|she/her|they/them`, playing style `aggressive|positional|tactical|balanced`,
  experience `beginner|improving|club|tournament` (ids stored, labels in `lib/profile/fields.ts`).
  An empty string is refused: "not set" is NULL.
- **Validation at the API.** `schemas.profilePatch` (zod) applies the same limits and lists from
  `lib/profile/fields.ts`; the website must parse as a URL with the `https:` protocol. A bad value is a
  400 and nothing is written; the CHECKs back it up for any other writer.
- **Privileges (F-017/F-086 pattern).** `authenticated` gets UPDATE on exactly these seven columns,
  limited to its own row by the `profiles_update` policy; `PATCH /api/profile/me` writes them through
  the caller's session client. `01_profiles_rls` now pins the exact set of eleven user-writable columns.
- **Display.** Profile hero: "@user · pronouns" and the chips "Country, City", favourite opening,
  playing style. About card: the mockup's six facts ("Not set" when empty) plus the website as a
  `rel="nofollow noopener noreferrer ugc"` link, only when it is a valid https URL. The About card no
  longer repeats games/record/win rate (the hero and the Stats tab show them). Settings: the mockup's
  text fields, then the bio, then segmented choices for pronouns, playing style and experience; the
  live preview shows the same chips and pronouns.
- **Not done.** The design's visibility toggles (show country, rating history, recent games, friends)
  are privacy settings, not profile fields; they stay out until they are enforced server-side.
- pgTAP `064_profile_extra_fields.test.sql`.

## F-160

**The profile's "N in a row" and "Top N" achievements come from real data (stacking follow-up a).**

- **Context.** Profile.dc.html's Achievements card shows four badges: First win (♞), "4 in a row" /
  "Best win streak" (♛), "30 games" / "Played 30 games" (♜) and "Top 15" / "Blitz leaderboard" (♚).
  B1 shipped First win and the games milestone, plus a "N wins" milestone the mockup does not have,
  because the streak and the rank were not on the Overview.
- **Decision.** "N in a row" is the longest win streak the stats route already computes from the
  finished games (`facts.longestWinStreak`, oldest first, aborted games skipped); it is earned from 2
  (a single win is "First win"). "Top N" is the profile's place on the board of its best pool: the
  pool its "All" rating comes from (`allRatingPool`, F-125), ranked by `public.leaderboard_rank`
  through the service-role client; the stats route returns it as `standing: { pool, rank }` (null
  without a rated game, without a rank, or when the read fails). It is earned while the place is on
  the leaderboard's visible list (rank ≤ 50). The "N wins" badge is dropped: it is not in the design.
- **Loading.** The Overview now fetches the stats (once per profile, shared with the Stats tab), so
  the two stats-derived badges appear when that read returns; a failed read leaves them out (the
  Stats tab still shows its error and Retry).
- **Not a client value.** The rank is read on the server from the database for the profile in the
  URL; nothing the browser sends feeds it (NODE-10).
- Tests: `model.test.ts` (badges, thresholds), `api/profile.test.ts` (standing from
  `leaderboard_rank` on the best pool; null cases), `ProfilePage.test.tsx` (Overview shows them).

## F-130

**Spectator counts live in Redis with a heartbeat; the lobby reads them over its socket (LIVE-1).**

- **Context.** Game.dc.html shows "3 watching" under the title and Main.dc.html shows "N watching" on every
  live game. `games.spectator_count` was never written, so the redesign left both unwired. With several
  replicas (F-059) a count kept in process memory would show each replica's share only.
- **Store.** Per game a sorted set `{spec}:game:<id>`, member `<userId>:<socketId>`, score = the time the
  member lapses; plus `{spec}:games`, the games that may have spectators. Four Lua scripts (join, leave,
  prune, refresh) so a join, a leave and a prune never interleave. The count is the number of distinct
  viewers (two tabs count once); players are never members.
- **Crash safety: heartbeat, not a per-key TTL.** Each instance remembers only its own watching sockets and
  moves their scores forward every 20 s (`SPECTATOR_HEARTBEAT_MS`); a member not refreshed for 60 s
  (`SPECTATOR_TTL_MS`) has lapsed. The same heartbeat prunes every listed game and announces any drop, so a
  crashed replica's viewers disappear within ~80 s without any replica knowing which one died. A live
  watcher pruned during a long pause is put back by its own heartbeat. The set key itself expires after two
  TTLs of silence.
- **Protocol.** A non-player `join_game` (or `spectate_game`) on an active game adds the socket;
  `game_state_sync` carries `spectators`; every change is broadcast as `spectators_changed { game_id, count }`
  to `game_<id>`, which the Socket.IO Redis adapter delivers on every replica. New client events:
  `leave_game` (the game page unmounts; it only affects a watching socket, never a player's links or rooms)
  and `spectator_counts { game_ids ≤ 20 }`, acked `{ ok, counts }`. A disconnect stops every watch.
- **Lobby: read over the socket, not in `/api/games/live`.** Options: (a) the Next route calls a new
  authenticated game-server endpoint (needs a server-side game-server URL, a shared secret or the user's
  access token, timeouts, and a second service on the lobby's critical path); (b) the Next route reads
  Redis (the web app only has Upstash REST for rate limits, F-046, not the game server's Redis); (c) the
  browser, which already holds an authenticated socket to the game server, asks for the counts of the
  games it was just given. (c) adds no secret, no env var and no server-to-server call, and a failure only
  hides the count. Chosen: (c). `/api/games/live` is unchanged; `useLiveGames` merges the counts.
- **Failure policy.** The count is cosmetic: a failed count is logged and the board still loads (an
  exception to F-042's "errors propagate", which is about game state). A failed lobby read shows no count;
  nothing is ever made up.
- **Not done.** `games.spectator_count` stays unused (not dropped: other readers may exist). Counts for a
  private game can be read by anyone who knows its UUID; the number is not sensitive and ids are not
  guessable.
- **Proof.** `domain/spectators.test.js`; `repositories/spectators.contract.test.js` (Redis mock and real
  Redis: shared add, leave, lapse and prune, refresh never resurrects); `services/spectatorService.test.js`
  (two services over one store: shared count, second tab, crashed instance, re-add after a pause);
  `integration/spectatorsTwoInstances.test.js` (two full instances over one real Redis: viewers on both,
  players see every change, a killed instance's viewer is pruned by the survivor); socket, schema and
  frontend tests.

## F-131

**Friend "Away": each tab reports idleness in its presence payload (LIVE-2).**

- **Context.** Profile.dc.html and Main.dc.html list friends as Online (green), Away (amber) or Offline
  (grey); presence (F-080) only knew present or not.
- **Decision.** The existing Supabase presence channel (`gambit-online-users`, keyed by profile id)
  carries a `status` in each tab's payload: `online`, or `away` after `AWAY_AFTER_MS` (5 minutes) with no
  pointer, key, wheel or touch input. A hidden tab gets no input, so it goes away on the same timer;
  becoming visible counts as input. A change re-tracks the payload on the open channel (no re-subscribe).
  A user is Away only when every tab says so; one active tab is Online; a tab of an older client without
  a status counts as Online. `PresenceProvider` exposes `awayUserIds` next to `onlineUserIds` (still every
  present user, so the online counts do not change).
- **Trust.** Idleness is the client's own report about itself and only changes a label; nothing is
  authorised by it (identity is still the presence key the provider tracks for the signed-in profile).
- **UI.** Lobby: Online, then Away, then Offline; Away friends can still be challenged (Main.dc.html
  enables Challenge for every status but Offline). Profile Overview: dot and label per status.
- **Not done.** The live game seat's "online" flag keeps using presence only (the design has no Away there).
- **Proof.** `lib/presence/presenceStatus.test.ts`, `components/useIdleStatus.test.tsx`,
  `characterization/PresenceProvider.test.tsx` (re-track after idle and on input), lobby and profile
  page tests.

## F-132

**The lobby's rating range is the matchmaker's own window, pushed when it widens (LIVE-3).**

- **Context.** Main.dc.html shows "rating range 925 to 1125" while searching; the redesign left it out
  because nothing computed it. It must be the range the matchmaker would really use, not a guess.
- **Decision.** A pure `searchWindow(entry, waitedSec)` in `domain/matchmaking/pairing.js`, built from the
  same constants `isRatingCompatible` uses: an established player accepts rating ± `getSearchRadius(wait)`
  (floored at 0); once the radius is unlimited the window is open (`{ min: null, max: null }`, shown as
  "any rating"); a provisional player accepts established opponents in the provisional band (800 to 1400).
  The server sends it in `queue_joined.search_window`, and the instance that queued the player emits
  `search_window` to that socket on its 1 s pass whenever it changes (a handful of times per search, as
  the radius steps up). The client never computes it: no copy of the rules in the browser.
- **Honest limits (documented, not hidden).** The window is the player's own side of the rule: an opponent
  who has waited longer may accept them from further away, and a provisional player also meets any other
  provisional player. The text says what this player accepts, which is what the mockup's line means.
- **Multi-instance.** Each instance only tells the players it queued (`local`); the queue entry, and so
  `joined_at` and the rating, are the ones in Redis. A player re-queued on another instance after a
  reconnect gets a fresh `queue_joined` from it.
- **Proof.** `domain/pairing.test.js` (every radius step, floor, provisional, agreement with
  `isRatingCompatible`), `services/matchmakingService.test.js` (sent once per step, to the right socket,
  stops after leaving), lobby hook and page tests. `queue_joined` expectations gained the field.

## F-133

**The resign dialog's "about N rating points" is a socket ack from the real Glicko-2 service (LIVE-4).**

- **Context.** Game.dc.html's resign dialog says "You will lose this game and about 7 rating points." The
  redesign said only "and rating points" because no figure was computed anywhere.
- **Decision.** A socket event `rating_estimate { game_id }`, acked `{ ok, rated: false }` or
  `{ ok, rated: true, points }`. The game server reads the live game from Redis, refuses anyone who is not
  a player of an active game (`playerRejection`: `not_a_player`, `game_not_active`, `game_not_found`), and
  for a rated game runs `ratingService.estimate`: the same `findPair` + `computeRatings` (Glicko-2, ±50
  cap, floor 100) that `processGameEnd` applies, from the profiles as stored, with the opponent winning.
  Nothing is written. Missing profiles answer `estimate_unavailable`, never a guess. The asking player is
  the connection's verified user; a user id in the payload is stripped by the schema.
- **Why a socket ack, not an HTTP route.** The game state (who plays, whether it is rated, the time
  control) lives in the game server's Redis; the web app would have to re-derive it from the database row.
- **Client.** `useResignEstimate` asks each time the dialog opens for a player. Text: the figure when it
  has arrived ("about 1 rating point" in the singular); "and rating points" while it is on its way or if
  the server could not say; "You will lose this game." for an unrated game (by the game row, or by the
  server's `rated: false`). The mockup has no separate unrated wording; this keeps the redesign's.
- **Rate limit.** The general `socketEvent` rule (60 per 10 s); one ask per dialog opening.
- **Proof.** `services/ratingService.test.js` (estimate equals what `processGameEnd` then applies, nothing
  written), `services/ratingEstimateService.test.js` (players only, unrated, missing profiles, colour),
  schema and handler tests, `useResignEstimate.test.ts`, `ConfirmDialogs` and game page tests.

## F-134

**`/analysis?game=<id>`: a finished game's moves and stored review; private games for players only (LIVE-5).**

- **Context.** The analysis page could not open a game ("analysis accuracies (no game id)"). The engine
  stores `white_accuracy`, `black_accuracy` and per-move classifications on the `games` row after a game
  (F-049); `games.pgn` is never written.
- **Route.** `GET /api/games/[id]/analysis` (NX-07 order): `requireUser`, the id must be a UUID (else 404,
  nothing read), then `lib/server/gameAnalysis.loadGameAnalysis` on the admin client:
  - visibility: a player always; anyone else only when the game has no `game_invites` row (a private
    game, F-018). A private game is answered 404 to a non-player, so its existence is not revealed; a
    failing invite check answers 500 (fail closed);
  - only `completed` games: a game in play is 409, so the page cannot be used for engine help mid-game;
  - moves: from the stored review when there is one (complete: the engine reviewed the server's own move
    log), else from the `moves` table ordered by `move_number`; returned as PGN movetext;
  - DTO allow-list: `id`, `pgn`, and per side `name`, `accuracy`, and the reviewed plies'
    `ply/san/classification/accuracy`. No ids, tokens or other columns (NX-04).
- **Page.** `app/analysis/page.tsx` passes its `searchParams` to a client `AnalysisRoute`, which reads a
  single `game` value; `useGameAnalysis` fetches it, puts its moves on the board (cursor on the last move,
  every existing navigation works) and the Analysis tab shows a "Game review" block above the engine:
  each side's name, accuracy and classification counts, or "not reviewed yet".
- **Design note.** Analysis.dc.html has no accuracy block (its board is always a free board). The block is
  built only from that page's own vocabulary (panel heading like "Stockfish 16", the FEN/engine well
  surface, mono figures in the accent colour) and appears only when a game is opened, so the free-board
  page is pixel-identical to before.
- **Not done.** Nothing in the app links to `/analysis?game=<id>` yet (the result page keeps its own
  review); adding links is a UI decision for the page owners.
- **Proof.** `api/gameAnalysis.test.ts` (401, malformed id, public reviewed and unreviewed games, private
  game for a stranger and for a player, fail-closed invite check, game in play, not found, DB error,
  DTO shape) and `features/analysis/gameReview.test.tsx` (moves on the board, accuracies, error, no fetch
  without `?game=`).

## F-161

**Friends' "Away" comes from presence everywhere a friend's status is shown (stacking follow-up b).**

- **Context.** Parity fixes (F-104) gave the profile Overview's Friends card an optional `awayIds` prop
  and a `friendStatus(id, onlineIds, awayIds?)` helper, left empty until presence could tell idleness.
  B2 (F-131) made every tab report `online`/`away` and PresenceProvider expose `awayUserIds`, and wired
  the lobby friend list and the Overview card through `presenceStatusOf(id, { present, away })`.
- **Decision.** When B2 was stacked on the parity fixes the two met in the same files. The stack keeps
  B2's single model (PresenceProvider sets → `presenceStatusOf` → `PRESENCE_LABELS`) and joins it with
  the parity fixes' guest presence (a signed-out viewer listens to the channel without joining it, so
  `onlineCount` may be 0 for a guest, F-104). The F-104 slot is therefore fed: the Overview card takes
  the presence sets, and the now-unused profile `friendStatus` helper is removed; its cases move to the
  presence tests unchanged.
- **Where a status shows.** Lobby friend list (Online · Away · Offline, Away challengeable) and the
  profile Overview's Friends card (green, amber, grey dot). The profile Friends tab shows names and
  ratings only (Profile.dc.html), and the hero's "Online" pill marks any present user, away or not
  (the mockup has no away hero state).
- Tests: `ProfilePage.test.tsx` ("the Overview friends card shows Online, Away and Offline"),
  `OverviewFriends.test.tsx` and `lobbyModel.test.ts` (presence sets instead of id sets),
  `presenceStatus.test.ts` (the former `friendStatus` cases).

## F-162

**Finished games link to the analysis board (stacking follow-up c).**

- **Context.** B2 made `/analysis?game=<id>` open a finished game with its stored review (F-134) but
  left it unlinked. Profile.dc.html's Games rows have a "Review" button whose link is
  `Analysis.dc.html`; the app sent it to `/game/<id>` (the live game page, which for a finished game
  redirects to the result review).
- **Decision.** `features/analysis/links.analysisGameHref(id)` builds `/analysis?game=<id>` (id
  URI-encoded, F12). The profile Games row's Review uses it for a `completed` game; an aborted game
  (no moves to analyse; the analysis route answers 409 for anything not completed) keeps `/game/<id>`.
  The result page (no mockup; inferred from Game.dc.html) gets an outline "Open in analysis" button
  above "Back to lobby", from the same button vocabulary. Game.dc.html's game-over card has only
  Rematch and New game, so the game page gets no new link. The Overview's Recent games rows have no
  Review affordance in the mockup and stay as they are.
- Tests: `ProfilePage.test.tsx` (Review → `/analysis?game=g-row`, was `/game/g-row`; aborted row keeps
  `/game/<id>`), `GameResultPage.test.tsx` ("Open in analysis"), `features/analysis/links.test.ts`.

## F-140

**Preferences live in `public.user_preferences`; the browser copy is uploaded once.** (Track B3,
item 1; SEC-03, SEC-08, NX-07.)

- **Context.** Settings.dc.html shows play preferences (Board & pieces, Gameplay), Notifications,
  Privacy and the Account switches. The play preferences lived only in localStorage behind the
  `SettingsStore` port; the rest had no storage at all.
- **Options.** (a) columns on `profiles` (world-readable; would need column-level SELECT revokes on a
  table everyone reads); (b) one JSON blob per user; (c) a table keyed by user id with typed
  columns for what servers enforce and one `play` JSON object for the client-only board settings.
- **Decision.** (c), migration `20261118300000_user_preferences.sql`. RLS on; policies select /
  insert / update own row only (`(select auth.uid()) = user_id`), no DELETE policy; `authenticated`
  gets SELECT, INSERT and UPDATE on the preference columns only (never `user_id` on UPDATE, never the
  timestamps); `service_role` gets SELECT only (the game server and the web app's privacy filters
  read, nobody but the owner writes). `challenge_policy` is a CHECK-ed enum; `play` must be an object
  of at most 4 KB and is normalised with `parseSettings` before it is stored. pgTAP:
  `supabase/tests/080_user_preferences.test.sql` (25 assertions).
- **Writes** go through `PATCH /api/settings` on the caller's session client (as the profile edits
  do, F-086): UPDATE first, INSERT when there is no row, one retry of the UPDATE when a concurrent
  first save wins the INSERT. Not an upsert: PostgREST's `DO UPDATE` would need UPDATE on `user_id`.
- **Client.** The `SettingsStore` port is kept; `load()` may now return a promise and `save()`
  rejects on failure. `createAccountSettingsStore` reads `/api/settings`; signed out (401) it falls
  back to localStorage as before. When a signed-in user has no row yet (`stored: false`), the
  browser's play preferences are PATCHed once and then removed from localStorage; a failed upload
  keeps them for the next load. The provider reloads on SIGNED_IN / SIGNED_OUT / USER_UPDATED and
  keeps the old object when the copy did not change, so an open draft survives a token refresh.
- **Fail closed.** The provider exposes `status`; privacy behaviour that runs in the browser (not
  announcing presence) waits for `ready` and stays off on `error`.

## F-141

**What each Notifications / Privacy switch does, and where it is enforced.**

| Switch | Effect | Enforced in |
|---|---|---|
| Challenges | the bell row for an incoming challenge (the live challenge toast is kept: it is how a challenge is accepted) and the desktop alert | game server `socialService` via `preferencesService.notify`; browser `useChallengeBanner` |
| Friend requests | the `friend_request` bell row (new: nothing created one before) | `POST /api/friends/request` → `notifyFriendRequest` |
| Game results | a `game_result` bell row per player ("You won" / "You lost" / "Draw", time control, rating change); only the call that finished the row sends it, so an outbox re-drive cannot duplicate it | game server `gameResultEffects` |
| Your turn (daily games) | a `your_turn` bell row for the player to move after each move in a game with ≥ 1440 minutes on the clock | game server `moveRecorder` |
| Browser notifications | asks the browser for permission when switched on; then a desktop notification for an incoming challenge while the tab is hidden (in the foreground the in-app toast shows) | browser only (`lib/browserNotifications`) |
| Show when I am online | the user is not tracked in the shared presence channel (presence is self-announced, so not announcing is what hides the badge) | `PresenceProvider`; untracks live when switched off |
| Who can challenge me | `nobody` → `challenges_closed`; `friends` → `friends_only` unless an accepted friendship exists; refused challenges are neither stored nor relayed | game server `socialService.requestChallenge` |
| Show on leaderboard | left out of the leaderboard list and its count | view `public.leaderboard_profiles` (service_role only) read by `GET /api/leaderboard` |
| Allow spectators | a non-player is refused `join_game` / `spectate_game` for an active game (`spectating_off`, the game page returns to the lobby); the game is left out of `GET /api/games/live` | game server `gameService`; web app `listLiveGames` |

- **Fail closed.** Privacy checks that cannot read the preferences refuse (`preferences_unavailable`
  for a challenge, `spectating_off` for a spectator, an empty live list). A notification whose
  switch cannot be read is not sent.
- **Not covered.** Finished games stay public history (`games` is world-readable under RLS since the
  initial schema): "Allow spectators" guards the live room and the live list, not the archive.
- **Defaults.** Without a provider (isolated components) the defaults are `ready`; in the app the
  provider starts `loading`.

## F-142

**Weekly digest, "Appear in search" and sign-in e-mails are stored but have nothing to drive yet.**

- **Context.** The brief: a shown preference with no feature behind it gets the minimal real
  behaviour or an ADR. Three switches have no feature in the app today:
  - *Weekly email digest*: the app sends no e-mail of its own (Supabase Auth sends only auth mail);
    a digest needs a mail provider, a scheduler and a template.
  - *Appear in search*: there is no player search. Usernames are looked up only exactly (profile
    URLs, "Add friend" on a profile); hiding those lookups would break adding a friend from their
    profile, which is not what the switch says.
  - *Email me on new sign-ins*: needs device recognition and a mailer; Supabase Auth has no
    "new sign-in" notification.
- **Decision.** The three are real, stored, server-side preferences (columns `notify_email_digest`,
  `appear_in_search`, `email_on_new_sign_in`) shown and saved exactly as the mockup has them, so the
  feature that later sends a digest, adds search or sends sign-in mail reads the user's existing
  choice. Nothing reads them today. Revisit with the first of those features; the search feature
  must filter on `appear_in_search` server-side (lib/server, like the leaderboard view).

## F-143

**Change e-mail: `updateUser({ email })` on the session client, a token-hash confirm route, and a
rate limit that fails closed.** (Track B3, item 2; NX-07, SEC-09, NODE-12.)

- **Context.** Settings.dc.html shows the Account e-mail as an editable field ("Used for sign-in and
  account recovery."). Until now it was read-only.
- **Decision.**
  - `POST /api/account/email` (body `{ email }`, trimmed, lower-cased, ≤ 254, `z.email()`):
    `requireFreshUser()` → strict rate limit → `auth.updateUser({ email }, { emailRedirectTo })` on
    the caller's **session** client (never the admin API, which would skip confirmation). The
    current address is refused (400). Supabase errors map to fixed messages (409 exists, 429 mail
    limit, 400 invalid, else 500, logged without the address).
  - Supabase mails the link(s) per the project's settings (one to the new address; one to the
    current address too with *Secure email change*). Nothing changes until they are followed.
  - `GET /auth/confirm?token_hash&type=email_change&next`: `verifyOtp({ type: 'email_change',
    token_hash })` on a response-cookie client, then a redirect to `next` (same-site paths only, S6)
    with `?email=confirmed`, or `?email=link_invalid`. Token-hash rather than the PKCE `?code=` link:
    the PKCE verifier lives in the cookie of the browser that asked, so a link opened from another
    device or mail client would fail. Only `email_change` is accepted.
  - UI: the field shows the pending address ("Confirmation sent to …") from Supabase's `new_email`
    (so it survives a reload), the error when refused, and the link result when the user comes back.
    The Account card's Save sends the e-mail first, then the switches; a refused e-mail saves nothing.
  - Rate limit `changeEmail` 5 / user / hour through `enforceStrictRateLimit`: unlike the other
    limits (which fail open, RATE-LIMITS ADR), a store error refuses with 503, and so does a missing
    store in production; development without Upstash still works.
- **Templates** and redirect URLs: DEPLOY.md §1b-2.
- **When 2FA is on** the change additionally needs an AAL2 session (F-144).

## F-144

**Two-factor: Supabase TOTP enrolled in the browser; AAL2 enforced by the server on account changes
and by the app at sign-in.** (Track B3, item 3; NX-07, NX-10, SEC-09.)

- **Context.** Settings.dc.html: Account → "Two-factor authentication — Ask for a code when you sign
  in", and a "6-digit code" box in the sign-in preview. Supabase Auth's MFA API (enrol, challenge,
  verify, unenrol, assurance level) is a client API on the user's own session.
- **Decision.**
  - *Enrol* (`lib/mfa.ts`): `mfa.enroll({ factorType: 'totp', issuer: 'Gambit' })` → dialog with
    the QR code (Supabase's SVG data URL) and the secret → `challengeAndVerify` with the code. An
    abandoned enrolment is unenrolled on Cancel and any stale unverified factor is removed before a
    new one. The switch shows the real factor state (it is not part of the Save draft).
  - *Turn off*: always asks for a code first (proves the factor and raises the session to AAL2,
    which Supabase requires to remove a verified factor), then `unenroll` and a session refresh.
  - *Server*: `requireFreshUser()` (every account-changing route) now also reads the factors of the
    user Supabase Auth returns; with a verified factor the token's `aal` claim must be `aal2`, else
    403 `mfa_required`. Covered: profile edits, settings, change e-mail (F-143), delete account
    (F-145).
  - *Sign-in*: after `signInWithPassword` the login page checks
    `getAuthenticatorAssuranceLevel()`; `aal1` → `aal2` shows a code step and only a verified code
    continues. `SecondFactorGate` (layout) sends an AAL1 session with a factor (e.g. after Google)
    from any page to `/login?mfa=1`. Both are optimistic, like the proxy (NX-09).
- **Residual risk (accepted, revisit).** Read-only route handlers use `requireUser()` (verified
  claims, no network call) and do not look at factors, so a stolen password alone could read the
  data those routes return until AAL2 is required everywhere. Doing that per request needs either a
  `getUser()` round trip or a Custom Access Token Hook that adds a "has verified factor" claim; the
  hook is the planned follow-up (DEPLOY.md would gain one dashboard step).
- **Operations.** MFA (TOTP) must be enabled in the Supabase project: DEPLOY.md §1b-3.

## F-145

**Delete account: re-authenticate, ban, remove the data in one SQL transaction (finished games kept
with the player's side set to NULL), then delete the auth user.** (Track B3, item 4; SEC-03,
SEC-04, SEC-01, NODE-12.)

- **Context.** Settings.dc.html's Account card ends with a red "Delete account" zone. `games`
  references `profiles` three times (`white_id`, `black_id`, `winner_id`) and `messages.user_id`
  once, all without an ON DELETE action, so a profile with games could not be deleted at all;
  `profiles.id` references `auth.users`, so the auth user cannot go first either.
- **Options for the games.** (a) delete them (removes the opponents' history and their rating
  context); (b) a shared "deleted player" tombstone profile (needs a fake `auth.users` row, because
  `profiles.id` references it, and would aggregate strangers' games under one name); (c) set the
  deleted player's side to NULL and keep `result` (which already says who won).
- **Decision.** (c), in `public.delete_account(uuid)` (migration `20261118300100`, SECURITY DEFINER,
  `search_path=''`, EXECUTE for `service_role` only): locks the profile; refuses with SQLSTATE 55000
  `active_game` while the user plays a live game (no game loses a player mid-way); deletes the
  user's never-started private invites (cascades their moves, chat, invite token), their chat lines,
  friendships, their notifications and other users' notifications that name them, their
  preferences and the profile; nulls their side and `winner_id` in every other game. One
  transaction: all or nothing. The UI already shows a missing opponent as "Unknown".
- **The route** `POST /api/account/delete` (body `{ confirmUsername, password? }`):
  `requireFreshUser()` (AAL2 when two-factor is on, F-144) → strict rate limit 5/user/hour (fails
  closed, F-143) → the username typed exactly (case-sensitive) → re-authentication: the password
  for accounts that have one (checked on a throwaway client with no session storage, then signed
  out), else a sign-in less than 10 minutes old (the token's `amr` timestamp) → **ban** the auth
  user (`ban_duration`) so nobody can sign in or refresh while data goes → `delete_account` (on
  failure: unban, 409/500) → avatar files in `avatars/<id>/` (best effort) → `auth.admin.deleteUser`
  (on failure: 500 `auth_delete_failed`, the user stays banned and holds no data) → session cookies
  cleared. Logs carry `ref <12 hex of sha256(user id)>` only.
- **Why not delete `auth.users` inside the SQL function.** The brief asks for the Auth admin API,
  which also revokes sessions and identities the way Supabase Auth expects; the ban closes the gap
  between the transaction and that call.
- **Guard.** pgTAP 081 fails when any foreign key to `profiles` neither cascades nor is one of the
  four handled columns, so a table added later (e.g. by another track) must be added to the function
  before it ships.

## F-146

**`premoves` and `allow_takebacks` are typed `user_preferences` columns (default off), in the
settings DTO as `gameplay: { premoves, allowTakebacks }`.**

- **Context.** The game-actions track adds the Gameplay rows "Premoves" and "Allow takeback
  requests" as browser preferences. Takeback requests and premoves involve the other player, so
  the game server must read the player's choice (NODE-11: it cannot trust a client's claim).
- **Decision.** Migration `20261118300200_user_preferences_gameplay.sql` adds both columns with the
  same privileges as the other preferences (owner insert/update under RLS, `service_role` SELECT
  only); pgTAP 082. `PATCH /api/settings` accepts `gameplay`, `GET` returns it, and the game
  server's `preferencesOf` / `PREFERENCE_COLUMNS` already read them (nothing enforces them yet).
  When that track's rows land, they save through `saveAccount` (section `gameplay`) instead of
  the `play` blob.

## F-147

**Piece sets: Gambit (SVG artwork), Classic and Line art (the mockup's Unicode glyphs drawn in SVG
with the bundled Noto Sans Symbols 2), selected in Settings and applied through a piece-set
context.** (Track B3, item 5; SOLID-01.)

- **Context.** Settings.dc.html's "Board & pieces" has "Piece set: Gambit / Classic / Line art".
  Its `pieceImg()` has path artwork only for Gambit (already the app's `Piece`). Classic and Line
  art have no paths: the mockup renders them as Unicode chess glyphs in `Noto Sans Symbols 2` at
  26px, Classic filled (♚…, white `#FFF9EC` with a 1px `#1B1512` text-shadow outline, black
  `#1B1512`), Line art outlined (♔…, white `#1B1512`, black `#5A3A1E`).
- **Options.** (a) ship only Gambit (the one with path artwork) and drop the row; (b) draw new SVG
  paths for the other two (invented artwork, not the design); (c) render exactly the mockup's
  artwork, the glyphs, as SVG `<text>` in the same 45×45 piece box.
- **Decision.** (c): the mockup does carry artwork for all three, it is just glyph-based, and the
  font is already bundled (`font-symbols`). `components/chess/Piece.tsx` draws the set the nearest
  `PieceSetProvider` names (`components/chess/pieceSets.tsx`, default Gambit); the settings provider
  supplies the saved `pieceSet` app-wide (every Board and the promotion picker), the Settings
  preview supplies the draft. Colours are the existing `piece-glyph-*` tokens; the Classic outline is
  a stroke painted behind the fill; the glyph size (30.4 units) reproduces 26px in the mockup's
  44.75px preview square at the board's 86% piece size. `pieceSet` is part of the play preferences
  (`parseSettings`), so it is stored on the server with them (F-140).

## F-163

**The leaderboard list, its count and every rank agree on who is listed (stacking follow-up d).**

- **Context.** B1 (F-125) added `profiles.rating_all`, the per-pool `rated_games_*` counters and
  `public.leaderboard_rank()`, all over `public.profiles`. B3 (F-140) made the list read
  `public.leaderboard_profiles`, a view that leaves out players who turned "Show on leaderboard" off,
  but the view had none of B1's columns, and the rank function still counted hidden players: an
  opted-out player kept a rank (shown on the leaderboard's "Your standing" and the profile's "Top N")
  and pushed everyone below them down a place.
- **Decision.** Migration `20261118300300_leaderboard_opt_out_ranking.sql`:
  1. `leaderboard_profiles` gains `rating_all` and `rated_games_{bullet,blitz,rapid,classical}`
     (appended, so `CREATE OR REPLACE VIEW` keeps the existing columns; grants re-stated:
     service_role SELECT only). The web app's list and its `X-Total-Count` read the view (B3's
     intent, kept when B3 was stacked on B1: `lib/server/leaderboard.ts` `LEADERBOARD_SOURCE`).
  2. `leaderboard_rank` reads the player and counts the players ahead in the view. A player not in
     it (opted out, or unknown) gets NULL. Same signature, STABLE, SECURITY INVOKER, service_role
     only.
- **What an opted-out player sees.** The leaderboard does not list them; "Your standing" shows the
  design's no-rank state ("—") with their rating; their profile earns no "Top N" (F-160). The
  Settings privacy preview now asks the server for the rank (`GET /api/leaderboard/me`, any place,
  not only the top 50) and shows "#N · rating" or, without a rank, "Listed · rating"; with the
  switch off it shows "Not listed" as before.
- **Rollout.** Apply the migration before the web app of this stack (the list selects the new view
  columns). Rollback: drop and re-create the view from `20261118300000` (columns cannot be dropped by
  CREATE OR REPLACE), re-grant, and re-create `leaderboard_rank` from `20261118100300`.
- Tests: pgTAP `083_leaderboard_opt_out_ranking` (view columns incl. everything the list selects,
  grants, opted-out player neither listed nor ranked nor counted, opting back in, rank = list place);
  `accountTabs.test.tsx` (preview rank from `/api/leaderboard/me`, was the top-50 list; beyond 50; no
  rank); `api/misc.test.ts` (list and count read `leaderboard_profiles`).

## F-164

**`delete_account` still covers every user reference once B1, B2 and B4 are stacked (follow-up e).**

- **Check.** On the stacked schema (all migrations replayed in order on a scratch Postgres 17) the only
  references to `public.profiles` are the ones F-145 handles: `games.white_id/black_id/winner_id`
  (nulled), `messages.user_id` (deleted), and the cascading `friendships`, `notifications`,
  `user_preferences`. B1 added columns, a view and functions but no new reference: the rating
  snapshots (`white/black_rating_before/after`, `rating_category`, `rated_at`), `end_reason`, the
  per-pool counters and `rating_all` live on `games`/`profiles` rows; `leaderboard_profiles` and
  `leaderboard_rank` read `profiles`, so a deleted profile simply leaves them. B2 and B4 keep their
  state in Redis (spectators, presence, draw/takeback/premove requests) and add no tables. The
  function needed no change.
- **Decision.** The kept game keeps its snapshot and end reason (the opponent's history and rating
  chart need them; the deleted side is anonymised to NULL, so the numbers name nobody). pgTAP 081 now
  covers B1's data in its fixtures (a rated game with snapshot and end reason, per-pool counters and
  profile fields) and checks that the deleted player leaves the leaderboard view and ranks while the
  opponent moves up. A second guard lists every `uuid` column of every public table: a user id
  stored without a foreign key (which the FK guard cannot see) fails the test until it is listed and
  handled by `delete_account`.
- pgTAP `081_delete_account` (22 → 28 assertions; no assertion removed).

## F-168

**B3's account code in the root layout follows the landing's first-paint rules (F-111).**

- **Context.** The landing track (F-111) loads supabase-js on first use (`lib/supabase/lazyClient`),
  skips `/api/profile/me` when the browser holds no session (a guest's 401 is logged by browsers on
  every public page), and opens no guest presence socket on `/`. B3, built before it, put three
  pieces in the root layout that broke those rules once stacked: the settings provider's auth
  watcher (`authChanges.ts`) and the two-factor gate (`SecondFactorGate`) imported the eager
  client, and the account settings store asked `/api/settings` on every page, guests included.
- **Decision.**
  - `subscribeToAuthChanges` and `SecondFactorGate` use `loadBrowserClient()` (the gate was changed
    while resolving the B3-3 rebase; the watcher in this commit). The watcher can be stopped before
    the client has loaded.
  - The account store takes `hasSession`; the provider passes `lib/supabase/session.hasBrowserSession`
    (moved out of ProfileProvider, which now imports it). Without a session the store uses the
    browser copy and the defaults and sends no request; a failing check counts as no session.
  - PresenceProvider (resolved during the rebase): lazy client and no guest socket on `/` (F-111),
    the tab's idle status (F-131), and the "Show when I am online" gate (F-140) together.
- Tests: `accountStore.test.ts` (no request without a session), `authChanges.test.ts` (lazy, never
  the eager client), `HomeSettingsPages.test.tsx` (its client double has a session),
  `presencePrivacy.test.tsx` and `PresenceProvider.test.tsx` (wait for the lazy client).

## F-150

**Draw offers are approved: the owner kept the "Draw offers approved" line in the brief (DRAW-OFFER).**

- **Context.** `design/DRAW-OFFER-PROPOSAL.md` said nothing in `server/` changes before approval,
  and F-009 had recorded "no draw-offer events: the UI has neither". The redesign put a Draw button
  with a confirmation dialog on the game page, wired to a `TODO(draw-offer)` no-op.
- **Decision.** The owner approved draw offers by keeping the "Draw offers approved" line in the
  track brief. The proposal is implemented as written (F-151); this supersedes F-009 for draws.
  Abort events are still not added.

## F-151

**Server-side draw offers: state in Redis, one offer per side per two own moves, accepted through the
finalizer (DRAW-OFFER).**

- **State.** `drawOffer: { by, at, ply } | null` and `lastDrawOfferPly: { white?, black? }` live in
  the Redis game JSON and are written only through `mutateGame`'s compare-and-set (multi-replica
  safe). No migration. `games.draw_offer` and its PATCH path are left untouched (separate cleanup).
- **Rule** (`domain/drawOffer.js`, pure). Not before both sides have moved; one standing offer at a
  time (`draw_offer_pending`); a side may offer again only after two moves of its own since its last
  offer (`draw_offer_too_soon`). A move, an accept, a decline and the end of the game clear the
  offer (`domain/pendingRequests.js`, applied in `stateAfterMove` and in the finalizer's
  transition); a move by the receiver is therefore an implicit decline.
- **Events** (all acked, zod-validated `{ game_id }`, the actor is the verified user):
  `draw_offer` → `draw_offered { game_id, by, ply }` to the room; `draw_accept` →
  `finalizer.endGameIf` with a decider that re-checks the offer inside the same transition, so the
  row, rating, review and `game_end` ("Draw", reason `Agreement`) are the single finalizer's; a
  mate, flag fall or resignation that commits first wins and the accept is answered
  `game_not_active` (or `no_pending_request` when a move cleared the offer); `draw_decline` →
  `draw_declined { game_id, by }`. `game_state_sync` carries `drawOffer` and `lastDrawOfferPly` only
  when set, so the payload of a game without offers is unchanged.
- **Limits.** `draw_offer` has its own rate rule `socketOffer` (10 per minute per user); accept and
  decline use `socketEvent` like resign.
- **Client.** The confirm dialog (or Draw directly when the confirmation setting is off) emits
  `draw_offer` with `emitWithAck`; `ACK_POLICY`: `draw_offer` and `draw_accept` are never re-sent,
  `draw_decline` is retried once and a repeat answered `no_pending_request` counts as done. The Draw
  button reads "Draw offered" and is disabled while my offer stands, and is disabled whenever the
  mirrored rule (`features/game/utils/drawOffer.ts`) says the server would refuse. An incoming offer
  shows "<opponent> offers a draw" with Decline / Accept above the board (visible in focus mode; the
  mockup has no incoming state, so it reuses the notice surface and pill buttons). "Draw declined" is
  an info toast for the offering player. The end status reads "Draw agreed. The game is a draw.",
  the mockup's wording.
- **Rollout.** Server first (new events only), then the web app. Rolling the server back makes the
  client's acks time out ("The server did not answer", F-065).
- **Proof.** `__tests__/domain/drawOffer.test.js`, `services/drawOfferService.test.js` (every
  rejection, the accept/mate race both ways, a move clearing the offer, reconnect),
  `characterization/drawOffer.test.js` (events and acks through the real server),
  `integration/drawOfferTwoInstances.test.js` (offer on A, accept on B, one `game_end`, rated once;
  accept racing the mate across replicas), frontend `features/game/drawOffer.test.tsx` and the
  game page characterization.

## F-165

**An agreed draw has its own stored end reason (found while stacking B4 on B1).**

- **Context.** B1 (F-124) stores how a game ended in `games.end_reason`, a code from a fixed list
  enforced by a CHECK and by `END_REASON_CODE` on the game server (B1's test pins that every
  adjudication reason has a code). B4's draw offers (F-151) end a game with the new
  `REASON.AGREEMENT`, which had no code: the stacked test failed, and the CHECK would have refused it.
- **Decision.** Folded into the draw-offer commit so it passes on its own: migration
  `20261118400000_end_reason_agreement.sql` re-creates the CHECK with `'agreement'` added;
  `END_REASON_CODE[REASON.AGREEMENT] = 'agreement'`; the profile's "How games end" counts it under
  the mockup's "Stalemate or draw" row (Profile.dc.html has no separate row).
- **Rollout.** The migration before the game server that offers draws.
- Tests: server `adjudication.test.js` (code list, was without `agreement`), frontend
  `gameFactsLength.test.ts`, pgTAP `090_end_reason_agreement`.

## F-152

**Takebacks: what is undone, who may ask, how the clocks and the `moves` rows follow (TAKEBACK).**

- **What is undone.** A player asks to undo *their own* last move. If the opponent has not replied
  (it is the opponent's turn) that is one ply; if the opponent has replied (the requester is to move)
  it is two plies, the reply and the requester's move, so the requester is to move again. This is the
  mockup's `takeback` (Game.dc.html removes two plies when it is your turn). A request with no move of
  the requester's to undo is refused `takeback_nothing_to_undo`.
- **Who may ask.** The Settings mockup's "Allow takeback requests — Opponents may ask to take back a
  move" (default off) is the *receiver's* setting. Settings are browser-only on this branch
  (`features/settings/store.ts`, no server storage), so the client declares it per game with
  `takeback_pref { game_id, allow }`; the server stores `takebackPrefs[color]` in the Redis game
  state, broadcasts `takeback_prefs` to the room, and refuses requests to a player who has not
  allowed them (`takebacks_disabled`; absent = not allowed, so an older client is never asked). The
  client sends nothing while the setting is off. Rated games are not treated differently: neither the
  mockups nor the settings say so, and the opponent's consent is required either way.
- **Limits.** One standing request (`takeback_pending`); a 15 s cooldown per side after each request,
  whatever the answer (`takeback_cooldown`); `takeback_request` has the `socketOffer` rate rule. Any
  move, an answer and the end of the game clear the request; an accept checks inside the same
  compare-and-set that the request still stands for the current position, so a move or an ending that
  commits first wins (`no_pending_request` / `game_not_active`).
- **Rolling back** (`domain/takeback.js`, pure). Position = the FEN of the last kept ply (or
  `startFen`); `moveLog` sliced; clocks = the snapshot stored with that ply — every move now appends
  `{ whiteMs, blackMs }` (after the increment) to `clockLog`, kept in step with `moveLog`; back at the
  start position the starting clocks. The clock runs from the moment of the accept (`lastMoveAt =
  now`); back at the start it is stopped and the first-move window reopens (`startedAt = now`), so the
  first-move abort rule does not fire on a game that was just rewound. A log without snapshots (a game
  restored from its `games` row after a Redis loss) keeps the clocks as they stand. The room gets
  `takeback_applied { plies, fen, moveLog, whiteMs, blackMs, activeSide, clockActive }`.
- **Database.** Move rows can be deleted: `service_role` keeps Supabase's default table privileges on
  `moves` (no migration revokes them). After Redis commits, the server deletes the rows with
  `move_number > kept` (`movesRepository.deleteAfter`) and writes the restored `fen` and clocks to the
  `games` row, fire-and-forget with logging, exactly like moves are persisted. Chosen over "mark in
  Redis, rewrite at finalization" because the `moves` table is read during the game (stale-game
  detection, F-044) and a crash before finalization would leave undone moves in it. **Residual risk:**
  a move's own insert still in flight when its takeback commits (it would have to take longer than the
  request + accept round trip) would land after the delete and leave one stale row; not observed,
  logged here.
- **Client.** A Takeback button joins Flip / Draw / Resign (a four-column row) only when the opponent
  allows takebacks, so the default screen is the mockup's three buttons; it reads "Requested" while my
  request stands. An incoming request shows "<opponent> asks to take back their last move / the last
  two moves" with Decline / Accept above the board. "Takeback declined" and "A move was taken back" are
  info toasts. `ACK_POLICY`: request and accept are never re-sent; decline and `takeback_pref` retry
  once. The settings preview shows a "Takebacks on/off" chip (Settings.dc.html `statusChips`).
- **Proof.** `domain/takeback.test.js`, `services/takebackService.test.js` (each rejection, both
  undo depths, clocks restored, persistence, a move clearing the request, reconnect),
  `integration/takebackTwoInstances.test.js` (request on A, accept on B, Redis and the `moves` rows
  agree; an accept racing a move across replicas: exactly one wins), frontend
  `features/game/takeback.test.tsx` and the game page characterization.

## F-153

**Premoves: one queued move per player in Redis, played in the same transaction as the opponent's
move (PREMOVE).**

- **State.** `premove: { by, from, to, promotion? } | null` in the Redis game state, set by
  `premove_set` (validated like `make_move`: squares and promotion only) and cleared by
  `premove_cancel`, both through `mutateGame`'s compare-and-set. Refused when it is the caller's
  own turn (`premove_your_turn`) or the from-square holds no piece of theirs (`illegal_premove`);
  full legality cannot be known before the opponent moves. A new premove replaces the old one.
  It is private: acked, never broadcast, and only the owner's `game_state_sync` carries it
  (`premoveView`, so `sendState` now takes the viewer's verified id).
- **Playing it.** Inside the same `mutateGame` callback that applies the opponent's move
  (`moveRecorder.decide` → `domain/premove.resolvePremove`): if that move ended the game the
  premove lapses silently; otherwise it is tried with the server's rules on the new position —
  legal → applied with `stateAfterMove` at the *same instant*, so the owner is charged zero
  thinking time and still gets the increment; illegal → dropped and `premove_discarded
  { game_id, reason }` is sent to the owner's `player:<game>:<user>` room only. One write, so no
  replica can see the opponent's move without the premove's resolution. The room gets two
  `move_made` events in order; the two `moves` rows are inserted in order (the second after the
  first settles, so the `games` row ends on the final position). The finalizer's verdict is taken
  on the premove's position when it ends the game (mate by premove). The end of the game and an
  accepted takeback clear a queued premove (`ALL_REQUEST_KEYS`); an ordinary move does not (the
  move the premove waits for resolves it). The pure move-state function moved from the move
  recorder to `domain/moveState.js` so the domain can reuse it.
- **Rate limit.** `premove_set` / `premove_cancel` use the move rule (`socketMove`).
- **Setting.** The Settings mockup's "Premoves — Queue a move while it is the opponent turn"
  (default off) is browser-only like every setting on this branch, so it gates the client: with it
  off the board ignores clicks on the opponent's turn and nothing is sent. The server needs no
  copy: a player who never sends `premove_set` never has a premove.
- **Client.** On the opponent's turn a click on one of my pieces selects it with geometric
  destinations (`utils/premoveDests.ts`: other pieces do not block, castling squares from the home
  square), a click on a destination queues it (`premove_set`; a pawn to the last rank promotes to a
  queen) and tints both squares with `mark-premove` (the mockup has no premove state: the turn dot's
  green, translucent like the other marks); any click while one is queued cancels it. The
  opponent's `move_made` (the side to move becomes mine) clears the tint; a refusal clears it with a
  message, except `premove_your_turn`. `ACK_POLICY`: `premove_set` never re-sent, `premove_cancel`
  retried once. The settings preview shows "Premoves on/off".
- **Proof.** `domain/premove.test.js` (zero time with increment, illegal, game over),
  `services/premoveService.test.js` (rejections, the 64 s / 55 s clock arithmetic, row order, mate
  by premove, a takeback clearing it, owner-only sync), `integration/premoveTwoInstances.test.js`
  (premove queued on B played when the move on A commits; an illegal one reported only to its owner
  on the other replica), frontend `features/game/premove.test.tsx` and the game page
  characterization.

## F-166

**The game server reads "Allow takeback requests" and "Premoves" from the stored preferences
(stacking follow-up f; supersedes the per-game declaration of F-152).**

- **Context.** B4 (F-152) kept settings in the browser, so each page declared "Allow takeback
  requests" to the game server per game with a `takeback_pref` event, stored in the Redis game and
  broadcast as `takeback_prefs`; premoves were only gated in the browser. B3 (F-146) then stored both
  switches as typed columns (`user_preferences.allow_takebacks`, `.premoves`) that the game server can
  read. A client-declared setting is client-trusted state (NODE-11): a page could claim anything.
- **Decision.**
  - `preferencesService.gameplayOf(ids)` reads both switches per user (no row: both off) and fails
    closed (a read error: both off). `services/gameplayPreferences.js` turns that into what the game
    actions need.
  - `takeback_request`: the opponent's stored `allow_takebacks` is read before the request is decided
    (`takebackRejection(game, color, at, opponentAllows)`); off → `takebacks_disabled`.
  - `premove_set`: the caller's stored `premoves` is read first; off → `premoves_disabled` (the page
    shows "Premoves are off in your Gameplay settings.").
  - `join_game` sends each player's takeback switch in `game_state_sync` (`takebackPrefs`), so the
    board offers a Takeback button only when the opponent allows it. A switch changed mid-game is
    applied on the next request (the server decides); the button follows on the next join.
  - Removed, no backward compatibility kept (the stack ships the server and the page together): the
    `takeback_pref` event and schema, `setTakebackPref`, the `takeback_prefs` broadcast and its page
    handler, `useTakebackPref`, and `takebackPrefs` in the Redis game state.
  - Settings: the Gameplay card's two switches are play settings in the browser; `/api/settings`
    now stores them only in the typed columns (a play update writes the columns and drops the keys
    from the `play` JSON; the GET payload's play settings show the columns), so there is one copy.
  - Unit tests that wire no preferences port keep takebacks and premoves allowed (as F-140 does for
    spectators); production always passes the port.
- Tests (old → new): server `takebackService.test.js` (`takeback_pref` describe → the stored switch
  decides: read on the server, only the opponent's counts, fail closed), `takeback.test.js`
  (`game.takebackPrefs` → `opponentAllows` argument), `premoveService.test.js` (new: off by default,
  on, only the caller's), `preferencesService.test.js` (`gameplayOf`), `handlers`/`schemas` (no
  `takeback_pref`), `game`/`sockets` (sync carries `takebackPrefs`), `chat`/`timers` (join only
  reads `user_preferences`; still nothing written), two-instance takeback (no seeded prefs);
  frontend `takeback.test.tsx` (no `useTakebackPref`, no `takeback_prefs` handler/ack),
  `GamePage.test.tsx` (button from the sync; nothing declared), `api/settings.test.ts` (one copy).

## F-167

**The game actions still have their database privileges after B1's grant changes (follow-up g).**

- **Check.** B1 revoked the browser roles' writes on `moves` (F-123) and replaced `service_role`'s
  table-wide INSERT/UPDATE on `games` with column grants that leave out the rating snapshot (F-120).
  B4's takeback rollback deletes the undone plies (`movesRepository.deleteAfter`: `DELETE FROM moves
  WHERE game_id = … AND move_number > …`) and stores the restored `fen` and clocks; draw offers,
  takebacks and premoves end games through the finalizer's row (`status`, `result`, `winner_id`,
  `ended_at`, `final_fen`, clocks, `end_reason`). On all migrations replayed in order, `service_role`
  keeps DELETE (and INSERT) on `moves` and UPDATE on every one of those `games` columns; B4 adds no
  `games` column, so F-120's "new server-written columns need an explicit grant" does not apply. The
  only schema change the game actions needed is F-165's `end_reason = 'agreement'`.
- **Decision.** No migration and no security-definer function. pgTAP
  `091_game_actions_privileges` pins the privileges (and that the browser roles cannot delete moves)
  and runs the rollback's statements as `service_role`, so a later grant change that breaks them fails
  CI.
- **Caveat.** Checked on a local Postgres 17 replay whose `auth` schema and Supabase roles are stubs
  with Supabase's default privileges on `public`; the "Database (Supabase)" CI job runs it on the real
  stack.

## F-170

**The landing hero draws its pieces with server-safe `PieceArt`; a test walks the Server Component
graph so no server module calls into a client module again.** (Landing 500 fix, PR 1.)

- **Context.** `https://gambit-jet.vercel.app/` returned HTTP 500 (React #441, the production form
  of a Server Components render error). Reproduced with `next build && next start`: every request to
  `/` logged "Attempted to call usePieceSet() from the server but usePieceSet is on the client".
  F-147 made `components/chess/Piece.tsx` call `usePieceSet()` (from the `'use client'` module
  `pieceSets.tsx`), but `Piece.tsx` itself had no directive, and the landing's `HeroBoard` is a
  Server Component. The build passes (the error is thrown per request), Jest ignores `'use client'`,
  and the landing e2e workflow that would have caught it is report-only, so it shipped.
- **Options.** (a) `'use client'` on `HeroBoard`; (b) `'use client'` on `Piece.tsx` only; (c) split
  the artwork into a hook-free `pieceArt.tsx` (`PieceArt` takes the set as a prop) and make `Piece`
  the `'use client'` wrapper that reads the context.
- **Decision.** (c). F-147 applies the user's set to "every Board and the promotion picker"; the hero
  is a fixed Gambit position that F-110 keeps free of client JavaScript, so it draws
  `<PieceArt set="gambit">`. `Piece.tsx` now carries `'use client'`, so any future server importer
  renders it as a client component instead of crashing.
- **Guard.** `__tests__/app/serverComponents.test.tsx`: (1) a static walk of the import graph from
  every file under `app/` (as Next does: stop at `'use client'`), failing when a server module calls
  a React hook or a client module's export; (2) renders `/` as a Server Component with every client
  module replaced by a renderable, non-callable reference (Flight semantics). Both fail on the old
  code with the production message's cause. The walk found no other server page with the pattern.

## F-171

**Preference reads fail soft: `GET /api/settings` serves the defaults marked `unavailable`; the
client still treats them as "not loaded" so privacy features stay off.** (Landing PR 1, item 2.)

- **Context.** Production logged `Could not find the table 'public.user_preferences'` (migrations
  `20261118300000…`/`…300200` not applied on the linked database). `GET /api/settings` answered 500.
- **Every preference read, and what it does on failure.**
  - `GET /api/settings` (owner's row): was 500 → now 200 with the defaults, `stored: false`,
    `unavailable: true`, and a `console.warn` with the database message (which never reaches the
    client).
  - Settings store (`features/settings/store.ts`): an `unavailable` payload rejects the load, as a 500
    did, so `SettingsProvider` keeps `status: 'error'` with the default preferences: pages render,
    and privacy features that wait for a successful load (presence) stay off. It also does not
    upload the browser's play settings over a row that may exist.
  - `listSpectatorBlockers` → `/api/games/live`: already 200 `[]` (fail closed: a no-spectators game
    is never listed). Unchanged.
  - `wantsNotification`: already "no notification". Unchanged.
  - Game server `preferencesService`: challenges/spectators refused, gameplay switches off (fail
    closed, logged). Unchanged.
- **Why not plain defaults on the client.** Defaults say "show me online / allow spectators"; using
  them as the user's choices while the row is unreadable would override a user who turned them off.
- **PATCH stays a 500** when the write fails: a save that did not happen must not look saved.

## F-172

Superseded by docs/adr/0003-local-only-migration-drift-check.md: the CI job that queried the
production project's migration table was removed; drift is checked locally with `npm run db:drift`.

## F-173

**The landing's only request-time dependency, `getViewer()`, never throws and never waits more
than 2.5 s.** (Landing PR 1.)

- **Context.** `/` reads one thing per request: the viewer (`getVerifiedUserId()` via Supabase Auth /
  JWKS, then the viewer's `profiles` row). Live counts, JSON-LD and the share images are static. A
  rejected session check was not caught (500), and nothing bounded a slow Supabase (the function
  would run to Vercel's timeout).
- **Decision.** `getViewer()` races the work against `VIEWER_TIMEOUT_MS` (2500 ms) and catches every
  failure; both give `{ status: 'unknown' }`, which the header already resolves in the browser
  (F-112), with a logged warning/error. Next's internal signals are rethrown with
  `unstable_rethrow`, so the build still marks `/` dynamic instead of prerendering it once.
- **Tests.** `viewer.test.ts` (rejecting session check, hanging session check, hanging profile
  read, rethrown dynamic signal) and `serverComponents.test.tsx` (renders `/` with the session
  check rejecting, the Supabase client failing, and the profile query erroring).

## F-174

**Google sign-in always shows the account chooser (`prompt=select_account`); sign-out always clears
this browser's session.** (PR 2.)

- **Context.** With one Google account signed in, Google skips its chooser, so a user could not pick
  another account (and after a GAMBIT sign-out was signed straight back in as the same one). Both
  `/login` and `/signup` start OAuth through `features/auth/googleSignIn.ts` (the only
  `signInWithOAuth` call).
- **Decision.** `options.queryParams = { prompt: 'select_account' }` next to the unchanged
  `redirectTo`. Supabase forwards `queryParams` to Google's authorize URL. `select_account` (not
  `consent`) re-asks only which account, not the scopes.
- **Sign-out.** The header called `auth.signOut()` (global scope: revokes every refresh token).
  supabase-js documents that a global sign-out that fails (offline, Supabase down) returns an error
  and keeps the local session, and the header ignored the error, so the session cookie could
  survive a visible sign-out. `features/auth/signOut.ts` (`signOutCompletely`) falls back to
  `signOut({ scope: 'local' })`, which only clears local storage and cookies and cannot fail on the
  network. The account-deletion flows already sign out locally and are unchanged.
