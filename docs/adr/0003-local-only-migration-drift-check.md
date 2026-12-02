# 0003. Migration drift is checked locally, not in CI against production

- Status: accepted (supersedes F-172)
- Date: 2026-12-03
- PR: fix/landing-500 (#60)

## Context

The first version of this PR added a CI job that queried production's migration history through
the Management API with an access token. The owner's brief: the check must **not** run in CI
against prod. It must use `supabase migration list --remote` and exit non-zero on drift.

## Decision

- Revert the CI job, `scripts/pending-migrations.js` and `npm run check:migrations`.
- Add `scripts/check-migration-drift.js` (`npm run db:drift`). It runs
  `supabase migration list --remote --output-format json`, which is read-only, and compares both
  sides. Exit codes: 0 in sync, 1 drift, 2 could not check.
- Its unit tests run in CI with a fake `supabase` binary (`SUPABASE_BIN`), so the logic is
  covered without any production credential.
- Runbook: `docs/runbooks/migration-drift.md`. DEPLOY.md §9a links to it.

## Consequences

- No production database credential lives in GitHub for this check.
- Drift is found only when someone runs it. The runbook lists when to run it: before and after
  each migration deploy, and on a `PGRST205` log.
- Checked on 2026-12-03 against the linked project: 25/25 applied, exit 0.
