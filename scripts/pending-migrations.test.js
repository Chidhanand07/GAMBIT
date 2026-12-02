'use strict';

// Run with: node --test scripts/pending-migrations.test.js   (Node built-ins only)
// scripts/pending-migrations.js (ADR F-172): files in supabase/migrations missing from the database.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { appliedVersions, localMigrations, main, pendingMigrations, report } = require('./pending-migrations');

function migrationsDir(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pending-migrations-'));
    for (const file of files) fs.writeFileSync(path.join(dir, file), '-- sql');
    return dir;
}

test('local migrations: only versioned .sql files, oldest first', () => {
    const dir = migrationsDir(['20261118300000_user_preferences.sql', '00001_init.sql', 'README.md', 'seed.sql']);
    assert.deepEqual(localMigrations(dir), [
        { version: '00001', file: '00001_init.sql' },
        { version: '20261118300000', file: '20261118300000_user_preferences.sql' },
    ]);
});

test('the real migrations folder parses and has unique versions', () => {
    const local = localMigrations();
    assert.ok(local.length > 0);
    assert.equal(new Set(local.map((m) => m.version)).size, local.length);
});

test('pending = local versions missing from the applied history', () => {
    const local = [
        { version: '1', file: '1_a.sql' },
        { version: '2', file: '2_user_preferences.sql' },
        { version: '3', file: '3_c.sql' },
    ];
    assert.deepEqual(pendingMigrations(local, ['1', '3', '99']), [{ version: '2', file: '2_user_preferences.sql' }]);
    assert.deepEqual(pendingMigrations(local, ['1', '2', '3']), []);
});

test('report: lists each pending file and exits 1; exits 0 when all are applied', () => {
    const local = [
        { version: '1', file: '1_a.sql' },
        { version: '2', file: '2_user_preferences.sql' },
    ];
    const pending = report(local, ['1']);
    assert.equal(pending.code, 1);
    assert.ok(pending.lines.some((l) => l.includes('2_user_preferences.sql')));
    assert.equal(report(local, ['1', '2']).code, 0);
});

test('applied versions: one read-only query, bearer token, versions as strings', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [{ version: '1' }, { version: 2 }] };
    };
    assert.deepEqual(await appliedVersions({ token: 't0k', ref: 'abc', fetchImpl }), ['1', '2']);
    assert.equal(calls[0].url, 'https://api.supabase.com/v1/projects/abc/database/query');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer t0k');
    const body = JSON.parse(calls[0].init.body);
    assert.equal(body.read_only, true);
    assert.match(body.query, /^select version from supabase_migrations\.schema_migrations/);
});

test('an API error is reported with its status only (never the token)', async () => {
    const fetchImpl = async () => ({ ok: false, status: 401 });
    await assert.rejects(appliedVersions({ token: 'secret', ref: 'abc', fetchImpl }), (e) => {
        assert.equal(e.message, 'Management API answered 401');
        return true;
    });
});

test('main without credentials: exit 2 (could not check), not "clean"', async () => {
    const errors = [];
    const code = await main({}, { log: () => {}, error: (l) => errors.push(l) });
    assert.equal(code, 2);
    assert.match(errors[0], /SUPABASE_ACCESS_TOKEN/);
});
