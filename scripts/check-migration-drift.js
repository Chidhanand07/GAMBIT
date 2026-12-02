#!/usr/bin/env node
'use strict';

/**
 * Migration drift check — LOCAL ONLY, never in CI against production (ADR 0003, SEC-08).
 *
 *   npm run db:drift            # the linked project (supabase link must have been run)
 *   npm run db:drift -- --remote=<ref|branch|url>
 *
 * Runs `supabase migration list --remote --output-format json` (read-only: it lists the
 * migration history, it changes nothing) and compares supabase/migrations with the versions
 * the database has recorded.
 *
 * Exit codes: 0 in sync · 1 drift (pending locally or unknown remotely) · 2 could not check.
 * Prints versions only; never a password, URL or key.
 */

const { spawnSync } = require('node:child_process');

/** Extract the `migrations` rows from the CLI output (status lines may precede the JSON). */
function parseMigrationList(stdout) {
    const start = stdout.indexOf('{');
    if (start === -1) throw new Error('no JSON in `supabase migration list` output');
    const parsed = JSON.parse(stdout.slice(start));
    if (!Array.isArray(parsed.migrations)) throw new Error('`migrations` missing from the CLI output');
    return parsed.migrations.map(row => ({
        local: String(row.local ?? '').trim(),
        remote: String(row.remote ?? '').trim(),
    }));
}

/** Split rows into migrations the database lacks and history the repo does not have. */
function findDrift(rows) {
    return {
        pending: rows.filter(r => r.local && !r.remote).map(r => r.local),
        unknownRemote: rows.filter(r => r.remote && !r.local).map(r => r.remote),
    };
}

function report({ pending, unknownRemote }, log = console.log) {
    if (pending.length === 0 && unknownRemote.length === 0) {
        log('db:drift ✓ every migration in supabase/migrations is applied, and nothing else is.');
        return 0;
    }
    if (pending.length) log(`db:drift ✗ not applied to the database (${pending.length}): ${pending.join(', ')}`);
    if (unknownRemote.length) {
        log(`db:drift ✗ applied in the database but missing from supabase/migrations (${unknownRemote.length}): ${unknownRemote.join(', ')}`);
    }
    log('See docs/runbooks/migration-drift.md before changing anything.');
    return 1;
}

function main(argv = process.argv.slice(2)) {
    const bin = process.env.SUPABASE_BIN || 'supabase';
    const target = argv.find(a => a.startsWith('--remote')) || '--remote';
    const run = spawnSync(bin, ['migration', 'list', target, '--output-format', 'json'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (run.error || run.status !== 0) {
        console.error(`db:drift could not list migrations (${run.error ? run.error.code : `exit ${run.status}`}).`);
        console.error('Is the Supabase CLI installed and the project linked (supabase link)? See docs/runbooks/migration-drift.md.');
        return 2;
    }
    try {
        return report(findDrift(parseMigrationList(run.stdout)));
    } catch (e) {
        console.error(`db:drift could not read the CLI output: ${e.message}`);
        return 2;
    }
}

if (require.main === module) process.exit(main());

module.exports = { parseMigrationList, findDrift, report, main };
