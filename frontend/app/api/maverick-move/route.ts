import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/server/clientIp';
import { engineUrl, isTimeoutError, pingEngine, requestComputerMove } from '@/lib/server/engine';
import { enforceRateLimit, RATE_LIMITS } from '@/lib/server/rateLimit';
import { schemas } from '@/lib/server/validation';
import type { EngineErrorBody, EngineErrorCode } from '@/types/maverick';

// PUBLIC on purpose: the offline "play the computer" page works signed out and no user data
// is read or written (docs/fixes/DECISIONS.md F-012).
// POST /api/maverick-move — proxies to the chess-engine /computer-move endpoint so
// the browser never needs the engine URL directly (avoids CORS + keeps it server-side).
// Body: { fen: string, difficulty: 'easy' | 'medium' | 'hard' }
// Returns: { uci, san, difficulty }; errors are { error, code, detail? } (ADR 0009).
// GET /api/maverick-move — wakes a sleeping engine (Render free plan) while the player sets up.

/** One bounded engine attempt (lib/server/engine.ts) fits in this; the page retries with backoff. */
export const maxDuration = 30;

const DIFFICULTIES = ['easy', 'medium', 'hard'];
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;
const HTTP_SERVICE_UNAVAILABLE = 503;
const HTTP_GATEWAY_TIMEOUT = 504;
/** Seconds the page waits before asking a waking engine again. */
const WAKING_RETRY_AFTER_S = '10';

interface FailOptions {
    detail?: string;
    headers?: HeadersInit;
}

const fail = (code: EngineErrorCode, error: string, status: number, { detail, headers }: FailOptions = {}) =>
    NextResponse.json({ error, code, ...(detail === undefined ? {} : { detail }) } satisfies EngineErrorBody, {
        status,
        headers,
    });

/** A cold start in progress (timeout, or Render's proxy 502/504): the page asks again with backoff. */
const wakingResponse = () =>
    fail('engine_waking', 'Engine waking up', HTTP_GATEWAY_TIMEOUT, {
        headers: { 'Retry-After': WAKING_RETRY_AFTER_S },
    });

/** 'easy' | 'medium' | 'hard'; anything else (or missing) becomes 'medium'. */
const pickDifficulty = (requested: string | undefined) =>
    DIFFICULTIES.includes(requested || '') ? requested : 'medium';

/** `e?.message ?? String(e)` of whatever the failed fetch threw. */
const errorDetail = (e: unknown) => (e as { message?: string } | null | undefined)?.message ?? String(e);

/** A Retry-After the engine sent, when it is plain delay-seconds (anything else is dropped). */
const RETRY_AFTER_SECONDS = /^\d{1,4}$/;

/** 503 (pool saturated): relayed with the engine's Retry-After so the client can back off. */
function busyResponse(res: Response, detail: string): NextResponse {
    const retryAfter = res.headers.get('Retry-After');
    const headers = retryAfter && RETRY_AFTER_SECONDS.test(retryAfter) ? { 'Retry-After': retryAfter } : undefined;
    return fail('engine_busy', 'Engine busy', HTTP_SERVICE_UNAVAILABLE, { detail, headers });
}

/** 404: nothing serves /computer-move at the configured URL (Render answers this for a missing service). */
function notFoundResponse(res: Response): NextResponse {
    const routing = res.headers.get('x-render-routing');
    console.error(
        `[maverick-move] ${engineUrl()}/computer-move answered 404${routing ? ` (x-render-routing: ${routing})` : ''}: ` +
            'GAMBIT_ENGINE_URL does not point at a running engine (DEPLOY.md section 3)',
    );
    return fail('engine_not_found', 'Engine not found', HTTP_BAD_GATEWAY);
}

/** 401/403: the engine refused X-Engine-Key. */
function rejectedResponse(): NextResponse {
    console.error('[maverick-move] the engine refused X-Engine-Key: ENGINE_SHARED_SECRET differs from the engine');
    return fail('engine_rejected', 'Engine refused the request', HTTP_BAD_GATEWAY);
}

/**
 * The engine's error, relayed with a code (ADR 0009): 400 stays 400; 503 "Engine busy"; 404 a wrong
 * GAMBIT_ENGINE_URL; 401/403 a secret mismatch; 502/504 a boot in progress; anything else 502.
 */
async function engineErrorResponse(res: Response): Promise<NextResponse> {
    const detail = await res.text().catch(() => '');
    switch (res.status) {
        case HTTP_SERVICE_UNAVAILABLE:
            return busyResponse(res, detail);
        case HTTP_NOT_FOUND:
            return notFoundResponse(res);
        case HTTP_UNAUTHORIZED:
        case HTTP_FORBIDDEN:
            return rejectedResponse();
        case HTTP_BAD_GATEWAY:
        case HTTP_GATEWAY_TIMEOUT:
            return wakingResponse();
        default: {
            const status = res.status === HTTP_BAD_REQUEST ? HTTP_BAD_REQUEST : HTTP_BAD_GATEWAY;
            return fail('engine_error', 'Engine error', status, { detail });
        }
    }
}

/** The attempt threw: still booting (timed out) or not reachable at all. */
function unreachableResponse(e: unknown): NextResponse {
    if (isTimeoutError(e)) return wakingResponse();
    return fail('engine_unreachable', 'Engine unreachable', HTTP_BAD_GATEWAY, { detail: errorDetail(e) });
}

export async function POST(req: Request) {
    // Per client IP, before anything reaches the engine (RATE-LIMITS).
    const limited = await enforceRateLimit(clientIp(req.headers), RATE_LIMITS.maverickMove);
    if (limited) return limited;

    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: HTTP_BAD_REQUEST });
    }

    const parsed = schemas.computerMove.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ error: 'Missing fen' }, { status: HTTP_BAD_REQUEST });
    }

    const difficulty = pickDifficulty(parsed.data.difficulty);

    try {
        const res = await requestComputerMove(parsed.data.fen, difficulty);
        if (!res) {
            console.error('[maverick-move] ENGINE_SHARED_SECRET is not set; the engine cannot be called');
            return fail('engine_unconfigured', 'Engine not configured', HTTP_SERVICE_UNAVAILABLE);
        }
        if (!res.ok) return engineErrorResponse(res);
        const data = await res.json();
        return NextResponse.json(data);
    } catch (e: unknown) {
        return unreachableResponse(e);
    }
}

export async function GET(req: Request) {
    // Same per-IP budget as the moves: the ping is cheap, but it must not be a free amplifier.
    const limited = await enforceRateLimit(clientIp(req.headers), RATE_LIMITS.maverickMove);
    if (limited) return limited;
    return NextResponse.json({ ready: await pingEngine() });
}
