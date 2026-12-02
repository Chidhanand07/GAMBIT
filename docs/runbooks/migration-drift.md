# Runbook: migration drift (`npm run db:drift`)

**What it checks.** Whether every migration in `supabase/migrations/` is recorded as applied in
the linked Supabase project, and whether the project records any migration the repo does not have.
It compares migration *history* only. For table-definition drift, use `scripts/schema-drift.sh`
(DEPLOY.md §9).

**Where it runs.** On a developer machine, by hand. It is deliberately **not** a CI job: CI would
need production database credentials, and a check that cannot change anything does not justify
holding them (ADR 0003, SEC-08).

## Run it

```bash
supabase login                 # once per machine
supabase link --project-ref <project-ref>   # once per clone; asks for the database password
npm run db:drift               # from the repo root
# another target: npm run db:drift -- --remote=<ref|branch|url>
```

The script runs `supabase migration list --remote --output-format json`. That command only reads
`supabase_migrations.schema_migrations`. The script prints migration versions, never a URL,
password or key.

| Exit | Output | Meaning |
|---|---|---|
| 0 | `✓ every migration … is applied, and nothing else is` | In sync. |
| 1 | `✗ not applied to the database (n): …` | A merged migration was never deployed. |
| 1 | `✗ applied in the database but missing from supabase/migrations (n): …` | Someone applied SQL that never reached the repo, or a migration file was renamed or deleted. |
| 2 | `could not list migrations` / `could not read the CLI output` | No CLI, project not linked, wrong password, or the network is down. Nothing was checked. |

## When it reports drift

- **Not applied.** Deploy it through the normal release path (`supabase db push` run by the
  owner, after review). Never paste the SQL into the dashboard SQL editor.
- **Missing from the repo.** Find out what ran. If the change should stay, capture it with
  `supabase migration new <name>` and open a PR. If the history row is wrong but the schema is
  right, reconcile it with `supabase migration repair`. Do this only after reading the CLI help,
  because it rewrites the history table.
- Never edit an applied migration file, and never "fix" drift by hand in the remote database
  (SEC-08).

## When to run it

- Before and after every production migration deploy.
- When a page or API logs `[api/settings] preferences unavailable` with code `PGRST205` (missing
  table): that log usually means a migration was not applied (ADR 0002).
