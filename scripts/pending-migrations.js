#!/usr/bin/env node
'use strict';

// Pending migrations (ADR F-172, SEC-08): which files in supabase/migrations have NOT been applied
// to the linked Supabase project? Production once served 500s because `user_preferences` was in the
// repo but not in the database; this check names such migrations before users find them.
//
// Read-only. It runs one SELECT on `supabase_migrations.schema_migrations` (the history table the
// Supabase CLI writes on `db push`) through the Management API, so it needs no Docker, no database
// password and no CLI. It never applies, repairs or edits anything.
//
// Usage (repo root):   node scripts/pending-migrations.js
// Environment:
//   SUPABASE_ACCESS_TOKEN   personal access token (supabase.com/dashboard/account/tokens)
//   SUPABASE_PROJECT_REF    project ref (the id in the project URL)
// Exit codes: 0 all applied, 1 pending migrations (listed), 2 the check could not run.

const fs = require('node:fs');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'supabase', 'migrations');
const API = 'https://api.supabase.com/v1';
const HISTORY_SQL = 'select version from supabase_migrations.schema_migrations order by version';
const TIMEOUT_MS = 20_000;

/** `{ version, file }` of every migration file, oldest first (version = the leading digits). */
function localMigrations(dir = MIGRATIONS_DIR) {
    return fs
        .readdirSync(dir)
        .filter((file) => /^\d+_.*\.sql$/.test(file))
        .map((file) => ({ version: file.split('_')[0], file }))
        .sort((a, b) => a.version.localeCompare(b.version));
}

/** The local migrations whose version is not in `applied` (an iterable of version strings). */
function pendingMigrations(local, applied) {
    const done = new Set([...applied].map(String));
    return local.filter((m) => !done.has(m.version));
}

/** Applied versions of the project, read through the Management API's read-only query endpoint. */
async function appliedVersions({ token, ref, fetchImpl = fetch }) {
    const res = await fetchImpl(`${API}/projects/${encodeURIComponent(ref)}/database/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: HISTORY_SQL, read_only: true }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Management API answered ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('unexpected Management API response');
    return rows.map((row) => String(row.version));
}

/** The report lines and exit code for a comparison. */
function report(local, applied) {
    const pending = pendingMigrations(local, applied);
    if (pending.length === 0) {
        return { code: 0, lines: [`pending-migrations: OK, all ${local.length} migrations are applied.`] };
    }
    return {
        code: 1,
        lines: [
            `pending-migrations: ${pending.length} of ${local.length} migrations are NOT applied to the linked database:`,
            ...pending.map((m) => `  - ${m.file}`),
            'pending-migrations: apply them with the normal deploy (`supabase db push`), never by hand (SEC-08).',
        ],
    };
}

async function main(env = process.env, out = console) {
    const token = env.SUPABASE_ACCESS_TOKEN;
    const ref = env.SUPABASE_PROJECT_REF;
    if (!token || !ref) {
        out.error('pending-migrations: set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF');
        return 2;
    }
    let applied;
    try {
        applied = await appliedVersions({ token, ref });
    } catch (e) {
        // The token is never printed; the error message carries only the status.
        out.error(`pending-migrations: could not read the migration history (${e.message}); state UNKNOWN`);
        return 2;
    }
    const { code, lines } = report(localMigrations(), applied);
    for (const line of lines) (code === 0 ? out.log : out.error)(line);
    return code;
}

if (require.main === module) {
    main().then((code) => process.exit(code));
}

module.exports = { localMigrations, pendingMigrations, appliedVersions, report, main };
