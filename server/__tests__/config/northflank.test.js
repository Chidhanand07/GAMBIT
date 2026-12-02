/**
 * docs/deploy/northflank.md is the game server's deploy config (it replaced server/railway.toml,
 * ADR 0013). The settings it tells the operator to enter must match the code: the probe paths are
 * routes of the app, readiness is /readyz (NODE-21), and the port is the one the server and the
 * image use.
 */
const fs = require('node:fs');
const path = require('node:path');

const GUIDE = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'deploy', 'northflank.md'), 'utf8');
const DOCKERFILE = fs.readFileSync(path.join(__dirname, '..', '..', 'Dockerfile'), 'utf8');

/** The path in the probe table row that starts with `| <probe>`. */
function probePath(probe) {
    const row = GUIDE.split('\n').find((line) => line.startsWith(`| ${probe}`));
    return row?.match(/\| `(\/[^`]*)` \|/)?.[1];
}

function appRoutes() {
    const { registerStatusRoutes } = require('../../src/http/routes/status');
    const paths = [];
    registerStatusRoutes({ get: (p) => paths.push(p) }, { queueSize: () => 0, readiness: { check: async () => ({}) } });
    return paths;
}

test('the liveness probe is /api/health and the readiness probe is /readyz', () => {
    expect(probePath('Liveness')).toBe('/api/health');
    expect(probePath('Readiness')).toBe('/readyz');
});

test('both probe paths are routes of the app', () => {
    expect(appRoutes()).toEqual(expect.arrayContaining([probePath('Liveness'), probePath('Readiness')]));
});

test('the service port is the default port and the port the image exposes', () => {
    const port = GUIDE.match(/\| Port \| `(\d+)`/)?.[1];
    expect(port).toBe('3001');
    const saved = process.env.PORT;
    delete process.env.PORT;
    try {
        expect(String(require('../../src/config/env').port())).toBe(port);
    } finally {
        if (saved !== undefined) process.env.PORT = saved;
    }
    expect(DOCKERFILE).toMatch(new RegExp(`^EXPOSE ${port}$`, 'm'));
});

test('REDIS_URL comes from the Redis addon’s REDIS_MASTER_URL', () => {
    expect(GUIDE).toMatch(/`REDIS_MASTER_URL` the alias \*\*`REDIS_URL`\*\*/);
});
