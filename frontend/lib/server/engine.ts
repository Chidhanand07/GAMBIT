import 'server-only';

// Server-side client for the chess engine. The engine only answers callers that present the
// shared secret in X-Engine-Key, so the secret lives here (server-only; never NEXT_PUBLIC_).
//
// The engine runs on Render's free plan, which stops it after 15 idle minutes; the next request
// waits while it boots (~50 s, ADR 0009). One request makes one bounded attempt; the offline page
// retries with backoff for up to a minute (features/offline/engineErrors.ts), so no single
// serverless invocation waits for the whole boot.
//
// The paths come from shared/engine-routes.json (copied here by scripts/sync-shared.js), which the
// engine's own tests check against its routers.

import ENGINE_ROUTES from './engineRoutes.data.json';

const DEFAULT_ENGINE_URL = 'http://localhost:8001';
const ENGINE_KEY_HEADER = 'X-Engine-Key';

/** One attempt; fits in the route's maxDuration with room for the response. */
export const ENGINE_ATTEMPT_TIMEOUT_MS = 25_000;
/** The health ping (warm-up) only has to start the boot, not wait for it. */
export const ENGINE_HEALTH_TIMEOUT_MS = 8_000;

/**
 * Canonical name GAMBIT_ENGINE_URL; ENGINE_URL is still read for existing deployments. Trailing
 * slashes are dropped: `https://x.onrender.com/` would otherwise request `//computer-move`.
 */
export function engineUrl(): string {
    const raw = (process.env.GAMBIT_ENGINE_URL || process.env.ENGINE_URL || DEFAULT_ENGINE_URL).trim();
    return raw.replace(/\/+$/, '');
}

/** True for the error `AbortSignal.timeout()` raises. */
export function isTimeoutError(e: unknown): boolean {
    const name = (e as { name?: string } | null)?.name;
    return name === 'TimeoutError' || name === 'AbortError';
}

/**
 * POSTs a position to the chess engine's /computer-move endpoint, bounded by
 * ENGINE_ATTEMPT_TIMEOUT_MS. Resolves to null, without sending anything, when
 * ENGINE_SHARED_SECRET is not set: the engine would refuse the call anyway (fail closed).
 * Rejects when the engine cannot be reached or does not answer in time.
 */
export async function requestComputerMove(fen: string, difficulty: string | undefined): Promise<Response | null> {
    const secret = process.env.ENGINE_SHARED_SECRET;
    if (!secret) return null;
    const { method, path } = ENGINE_ROUTES.computerMove;
    return fetch(`${engineUrl()}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', [ENGINE_KEY_HEADER]: secret },
        body: JSON.stringify({ fen, difficulty }),
        signal: AbortSignal.timeout(ENGINE_ATTEMPT_TIMEOUT_MS),
    });
}

/** GET the engine's public /health, to wake a sleeping instance early. Never rejects. */
export async function pingEngine(): Promise<boolean> {
    try {
        const { method, path } = ENGINE_ROUTES.health;
        const res = await fetch(`${engineUrl()}${path}`, {
            method,
            signal: AbortSignal.timeout(ENGINE_HEALTH_TIMEOUT_MS),
        });
        await res.body?.cancel().catch(() => undefined);
        return res.ok;
    } catch {
        return false;
    }
}
