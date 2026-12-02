# 0013. The game server's deploy config lives in docs/deploy/northflank.md

- Status: accepted
- Date: 2026-12-03

## Context

The game server moved from Railway to Northflank. `server/railway.toml` (Dockerfile builder and
`healthcheckPath = "/readyz"`, ADR F-071) and `server/__tests__/config/railway.test.js` describe a
platform that is no longer used. Northflank has no config file in the repository that fits this
setup: the service is configured in its dashboard.

## Decision

- Delete `server/railway.toml` and its test.
- Document the service in `docs/deploy/northflank.md`:
  - build from `server/Dockerfile` with context `/server`, port 3001;
  - liveness probe `/api/health`, readiness probe `/readyz`;
  - `REDIS_URL` as the alias of the Redis addon's `REDIS_MASTER_URL`;
  - the variables and the legacy-name list.
- Replace the deleted test with `server/__tests__/config/northflank.test.js`. It checks that the
  documented probes are routes of the app, that readiness is `/readyz`, and that the documented port
  is the server's default and the port the image exposes. `nodeRuntime.test.js` now checks that the
  guide builds from the pinned Dockerfile. The checks the old test made still exist, now against
  the new source.
- The release tag reads `GIT_COMMIT_SHA` first and the legacy `RAILWAY_GIT_COMMIT_SHA` second.
- Liveness uses `/api/health`, not `/readyz`. Northflank's liveness failures restart the container,
  and restarting every instance because Redis or Supabase is briefly down would turn a dependency
  outage into a full one. Readiness keeps `/readyz`, which is what ADR F-071 wanted: no traffic to
  an instance that cannot run games.

## Consequences

- Dashboard settings can drift from the guide; the tests only pin the guide to the code.
- Historical reports under `docs/fixes/` and `docs/refactor/` still say Railway. They are records
  and stay as written. The rulebook (`docs/ENGINEERING_RULES.md`, NODE-19/NODE-21/SEC-10) also names
  Railway; changing binding rule text is left to a rules PR.
- Legacy variable names (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_KEY`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ENGINE_URL`, `RAILWAY_GIT_COMMIT_SHA`) are still read. Rename
  them on every host before the end of 2026, then remove the fallbacks.
