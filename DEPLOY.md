# Gambit – Deployment Guide

## Architecture
- **Web app** → Vercel (Next.js 16, React 19), project root `frontend/`
- **Game server** → Northflank (Node 26, Express 5, Socket.IO), built from `server/Dockerfile`
- **Engine** → Render (Python 3.11, FastAPI, Stockfish), built from `chess-engine/Dockerfile`
- **Database and Auth** → Supabase (Postgres, Auth, Realtime presence, Storage for avatars)
- **Redis** → a Northflank Redis addon or Upstash (game server); Upstash REST (web app rate limits)

How the pieces talk to each other: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Local development: [`setup.md`](setup.md).

## Deploy order

**A new installation**, in this order:

1. Supabase: create the project and apply **every** migration in `supabase/migrations/` (section 1).
2. Redis (section 2).
3. Engine on Render (section 3). Note its URL.
4. Game server on Northflank (section 4), pointing at the engine. Note its URL.
5. Web app on Vercel (section 5), pointing at the game server and the engine.
6. Put the Vercel URL into the game server's `CORS_ORIGINS` and into Supabase Auth's URL
   configuration, then run the checklist in section 6.

`ENGINE_SHARED_SECRET` must have the same value on all three platforms before any of them serves traffic.

**Upgrading an existing installation**: some migrations must wait for code, and some code must wait
for a migration. The constraints that still apply:

| Migration | Rule |
|---|---|
| `20261112100300_game_invites_contract.sql` | Only after the game server and web app that read `public.game_invites` are live (the high-risk PR 3 release or later). |
| `20261113100000_rating_atomic.sql` | **Before** deploying a game server from the M3 release or later: that server rates games through `public.apply_game_result`, which this file creates. |
| `20261114100000_drop_legacy_clock_columns.sql` | Only after **every** game-server replica and the web app run M2 or later. |
| `20261114200000_profiles_revoke_service_role_update.sql` | Only after the L3 web app is live (it writes profile edits as the signed-in user). |

Code-only rules:
- Deploy the web app before you run the game server on more than one replica (section 4b-2):
  the current web app connects with WebSocket only, so no sticky sessions are needed.
- Apply migrations to a staging project first, then production.

On a fresh project nothing is deployed yet, so all migrations can be applied together.

---

## 1. Supabase Setup

### 1a. Create Project
1. Go to [supabase.com](https://supabase.com) → New Project
2. Choose a strong database password and keep it somewhere safe (the schema drift check needs it, section 9)
3. Wait for the project to provision (~2 min)

### 1b. Run Migrations
1. Go to **SQL Editor** in the Supabase dashboard
2. Run each file in `supabase/migrations/` **one at a time, in file-name order**:

   | # | File | What it does |
   |---|---|---|
   | 1 | `00001_initial_schema.sql` | tables `profiles`, `games`, `moves`, `messages`, `matchmaking_queue`, `friendships`, `notifications` |
   | 2 | `00002_profile_fields.sql` | display name, bio, country |
   | 3 | `00003_rls_policies.sql` | first RLS policies |
   | 4 | `00004_friendships.sql` | `friendships` (if missing) and its RLS |
   | 5 | `00005_fix_rating_precision.sql` | wider rating columns |
   | 6 | `00006_schema_fixes.sql` | missing profile and game columns, indexes (was a second `00005`, ADR F-020) |
   | 7 | `00010_fix_rls.sql` | clean set of `profiles` policies |
   | 8 | `00011_fix_clock_columns.sql` | no-op marker for the clock columns |
   | 9 | `20261112100000_profiles_lockdown.sql` | column privileges on `profiles` (S11) |
   | 10 | `20261112100100_game_invites_expand.sql` | `game_invites` table (service role only) |
   | 11 | `20261112100200_drop_matchmaking_queue.sql` | drops the unused queue table; refuses to run while any public table lacks RLS |
   | 12 | `20261112100300_game_invites_contract.sql` | removes the invite columns from `games` |
   | 13 | `20261113100000_rating_atomic.sql` | `public.apply_game_result`, `games.rated_at` |
   | 14 | `20261114100000_drop_legacy_clock_columns.sql` | drops `games.white_time_ms` / `black_time_ms` |
   | 15 | `20261114200000_profiles_revoke_service_role_update.sql` | `service_role` loses `UPDATE` on `profiles` |
   | 16 | `20261118300000_user_preferences.sql` | `user_preferences` (owner-only RLS; `service_role` reads only) and the `leaderboard_profiles` view (ADR F-140) |
   | 17 | `20261118300100_delete_account.sql` | `public.delete_account(uuid)`: a user's data removed atomically, finished games anonymised (service role only, ADR F-145) |
   | 18 | `20261118300200_user_preferences_gameplay.sql` | `user_preferences.premoves` / `allow_takebacks` for the game server (ADR F-146) |

   On an existing project, follow the rollout rules in **Deploy order** above.
3. If you apply files by hand and use the Supabase CLI history, record each one:
   `supabase migration repair --status applied <version>`.
4. Verify: **Table Editor** shows `profiles`, `games`, `moves`, `messages`, `friendships`,
   `notifications` and `game_invites` (no `matchmaking_queue`).

Notes on the late migrations:
- `20261114100000_drop_legacy_clock_columns.sql` refuses to run while a function, policy or view in
  `public` still names either column. pgTAP: `supabase/tests/04_legacy_clock_columns.test.sql`.
- `20261114200000_profiles_revoke_service_role_update.sql` (S8-PRIV): applied before the L3 web app is
  live, profile edits from the old web app fail with a permission error until the deploy (ratings are
  unaffected: they go through `apply_game_result`). Rollback:
  `GRANT UPDATE ON TABLE public.profiles TO service_role;`.

- `20261118300000_user_preferences.sql` (SETTINGS-PREFS, ADR F-140): additive. Apply it **before**
  deploying the web app and game server that read it: the new leaderboard reads the
  `leaderboard_profiles` view, and both servers refuse a challenge or a spectator when they cannot
  read `user_preferences` (fail closed). pgTAP: `supabase/tests/080_user_preferences.test.sql`.
  Rollback: `DROP VIEW public.leaderboard_profiles; DROP TABLE public.user_preferences;
  DROP FUNCTION public.user_preferences_touch();`.

- `20261118300100_delete_account.sql` (DELETE-ACCOUNT, ADR F-145): additive (one function). Apply
  before deploying the web app with Settings → Account → Delete account. The web app also needs the
  Auth admin API (secret key, already configured) and the `avatars` bucket (§1c) to clean up files.
  pgTAP: `supabase/tests/081_delete_account.test.sql`, including a guard that fails when a new
  foreign key to `profiles` neither cascades nor is handled by the function.
  Rollback: `DROP FUNCTION public.delete_account(uuid);`.

The same migrations and the pgTAP tests in `supabase/tests/` run in CI on an empty database
(job `Database (Supabase)`, section 8).

### 1b-2. Auth e-mail templates and settings for the Account page

Settings → Account lets a signed-in user change their e-mail (ADR F-143). The web app calls
`supabase.auth.updateUser({ email })` on the user's own session; Supabase mails the confirmation
link(s) and changes nothing until they are followed. Configure, in **Authentication**:

1. **Providers → Email**: keep **Confirm email** on, and turn **Secure email change** on (the
   default): Supabase then mails a link to the current *and* the new address, and the change
   happens only when both are followed. With it off, only the new address gets a link.
2. **URL Configuration → Redirect URLs**: add `https://<your-app>/auth/confirm` (and
   `http://localhost:3000/auth/confirm` for local development).
3. **Email Templates → Change Email Address**: the link must go to the app's `/auth/confirm` route,
   which verifies the token on the server (so it works in any browser, not only the one that asked):

   ```html
   <h2>Confirm your new email</h2>
   <p>Follow this link to confirm the change of your Gambit email from {{ .Email }} to {{ .NewEmail }}:</p>
   <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change&next=/settings">Confirm email change</a></p>
   ```

   The same template is used for the mail to the current address when *Secure email change* is on.
   The route accepts only `type=email_change`; any other or expired link lands on
   `/settings?email=link_invalid`, a good one on `/settings?email=confirmed`.
4. **Rate limits**: Supabase's own "emails sent per hour" limit still applies. The app adds 5 change
   requests per user per hour (`changeEmail`, Upstash), and refuses the request (503) when the
   limiter's store is unavailable or, in production, not configured (fail closed).

### 1b-3. Two-factor authentication (TOTP)

Settings → Account → "Two-factor authentication" uses Supabase Auth MFA with TOTP factors
(ADR F-144). In **Authentication → Multi-Factor**: enable **TOTP (App Authenticator)** — both
*enroll* and *verify* (on by default on new projects; if it is off, turning two-factor on in the app
fails with "Two-factor authentication could not be changed"). Nothing else is needed: factors live in
Supabase's `auth` schema.

What the app enforces once a user has a verified factor:
- sign-in: after the password (or Google), the code is asked before any page opens (`/login`
  second step; other pages send an unfinished sign-in back there);
- account changes (`PATCH /api/profile/me`, `PATCH /api/settings`, `POST /api/account/email`,
  `POST /api/account/delete`) need an AAL2 session, else 403 `mfa_required`;
- turning two-factor off needs a fresh code (Supabase itself refuses to remove a verified factor
  from an AAL1 session).

### 1c. Storage bucket for avatars
The settings page uploads avatars from the browser to a Storage bucket named `avatars`. No migration
creates it: create a **public** bucket `avatars` in **Storage**, with a policy that lets signed-in
users upload. Without it the avatar upload fails; nothing else is affected.

### 1d. Enable Google OAuth (optional)
1. Go to **Authentication → Providers → Google**
2. Enable it, add your Google Cloud OAuth Client ID and Secret
3. Authorized redirect URI in Google Cloud Console: `https://YOUR_PROJECT.supabase.co/auth/v1/callback`
4. In Supabase **Auth → URL Configuration**:
   - Site URL: `https://your-app.vercel.app`
   - Redirect URLs: add `https://your-app.vercel.app/auth/callback`

### 1e. Get Your Keys
From **Settings → API Keys**:
- `Project URL` → `NEXT_PUBLIC_SUPABASE_URL` (Vercel) and `SUPABASE_URL` (Northflank, Render)
- **Publishable key** (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Vercel)
- **Secret key** (`sb_secret_…`) → `SUPABASE_SECRET_KEY` on Vercel, Northflank and Render (**never expose it client-side, never prefix it with `NEXT_PUBLIC_`**; the web app throws an error instead of using an `sb_secret_` key found in a public variable)

The legacy `anon` / `service_role` keys are deprecated at the end of 2026. The old variable names are
still read as fallbacks, so an existing deployment keeps working until you switch; when both a new and
an old name are set, the new one wins. The fallbacks are listed in each platform's table below.

Realtime: the online-player count uses Realtime **presence** on the channel `gambit-online-users`.
No table needs to be added to a Realtime publication.

---

## 2. Redis

The game server keeps live games, the matchmaking queue, pending challenges and rematches, clock tick
locks, rate limits, the result outbox and the Socket.IO adapter stream in Redis. It needs Lua
(`EVAL`), Streams (`XADD` / `XREAD BLOCK`) and `SET … PX NX`. Redis 7 is recommended; CI uses
`redis:7-alpine`.

- **Northflank Redis addon** (recommended, especially with more than one replica): link its
  `REDIS_MASTER_URL` to the service as `REDIS_URL` ([`docs/deploy/northflank.md`](docs/deploy/northflank.md) §4).
- **Upstash**: create a Redis database in the region closest to the game server, enable TLS and use the
  `rediss://default:PASSWORD@HOST:PORT` URL as `REDIS_URL`. Every blocking `XREAD` of the Socket.IO
  adapter is a billed command on Upstash.

### 2b. REST credentials for the Next.js rate limiter (Vercel)

Vercel functions reach Upstash over HTTPS (REST API), not the Redis protocol. In the Upstash
console open the database → **REST API** and copy:
- **UPSTASH_REDIS_REST_URL** (e.g. `https://xxx.upstash.io`)
- **UPSTASH_REDIS_REST_TOKEN** (the read-write token, not the read-only one)

Set both on **Vercel only** (Production and Preview), never with `NEXT_PUBLIC_`. They are not
needed on Northflank or Render. The same database the game server uses is fine (keys are prefixed
`gambit:rl:`). If either is missing, the rate limits on login, signup, friend requests and
`/api/maverick-move` are OFF: the app logs `[rate-limit] … not configured` once per instance and
lets requests through. The game server's own limits (moves, chat, queue joins, challenges,
analysis, username checks, invite look-ups) use `REDIS_URL` and need nothing extra.
The limiter uses `PEXPIRE … NX` (Redis 7 semantics); this has not been verified against Upstash.

---

## 3. Chess Engine → Render

The engine is deployed as a **Docker** service. `chess-engine/Dockerfile` is the one
definition of its runtime: Python 3.11, the Python dependencies and Stockfish
(`apt-get install stockfish`). The root `render.yaml` only points Render at that file;
there is no build or start command to keep in sync, and nothing to install by hand.

### 3a. Create the service
**Blueprint (recommended):** [render.com](https://render.com) → New → Blueprint → connect the
repo. Render reads the root `render.yaml` and creates `gambit-engine` (it redeploys only when
`chess-engine/**` or `render.yaml` change).

**By hand:** New Web Service → connect the repo → **Language: Docker** →
**Dockerfile Path** `./chess-engine/Dockerfile` → **Docker Build Context Directory**
`./chess-engine` → **Health Check Path** `/health`. Leave the build and start commands empty.

An engine service created earlier with the native Python runtime must be recreated as Docker.

To run the same image locally:
```bash
docker build -t gambit-engine chess-engine
docker run --rm -p 8001:8001 --env-file chess-engine/.env gambit-engine
```

### 3b. Stockfish and `STOCKFISH_PATH`
`STOCKFISH_PATH` is the path of the Stockfish binary the engine starts.

| Where | Value |
|-------|-------|
| Docker / Render | **Do not set it.** The Dockerfile installs Stockfish and sets `STOCKFISH_PATH=/usr/games/stockfish` (where Debian puts it; that directory is not on `PATH`). The image build fails if the binary is missing. |
| macOS without Docker | unset: `brew install stockfish` puts `stockfish` on `PATH`, which is the default. |
| Debian/Ubuntu without Docker | `apt-get install stockfish`, then `STOCKFISH_PATH=/usr/games/stockfish`. |

If `GET /health` answers `"engine": "Engine unavailable"`, the binary was not found at that path.

### 3c. Environment variables (Render)
Read in `chess-engine/config.py`, once at startup. `render.yaml` declares the required variables and
the model download pair; values marked `sync: false` there are entered in the dashboard.

| Variable | Required | Default | What it does | Secret |
|---|---|---|---|---|
| `ENGINE_SHARED_SECRET` | **yes** | empty | Callers must send it as `X-Engine-Key`. While it is empty every endpoint except `GET /health` answers 503; a wrong key gets 401. Same value on Northflank and Vercel (`openssl rand -hex 32`). | yes |
| `SUPABASE_URL` | yes, for reviews | empty | Project URL. Used to check that a game exists and is completed, and to write its review. | no |
| `SUPABASE_SECRET_KEY` | yes, for reviews | empty | Secret key (`sb_secret_…`). Fallback: `SUPABASE_SERVICE_KEY`. Without URL and key, `POST /analyse-game` answers 503 "Game lookup unavailable" and no review is stored. | yes |
| `STOCKFISH_POOL_SIZE` | no | `1` (`render.yaml` sets `1`) | Number of Stockfish instances. Each is a separate process with its own NNUE network and hash table, so this is the biggest memory dial: keep `1` on the 512 MB free plan (ADR 0016; see 3f). | no |
| `STOCKFISH_THREADS` | no | `1` | UCI `Threads` sent to every instance. | no |
| `STOCKFISH_HASH_MB` | no | `16` | UCI `Hash` (MB) sent to every instance. | no |
| `MEMORY_LIMIT_MB` | no | `512` | The container's memory budget. One structured `memory_high` warning is logged each time usage crosses 80% of it (ADR 0017). Raise it with the plan. | no |
| `ENGINE_MAX_QUEUE` | no | `2 × STOCKFISH_POOL_SIZE` | Requests allowed to **wait** for an instance beyond those in use. Beyond it: 503 `{"detail":"Engine busy"}` with `Retry-After`. | no |
| `ENGINE_QUEUE_TIMEOUT_SECONDS` | no | `5` | Longest wait for an instance before 503 "Engine busy". Must be > 0 (the engine refuses to start otherwise). `GET /health` never waits; post-game reviews are checked when requested and then wait. | no |
| `STOCKFISH_PATH` | no | `stockfish` on `PATH` | Do not set on Render: the Dockerfile sets `/usr/games/stockfish` (3b). | no |
| `STYLE_MODEL_PATH` | no | `style_model.npz` (app directory) | Where the MAVERICK weights (numpy export, ADR 0015) are read from / downloaded to. | no |
| `MAVERICK_MODEL_URL` | no | empty | https URL to download the weights from when the file is missing (3e). Leave empty while `style_model.npz` ships in the image. Never put a token in it. | no |
| `MAVERICK_MODEL_SHA256` | with `MAVERICK_MODEL_URL` | empty | SHA-256 the downloaded file must have (3e). When set, a file already on disk must match it too. | no |
| `PORT` | set by Render | `8001` | The container listens on it (`uvicorn … --port ${PORT:-8001}` in the Dockerfile). | no |

`POST /analyze` accepts depths 1..20 only (`MIN_ANALYSIS_DEPTH` / `MAX_ANALYSIS_DEPTH` in
`config.py`; ADR F-063); the app asks for 18. These are constants, not variables.

Scores at the engine's HTTP boundary are always from **White's** point of view
(`services/perspective.py`, ADR F-060).

### 3d. Get the URL
After deploy, copy the URL e.g. `https://gambit-engine.onrender.com`. It is `GAMBIT_ENGINE_URL` on
Northflank and on Vercel (no trailing slash).

Set it **without a trailing slash** and in **both** the Production and Preview environments on
Vercel (Project → Settings → Environment Variables), together with `ENGINE_SHARED_SECRET`. A preview
deployment without them answers "Engine not configured".

Check it before you paste it anywhere:
```bash
curl -i https://<your-engine>.onrender.com/health     # 200 {"status":"ok","engine":"online"}
```
A `404` with the header `x-render-routing: no-server` (body `Not Found`) means no Render service
lives at that hostname (renamed, deleted or suspended service, or a typo). That is what MAVERICK
showed as "Not Found" (ADR 0009); `/api/maverick-move` now logs it as
`GAMBIT_ENGINE_URL does not point at a running engine` and the page says MAVERICK is offline.

> **Note**: Render free tier spins down after 15 min of inactivity. Upgrade to Starter ($7/mo) to keep it always-on.

### 3f. Render free plan: required settings

| Setting | Value | Why |
|---|---|---|
| Instance type | Free (512 MB, 0.1 CPU) or larger | |
| `STOCKFISH_POOL_SIZE` | `1` | Each Stockfish is a process with its own hash and NNUE network. Measured in CI under a 512 MiB limit (ADRs 0010, 0016; `chess-engine/scripts/mem_profile.py`): with one instance and the numpy model the container peaks at ~267 MiB, while the old torch image with two instances was killed before it answered `/health`. `render.yaml` sets `1`; a service created before this change keeps its old value until you change it in the dashboard or sync the Blueprint. |
| Health check path | `/health` | Public; also what the web app pings to wake the engine. It reports `memory_rss_mb` and `memory_peak_mb` (ADR 0017). |
| `ENGINE_SHARED_SECRET` | same value as Vercel and the game server | 401/403 otherwise (logged by the web app as a secret mismatch). |

**Cold starts.** After 15 idle minutes Render stops the instance; the next request waits while it
boots (~50 s on 0.1 CPU when the image still imported torch; ADR 0015 removed torch, so expect less,
not yet re-measured on Render). The web app copes (ADR 0009): the offline page
pings `GET /api/maverick-move` when it opens (which calls `/health`), each move request makes one
25-second attempt, the page retries a waking, busy or unreachable engine with backoff (2 s, 4 s, then
8 s) for up to a minute while it shows "Waking up the engine…", and only then shows a plain message
with Retry. To avoid cold starts entirely, use a paid instance.

The style model is loaded at startup, not lazily: every MAVERICK move needs it, so loading it on the
first move would only move the load into the first request's wait.

### 3e. The MAVERICK style model (`style_model.npz`)
The computer opponent's "plays like me" network runs in numpy, without torch (ADR 0015). The
runtime file is `chess-engine/style_model.npz` (about 26 MB, float32 arrays only). It is exported
from the training checkpoint `chess-engine/style_model.pt` by a dev-only script:

```bash
cd chess-engine && pip install -r requirements-dev.txt   # dev only: brings torch
python scripts/export_style_model.py                       # style_model.pt -> style_model.npz
python -m pytest -q tests/test_style_policy_equivalence.py # numpy == torch on 200+ positions
```

Both files are **tracked in git**. The image ships only `style_model.npz` (`.dockerignore` leaves
the `.pt` out), so nothing has to be uploaded: leave `MAVERICK_MODEL_URL` and
`MAVERICK_MODEL_SHA256` empty. Both variables now refer to the **`.npz`** file.

The download is the fallback for an image that does not contain the file (for example if the
weights are later taken out of git, or to roll out new weights without a commit):

1. Compute the checksum of the exact file you are going to host:
   ```bash
   shasum -a 256 style_model.npz        # Linux: sha256sum style_model.npz
   ```
2. Upload the file somewhere that serves it over **https** at a stable, direct URL (a
   `curl -L <url> -o check.npz` must give back the same bytes): a GitHub Release asset of this
   repository, a public Supabase Storage bucket, Cloudflare R2 / S3, or a Hugging Face model
   repository (`…/resolve/main/style_model.npz`). The URL must work without credentials; do not
   put a token in it.
3. On Render set `MAVERICK_MODEL_URL` to that URL and `MAVERICK_MODEL_SHA256` to the 64 hex
   characters from step 1, then redeploy.

At startup the engine downloads the file only if it is not already on disk (or if the file on
disk does not match the checksum), verifies the SHA-256 and only then loads it. Render's disk
is ephemeral, so this happens again after every deploy or restart. If the URL is set without
a checksum, the download fails, or the checksum does not match (the file is deleted), the
style model is **unavailable**: the engine still starts, `GET /style-move/health` answers
`{"model_loaded": false}`, `POST /style-move` answers 503, and `POST /computer-move` keeps
working with Stockfish's move instead of the style move. The reason is in the service log
(`style model unavailable (checksum_mismatch)` and similar).

---

## 4. Node Server → Northflank

### 4a. Create the service
Every setting (build, port 3001, health checks, Redis addon, secret group) is in
[`docs/deploy/northflank.md`](docs/deploy/northflank.md). In short: a Deployment service built from
`server/Dockerfile` with build context `/server` (`node:26-alpine`, `NODE_ENV=production`,
`npm ci --omit=dev`, runs as the unprivileged `node` user, `node server.js`). The Node version comes
from that file, not from a platform setting.

### 4b. Environment variables (game server)
Set them on the Northflank service, secrets through a secret group. Every variable is read in `server/src/config/env.js`, at the
moment it is used (not once at startup).

| Variable | Required | Default | What it does | Secret |
|---|---|---|---|---|
| `SUPABASE_URL` | **yes** | none | Project URL. Unset: the server logs `[supabase] FATAL` and every database call fails. | no |
| `SUPABASE_SECRET_KEY` | **yes** | none | Secret key (`sb_secret_…`), used for game rows, moves, chat, notifications, `apply_game_result` and token verification. Fallbacks, in order: `SUPABASE_SERVICE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. The startup log names the variable it used. | yes |
| `REDIS_URL` | **yes** | `redis://127.0.0.1:6379` | Redis for game state, queue, locks, rate limits, outbox and the Socket.IO adapter (section 2). `/readyz` fails while Redis does not answer. | yes (contains the password) |
| `CORS_ORIGINS` | **yes** in production | none | Comma-separated exact browser origins, e.g. `https://your-app.vercel.app,https://your-domain.com` (no wildcards, no path, no trailing slash). Guards HTTP CORS and the socket handshake. Outside production `http://localhost:3000` and `http://127.0.0.1:3000` are always added. | no |
| `CORS_PREVIEW_ORIGIN_REGEX` | no | unset | Your project's Vercel preview URLs only, e.g. `^https://gambit-[a-z0-9-]+-yourteam\.vercel\.app$`. Must start with `^https://` and end with `\.vercel\.app$`, and must not match other people's `*.vercel.app` hosts. | no |
| `FRONTEND_URL` | deprecated | unset | One origin, read only when `CORS_ORIGINS` is not set. | no |
| `GAMBIT_ENGINE_URL` | **yes** | `http://localhost:8001` | Engine base URL (section 3d). Fallback: `ENGINE_URL` (deprecated, logs a warning). In production a missing URL logs a warning. | no |
| `ENGINE_SHARED_SECRET` | **yes** | unset | Sent to the engine as `X-Engine-Key`. Unset: the server does not call the engine (no analysis, no game review) and logs a warning in production. Same value as on Render. | yes |
| `SOCKET_ADAPTER` | no | `redis` | `redis`: Socket.IO rooms and broadcasts span every replica through Redis Streams. `none`: in-process only, for a single local instance. | no |
| `LOG_LEVEL` | no | `info` | pino level: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. | no |
| `ERROR_WEBHOOK_URL` | no | unset | `https://` webhook that gets one JSON POST per fatal error, HTTP 500, socket `internal_error`, failed token verification, rating-function error and stuck game result (`text`/`content` summary for Slack/Discord, plus `error`, `context`, `release`). At most 20 a minute; credential-like context keys are redacted. A non-https URL (other than localhost) is ignored with a warning. Unset: errors are only logged. | yes |
| `PORT` | no | `3001` | Leave unset, or set it to the Northflank service port (3001). | no |
| `NODE_ENV` | set by the Dockerfile | `production` | Turns on the production checks above. Do not override. | no |
| `GIT_COMMIT_SHA` | no | unset | The `release` field of error reports. Legacy name: `RAILWAY_GIT_COMMIT_SHA` (still read; rename it). | no |

A missing `CORS_ORIGINS` in production, or an unsafe `CORS_PREVIEW_ORIGIN_REGEX`, does not stop the
process from starting: the origin check runs per request and throws, so every HTTP request
(including `/readyz`) and every socket handshake fails, and the readiness probe keeps the new
instance out of traffic (4e). Fix the variable and redeploy.

### 4b-2. Running more than one replica
The game server keeps no game state in process memory: games, the matchmaking queue, pending
challenges and rematches live in Redis; moves and endings are compare-and-set writes; the clock
ticker takes a per-game Redis lock; Socket.IO rooms span replicas via the Redis Streams adapter.
A test plays a full game with White and Black on two different instances over one Redis
(`server/__tests__/integration/twoInstances.test.js`). It is therefore safe to raise the
instance count, **after** all of the following:

1. `SOCKET_ADAPTER` is unset or `redis` on every replica.
2. Redis supports Lua (`EVAL`) and Streams (`XADD`/`XREAD BLOCK`). The Northflank Redis addon and Redis ≥ 6.2
   do. Upstash supports both, but every blocking `XREAD` counts as a command: with two or more
   replicas, the Northflank Redis addon (or a fixed-price Upstash plan) is the cheaper choice.
3. Clients connect with the WebSocket transport only (`frontend/lib/socket/connection.ts`; the
   server also accepts only `websocket`), so no sticky sessions are needed. Keep an old web app
   from talking to a multi-replica server: deploy the web app first, then scale.
4. Start with 2 replicas, run the two-replica manual test in section 6, then scale further.

Rollback: scale to 1 replica first, then deploy the previous build. The `{mm}:*` and `clocktick:*`
keys expire on their own; players who were in the queue must search again.

### 4b-3. Game results the database did not take (result outbox)
If Supabase is unreachable when a game ends, the server retries the `games` row 3 times, then
keeps it in Redis (`{outbox}:item:<gameId>`) and a worker on one replica writes it later (every
5 s, backoff 5 s doubling to 5 min) and then rates the game. Each try is logged
(`[outbox] game <id>: ...`). After 12 failed tries, or one hour, the item is **parked**: a
`fatal` log line `[outbox] game <id>: result still not persisted after N re-drives; parked for an
operator` (and an error report if `ERROR_WEBHOOK_URL` is set). Parked items are kept until
someone acts:

```
redis-cli -u "$REDIS_URL" ZRANGE '{outbox}:parked' 0 -1          # which games
redis-cli -u "$REDIS_URL" GET '{outbox}:item:<gameId>'            # the row, last error, attempts
# Fix the cause, then queue it again (one more try; it parks again if it still fails):
redis-cli -u "$REDIS_URL" ZREM '{outbox}:parked' '<gameId>'
redis-cli -u "$REDIS_URL" ZADD '{outbox}:due' 0 '<gameId>'
```

Re-driving is safe to repeat: the row is written only while it is still `active`, and the rating
function applies a game once (`games.rated_at`).

### 4c. Get the URL
The public URL of the service's port 3001 (or your custom domain), e.g. `https://gambit-server.example.com`.
This becomes `NEXT_PUBLIC_SOCKET_URL` on Vercel.

### 4d. Verify
Hit `https://gambit-server.example.com/readyz`: it should return `200` with
`{ "ready": true, "checks": { "redis": "ok", "supabase": "ok" } }`. `/livez` (and the older
`/api/health`) answer `{ "status": "ok" }` while the process is up. Every response carries an
`X-Request-Id` (a sane incoming one is kept); the server logs it and forwards it to the engine and
Supabase.

### 4e. Healthcheck and shutdown
Northflank probes (`docs/deploy/northflank.md` §3): **liveness** on `/api/health`, which only says
the process is up, so a Redis or Supabase outage never restarts healthy instances; **readiness** on
`/readyz` (NODE-21, ADR F-071), which answers 200 only when Redis answers `PING` and Supabase a
one-row query, each within 2 s. **While Redis or Supabase is down, an instance gets no traffic;
this is intended** (a replica that cannot reach Redis cannot run games).

On `SIGTERM` (a redeploy or scale-down) the server answers `/readyz` with 503 `draining`, stops its
timers, tells clients `server_shutdown` so they reconnect (to another replica if there is one), and
exits within a 20 s drain window. An uncaught exception or unhandled rejection is logged as `fatal`
and the process exits so Northflank restarts the container.

---

## 5. Frontend → Vercel

### 5a. Import Project
1. [vercel.com](https://vercel.com) → New Project → Import from GitHub
2. **Root Directory**: `frontend`. Vercel detects Next.js; there is no `vercel.json` and no build
   setting to change.
3. Node version: 26.x, read from `frontend/package.json` `engines`. If the project pins a Node version
   in its settings, set it to 26.x.

### 5b. Environment variables (Vercel)
**Settings → Environment Variables**, for **Production** and **Preview** (and **Development** if you use
`vercel dev`). `NEXT_PUBLIC_*` values are compiled into the browser bundle at build time: changing one
needs a redeploy (5d). Everything without the prefix stays on the server (`frontend/lib/server/**`
is `server-only`).

| Variable | Required | Default | What it does | Secret |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **yes** | none | Supabase project URL (browser and server clients). | no |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **yes** | none | Publishable key (`sb_publishable_…`). Fallback: `NEXT_PUBLIC_SUPABASE_ANON_KEY`. An `sb_secret_` value here is refused with an error. | no (public by design) |
| `SUPABASE_SECRET_KEY` | **yes** | none | Secret key (`sb_secret_…`) for the route handlers' admin client (signup, games, friends, notifications, leaderboard, profile reads). Fallbacks, in order: `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_KEY`. **Never** with `NEXT_PUBLIC_`. | yes |
| `NEXT_PUBLIC_SOCKET_URL` | **yes** | `http://127.0.0.1:3001` | Game server URL (section 4c): the socket, `/api/analysis/engine`, the username check and invite look-ups. | no |
| `NEXT_PUBLIC_SITE_URL` | **yes** in production | Vercel's production domain, else `http://localhost:3000` | Public origin of the web app (e.g. `https://gambit.example`): canonical links, Open Graph / Twitter image URLs, `robots.txt` and `sitemap.xml` (ADR F-114). Only an http(s) origin is used; anything else falls back. | no |
| `GAMBIT_ENGINE_URL` | yes, for "play the computer" | `http://localhost:8001` | Engine URL, used by `/api/maverick-move` only. Fallback: `ENGINE_URL`. | no |
| `ENGINE_SHARED_SECRET` | yes, for "play the computer" | unset | Sent to the engine as `X-Engine-Key`. Unset: `/api/maverick-move` answers 503 "Engine not configured". Same value as on Render. | yes |
| `UPSTASH_REDIS_REST_URL` | **yes** in production | unset | Upstash REST URL for the rate limits (2b). Either Upstash variable unset: rate limits are off. | no (server-only) |
| `UPSTASH_REDIS_REST_TOKEN` | **yes** in production | unset | Upstash REST read-write token (2b). | yes |

Avatars from `*.supabase.co` and `lh3.googleusercontent.com` are optimized by `next/image`; the list is
`frontend/lib/imageHosts.json` (other hosts render unoptimized). Add a host there, not in `next.config.js`.

### 5c. Deploy
Click **Deploy**. First build takes ~2 min.

After deploy, copy your Vercel URL (e.g. `https://gambit.vercel.app`) and:
- Add it to `CORS_ORIGINS` on Northflank (exact origin, no trailing slash)
- Update Supabase **Auth → URL Configuration**: Site URL, and `https://<your-app>/auth/callback` in Redirect URLs

### 5d. Redeploy after updating env vars
Any time you change env vars in Vercel → **Deployments → Redeploy** the latest deployment.

---

## 6. Post-Deploy Verification Checklist

`scripts/test-deployment.sh` checks the engine's `/health`, the server's `/api/health` and
`/api/matchmaking/status`; point it at production with
`TEST_ENGINE_URL=https://… TEST_SERVER_URL=https://… scripts/test-deployment.sh`. Then by hand:

```
[ ] GET https://gambit-server.example.com/readyz → 200 { "ready": true, … }
[ ] GET https://gambit-engine.onrender.com/health → { "status": "ok", "engine": "online" }
[ ] https://gambit.vercel.app/ → intro animation plays
[ ] Sign up new account → redirected to /lobby, profile created in Supabase
[ ] Log in → navbar shows avatar, no flash of "Log In" buttons
[ ] /lobby → online count shows correctly
[ ] Play → matchmaking finds game, board loads
[ ] Make moves → clocks count down correctly
[ ] Disconnect tab → opponent sees countdown banner that actually decrements
[ ] Game ends → rating change shown, review appears on the result page
[ ] /lobby → Generate Invite Link works, /join/[token] loads correctly
[ ] Challenge notification → appears top-right, auto-dismisses after 30s
[ ] Rematch request → appears bottom-right toast
[ ] /profile/[username] → shows stats, games list, online dot
[ ] /analysis → engine evaluation works
[ ] /offline → the computer opponent answers moves
[ ] /leaderboard → shows ranked players
[ ] Two replicas: open two browsers with two accounts until the Northflank logs show them on
    different replicas (pino `socketId`/hostname), then play a game to the end: moves, clocks,
    chat, resign and rematch reach both sides; one rating change; /readyz is 200 on both
[ ] Two replicas: restart one replica mid-game → its player reconnects to the other and the game
    continues (clocks did not run twice)
```

---

## 7. Common Issues

### Socket connection fails, or requests answer 403 `origin_not_allowed`
The browser's origin is not in `CORS_ORIGINS` on Northflank. It must match exactly (`https://`, host,
no trailing slash). Preview deployments need `CORS_PREVIEW_ORIGIN_REGEX`.

### Every request to the game server fails with a 500 and the deploy never goes live
`CORS_ORIGINS` is missing in production, or `CORS_PREVIEW_ORIGIN_REGEX` was refused. The error names
the variable (`[config] CORS_ORIGINS is required in production` / `CORS_PREVIEW_ORIGIN_REGEX …`).

### "Engine unavailable" on analysis
Render free tier spun down. Wait 30s for cold start, or upgrade to Starter plan. If it stays
that way, Stockfish was not found: see section 3b (`STOCKFISH_PATH`).

### "Engine busy" (503)
Every Stockfish instance is in use and the wait queue is full. Raise `STOCKFISH_POOL_SIZE` (and the
instance size) or `ENGINE_MAX_QUEUE` on Render.

### No analysis or game review at all
`ENGINE_SHARED_SECRET` is missing on Northflank or differs from Render's value (the engine answers 401),
or `GAMBIT_ENGINE_URL` points at the wrong host. In production the server logs a `[config]` warning
for a missing secret or URL.

### The computer opponent plays, but not "like me"
`GET /style-move/health` (with the `X-Engine-Key` header) answers `{"model_loaded": false}`:
the style model is unavailable and MAVERICK is playing Stockfish's moves. See section 3e.

### Profile not created after signup
Check Supabase Table Editor → `profiles`. If empty after signup, verify `SUPABASE_SECRET_KEY` (or the
legacy `SUPABASE_SERVICE_ROLE_KEY`) is set correctly in Vercel env vars.

### Redis connection errors in the game server logs
Make sure `REDIS_URL` uses `rediss://` (TLS) for Upstash. For the Northflank Redis addon, `REDIS_URL`
must be the alias of its `REDIS_MASTER_URL` (`rediss://` when the addon has TLS on).

### Invite link generates but /join/[token] shows "not found"
Invite tokens live in `public.game_invites` (written by the web app with the secret key, read by the
game server). Check that `20261112100100_game_invites_expand.sql` is applied and that both services
use the same Supabase project. Only games that are still `waiting` have an invite page.

### Avatar upload fails
The `avatars` Storage bucket is missing or does not allow uploads (section 1c).

---

## 8. CI and Security Checks (GitHub)

| Workflow (file) | Job names (status checks) | When |
|---|---|---|
| Tests (`tests.yml`) | `Server (Node)`, `Frontend (Next.js)`, `Chess engine (Python)`, `Database (Supabase)` | push to `main`/`preprod`, every PR, manual |
| CodeQL (`codeql.yml`) | `CodeQL (javascript-typescript)`, `CodeQL (python)` | push to `main`/`preprod`, every PR, Mondays, manual |
| Dependency audit (`dependency-audit.yml`) | `Dependency audit` | push, PR, Mondays, manual |
| Schema drift (`schema-drift.yml`) | `Schema drift (Supabase)` | daily, manual (needs secrets, 8c) |

The jobs use Node from `.nvmrc` (26) and Python 3.11. `Server (Node)` runs ESLint,
dependency-cruiser, Prettier, the lint-baseline ratchet, Jest against a real `redis:7-alpine`
service, and the self-tests in `scripts/`. `Frontend (Next.js)` runs `tsc`, ESLint, Prettier, the
ratchet, Jest and a production `next build` with placeholder values. `Chess engine (Python)` runs
Ruff and pytest (Stockfish is faked). `Database (Supabase)` starts a local Supabase stack, applies
every migration to an empty database (`supabase db reset`) and runs the pgTAP tests (`supabase test db`).

### 8a. Repository settings (one-time, owner)
1. **Settings → Advanced Security**: enable **Dependency graph**, **Secret scanning** and **Push protection** (SEC-10). Leave **Dependabot security updates** off: automatic dependency PRs are disabled by decision F-095. **Dependabot alerts** may be on (they notify, they do not open PRs).
2. **Code scanning → CodeQL analysis**: leave it on **Advanced** (the repo ships `.github/workflows/codeql.yml`). If "Default" setup is switched on, GitHub rejects the workflow's uploads.
3. **Rulesets** for `main` and `preprod`: require `Server (Node)`, `Frontend (Next.js)`, `Chess engine (Python)`, `Database (Supabase)`, `Dependency audit`, `CodeQL (javascript-typescript)` and `CodeQL (python)`. Do not require `Schema drift (Supabase)` (it runs on a schedule).

**No automatic dependency PRs (F-095).** There is no `.github/dependabot.yml`: dependencies are upgraded
by hand, in a branch with tests, when the `Dependency audit` check (below) fails or a feature needs a
newer version. To see what is outdated: `npm outdated` in `server/` and `frontend/`, and
`pip list --outdated` in the engine's venv.

### 8b. Dependency audit and approved exceptions (SEC-11)
The `Dependency audit` check fails when:
- `server` or `frontend` has a **high or critical** advisory in its production dependencies (`npm audit --omit=dev --audit-level=high`);
- `chess-engine` has **any** known vulnerability (`pip-audit -r requirements.txt`; pip-audit reports no severity, so it cannot be limited to high/critical).

Run it locally from the repo root (no `npm install` needed; the pip audit needs `pip install pip-audit`):
```bash
node scripts/dependency-audit.js npm server
node scripts/dependency-audit.js npm frontend
node scripts/dependency-audit.js pip chess-engine
```

The fix is to upgrade the dependency. When that is not possible yet, add an exception to `.github/dependency-audit-allowlist.json` in a reviewed PR:
```json
{
  "exceptions": [
    {
      "id": "GHSA-xxxx-xxxx-xxxx",
      "scope": "server",
      "reason": "Why it is not exploitable here, or why the fix cannot ship yet.",
      "approvedBy": "github-handle",
      "expires": "2026-12-31"
    }
  ]
}
```
Every field is required. `scope` is `server`, `frontend` or `chess-engine` (one entry per package tree), and `expires` may be at most 90 days ahead. An expired or incomplete entry fails the check; an entry that no longer matches a finding only warns, so delete it once the upgrade lands.

Prefer upgrading (or removing) the direct dependency that pulls a vulnerable package; use an npm `overrides` entry only when no direct upgrade exists, and record why and when it can go. The audit went green on 2026-11-14 with an empty allow-list and no `overrides` (socket.io/socket.io-client 4.8.4, zod 4, nanoid 3.3.20, axios removed from the server, FastAPI 0.162 with Starlette ≥ 1.3.1 in the engine). Each service must be redeployed (the engine image rebuilt) for a dependency fix to reach production.

### 8c. GitHub repository secrets
Only the schema drift check uses secrets. Tests, CodeQL and the dependency audit need none (the
frontend build in CI uses placeholder values written in `tests.yml`).

| Secret | Required | What it is | Used by |
|---|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | for the drift check | Personal access token from supabase.com → Account → Access Tokens | `schema-drift.yml` |
| `SUPABASE_DB_PASSWORD` | for the drift check | The project's database password | `schema-drift.yml` |
| `SUPABASE_PROJECT_REF` | for the drift check | The project ref (the id in the project URL) | `schema-drift.yml` |

Until all three are set the drift job passes with a "skipped" notice.

---

## 9. Check for Schema Drift (Supabase)

Drift means the hosted database no longer matches `supabase/migrations`: somebody changed it in the dashboard or SQL Editor, or a merged migration was never applied. The check is read-only.

**In CI:** the `Schema drift` workflow (job `Schema drift (Supabase)`) runs daily and from **Actions → Schema drift → Run workflow**. It needs the three repository secrets from section 8c and passes with a "skipped" notice until all are set. It is not a PR check (it needs secrets), so do not add it to a ruleset's required checks.

**By hand** (needs the Supabase CLI and Docker running):
```bash
supabase login                      # once
supabase link <project-ref>         # once per clone; asks for the database password
scripts/schema-drift.sh             # exit 0 = no drift, 1 = drift (prints the SQL), 2 = could not check
```
The script runs `supabase db diff --remote --schema public` (`--linked` on CLI 2.x) and fails when the diff contains SQL. Set `SCHEMA_DRIFT_SCHEMAS=public,other` to compare more schemas. It also prints `supabase migration list --remote` for information.

**When drift is found**
1. Read the printed SQL: it is what would turn the migrations' schema into the remote's.
2. If the remote change should stay, capture it: `supabase migration new <name>`, put the SQL in the new file, add pgTAP tests where it touches RLS or functions, and open a PR to `preprod`.
3. If it should not stay, write a migration that reverts it and ship that the same way.
4. If the SQL shows a repo migration that was never applied, apply it through the normal migration deploy, not by pasting it into the SQL Editor.
5. Never fix drift by editing the remote by hand, and never edit an already-applied migration file (SEC-08). If only the history table disagrees (`migration list` shows a version on one side), reconcile it with `supabase migration repair`.

> Not yet verified: the script and workflow follow the Supabase CLI v3.1.0 reference but have not been run against a real project. Confirm the first manual run before relying on the schedule.

### 9a. Unapplied migrations (`npm run db:drift`, local only)

Schema drift (above) compares table definitions. `npm run db:drift` answers a narrower question: is every file in `supabase/migrations` recorded as applied in the linked database, and is nothing recorded there that the repo lacks? It runs `supabase migration list --remote` (read-only) and exits `0` in sync, `1` on drift, `2` when it cannot check.

It runs **only on a developer machine**, never in CI against production (ADR 0003). Steps, what each result means, and what to do about drift: [docs/runbooks/migration-drift.md](docs/runbooks/migration-drift.md).

---

## 10. Re-run Stored Game Reviews (after the evaluation-perspective fix)

Reviews written before the ENG-PERSPECTIVE fix (ADR F-060) scored every White move wrongly (1.e4 showed as "Inaccuracy") and drew White's moves upside down on the eval graph. `chess-engine/scripts/rereview_games.py` rebuilds the stored reviews of completed games. It writes only the review columns (`white_accuracy`, `black_accuracy`, `white_move_classifications`, `black_move_classifications`, `critical_moments`), only on rows whose `status` is `completed`, and never ratings, results or statuses.

Run it once after the fix is deployed, from a shell on the engine service (Render → the engine → **Shell**), which already has `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `STOCKFISH_PATH`:
```bash
cd /app                                                   # chess-engine/ when run locally
python -m scripts.rereview_games --limit 20               # DRY RUN: prints what would change, writes nothing
python -m scripts.rereview_games --apply --concurrency 2  # writes the new reviews
```
Options: `--since 2026-11-01` (games that ended at or after that time; games without `ended_at` are skipped by it), `--limit N` (newest first), `--game-id <uuid>` (repeatable), `--concurrency N` (1–8, default 2; each worker holds one Stockfish instance, so keep it at or below `STOCKFISH_POOL_SIZE` while the service is serving players). Each game takes a depth-18 Stockfish pass per move, so a large backfill takes a while: start with `--limit`, then widen. Exit code 0 = no failures, 1 = some games failed (listed; rerun with `--game-id`), 2 = Supabase not configured. Re-running is safe: an unchanged review is not rewritten.
