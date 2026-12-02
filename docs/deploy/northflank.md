# Game server on Northflank

The game server (`server/`) runs on Northflank from `server/Dockerfile`. This page lists the
service settings. The full meaning of each variable is in [`DEPLOY.md` §4b](../../DEPLOY.md#4b-environment-variables-game-server),
and what the server does on start, on `SIGTERM` and when Redis or Supabase is down is in §4e.
`server/__tests__/config/northflank.test.js` checks the port and health path below against the code.

## 1. Service

Create a **Deployment service** that builds from the GitHub repository:

| Setting | Value |
|---|---|
| Repository / branch | this repository, `main` |
| Build type | Dockerfile |
| Build context | `/server` |
| Dockerfile location | `/server/Dockerfile` |
| Instances | 1 to start (see DEPLOY.md §4b-2 before scaling) |

The Dockerfile pins the Node major (`node:26-alpine`, NODE-01), installs with `npm ci --omit=dev`,
runs as the unprivileged `node` user and starts `node server.js`, so `SIGTERM` reaches the process.

## 2. Networking

| Setting | Value |
|---|---|
| Port | `3001`, protocol **HTTP**, **public** |
| `PORT` variable | leave unset (the server listens on 3001), or set it to `3001`; it must match the port above |

The public URL Northflank gives the port (or your custom domain) becomes `NEXT_PUBLIC_SOCKET_URL`
on Vercel. WebSockets need no extra setting: clients connect with the WebSocket transport only.

## 3. Health checks

| Probe | Type | Path | Port | Notes |
|---|---|---|---|---|
| Liveness | HTTP | `/api/health` | 3001 | Answers `{"status":"ok"}` while the process is up. It does not touch Redis or Supabase, so an outage of either never restarts healthy instances. |
| Readiness (recommended) | HTTP | `/readyz` | 3001 | 200 only when Redis answers `PING` and Supabase a one-row query (2 s each) and the process is not draining (NODE-21). While it fails, Northflank sends no traffic to the instance. |

Use an initial delay of about 10 s and a period of 10 s. If you configure only one probe, use
`/api/health`.

## 4. Redis

Create a **Redis addon** in the same project. Northflank exposes its connection string as
`REDIS_MASTER_URL`. Link the addon to a **secret group** attached to this service and give
`REDIS_MASTER_URL` the alias **`REDIS_URL`** (the server reads only `REDIS_URL`). Use the TLS
URL (`rediss://`) if the addon has TLS on.

## 5. Environment variables

Put the secrets in a secret group, not in the service's plain variables.

| Variable | Value | Secret |
|---|---|---|
| `SUPABASE_URL` | the Supabase project URL | no |
| `SUPABASE_SECRET_KEY` | the Supabase secret key (`sb_secret_…`) | **yes** |
| `REDIS_URL` | alias of the addon's `REDIS_MASTER_URL` (section 4) | **yes** |
| `CORS_ORIGINS` | the exact browser origins, comma-separated, e.g. `https://your-app.vercel.app` (no trailing slash, no wildcard) | no |
| `GAMBIT_ENGINE_URL` | the engine's Render URL, e.g. `https://your-engine.onrender.com` (no trailing slash) | no |
| `ENGINE_SHARED_SECRET` | the same value as on Render and Vercel (`openssl rand -hex 32`) | **yes** |
| `GIT_COMMIT_SHA` | optional: the deployed commit, sent as `release` in error reports | no |

Optional: `CORS_PREVIEW_ORIGIN_REGEX`, `LOG_LEVEL`, `ERROR_WEBHOOK_URL`, `SOCKET_ADAPTER`
(DEPLOY.md §4b). Do not set `NODE_ENV`; the Dockerfile sets `production`.

### Legacy variable names

The code still accepts these old names, but they will be removed: rename them before the end of 2026.

| Old name (still read) | New name | Where |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` (and `SUPABASE_SERVICE_KEY`) | `SUPABASE_SECRET_KEY` | game server and Vercel (both names); engine (`SUPABASE_SERVICE_KEY`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel |
| `ENGINE_URL` | `GAMBIT_ENGINE_URL` | game server, Vercel |
| `RAILWAY_GIT_COMMIT_SHA` | `GIT_COMMIT_SHA` | game server |

## 6. Verify

1. `GET https://<service-url>/api/health` → `200 {"status":"ok"}`.
2. `GET https://<service-url>/readyz` → `200 {"ready":true,"checks":{"redis":"ok","supabase":"ok"}}`.
   A 503 names the check that failed.
3. Open the web app, sign in and start a game: the browser console shows no socket errors, and
   the service logs show the handshake.

## 7. Shutdown and restarts

On `SIGTERM` (a redeploy or scale-down) the server answers `/readyz` with 503 `draining`, tells
clients `server_shutdown` so they reconnect, and exits within 20 s. That fits inside the default
30 s termination grace period; do not lower the grace period below 25 s. A fatal error exits the
process and Northflank restarts the container.

The server trusts one proxy hop for the client IP used by rate limits (`server/src/http/app.js`).
Northflank's load balancer is that hop; if you put another proxy (a CDN) in front, raise it.
