'use strict';

// Run with: node --test scripts/check-migration-drift.test.js   (Node built-ins only)

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { parseMigrationList, findDrift, report } = require('./check-migration-drift');

const SCRIPT = path.join(__dirname, 'check-migration-drift.js');
const json = migrations => JSON.stringify({ migrations, message: 'Migrations listed' });
const row = (local, remote) => ({ local, remote, time: local || remote });

test('parses the JSON even when CLI status lines come first', () => {
    const out = `Target: project X · production\nInitialising login role...\n${json([row('00001', '00001')])}`;
    assert.deepEqual(parseMigrationList(out), [{ local: '00001', remote: '00001' }]);
});

test('rejects output without JSON or without migrations', () => {
    assert.throws(() => parseMigrationList('Error: not linked'), /no JSON/);
    assert.throws(() => parseMigrationList('{"message":"x"}'), /migrations/);
});

test('in sync → no drift, exit 0', () => {
    const drift = findDrift([{ local: '1', remote: '1' }, { local: '2', remote: '2' }]);
    assert.deepEqual(drift, { pending: [], unknownRemote: [] });
    assert.equal(report(drift, () => {}), 0);
});

test('a migration missing in the database is pending, exit 1', () => {
    const drift = findDrift([{ local: '1', remote: '1' }, { local: '2', remote: '' }]);
    assert.deepEqual(drift, { pending: ['2'], unknownRemote: [] });
    const lines = [];
    assert.equal(report(drift, l => lines.push(l)), 1);
    assert.match(lines.join('\n'), /not applied to the database \(1\): 2/);
});

test('history the repo does not have is reported, exit 1', () => {
    const drift = findDrift([{ local: '', remote: '9' }]);
    assert.deepEqual(drift, { pending: [], unknownRemote: ['9'] });
    assert.equal(report(drift, () => {}), 1);
});

/** Runs the script with a fake `supabase` that prints `stdout` and exits `code`. */
function runWithFakeCli(stdout, code = 0) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-'));
    const out = path.join(dir, 'out.txt');
    fs.writeFileSync(out, stdout);
    const bin = path.join(dir, 'supabase');
    fs.writeFileSync(bin, `#!/bin/sh\necho "$@" > "${dir}/args"\ncat "${out}"\nexit ${code}\n`, { mode: 0o755 });
    const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', env: { ...process.env, SUPABASE_BIN: bin } });
    return { ...res, args: fs.readFileSync(path.join(dir, 'args'), 'utf8').trim() };
}

test('CLI: asks for the remote list as JSON (read-only command)', () => {
    const res = runWithFakeCli(json([row('1', '1')]));
    assert.equal(res.status, 0);
    assert.equal(res.args, 'migration list --remote --output-format json');
});

test('CLI: drift exits 1', () => {
    assert.equal(runWithFakeCli(json([row('1', '1'), row('2', '')])).status, 1);
});

test('CLI: a failing supabase command exits 2', () => {
    const res = runWithFakeCli('Cannot find project ref. Have you run supabase link?', 1);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /could not list migrations/);
});

test('CLI: unreadable output exits 2', () => {
    assert.equal(runWithFakeCli('garbage').status, 2);
});
