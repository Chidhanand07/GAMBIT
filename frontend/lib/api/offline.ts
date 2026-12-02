// Client-side fetch helper for the MAVERICK computer-play page (app/offline).

import type { EngineErrorCode } from '@/types/maverick';

export type MaverickDifficulty = 'easy' | 'medium' | 'hard';

/** POST /api/maverick-move response (proxied from the engine's /computer-move). */
export interface MaverickMoveResponse {
    uci: string;
    san?: string;
    difficulty?: MaverickDifficulty;
}

interface MaverickErrorBody {
    detail?: string;
    error?: string;
    code?: EngineErrorCode;
}

/**
 * A failed move request; `code` is the route's error code when it sent one (ADR 0009), and
 * `retryAfterMs` the response's Retry-After in milliseconds (ADR 0018), when it had one.
 */
export class MaverickRequestError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly code: EngineErrorCode | null,
        readonly retryAfterMs: number | null = null,
    ) {
        super(message);
        // tsconfig targets ES5, where a subclass of Error loses its prototype (instanceof fails).
        Object.setPrototypeOf(this, new.target.prototype);
        this.name = 'MaverickRequestError';
    }
}

/**
 * Asks MAVERICK for a move in `fen`. Throws a MaverickRequestError whose message is the
 * response's `detail`, else `error`, else `Engine error (<status>)` when the
 * response is not ok (same request and messages as the original page code).
 */
export async function requestMaverickMove(fen: string, difficulty: MaverickDifficulty): Promise<MaverickMoveResponse> {
    const res = await fetch('/api/maverick-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, difficulty }),
    });
    if (!res.ok) {
        const body: MaverickErrorBody = await res.json().catch(() => ({}));
        const message = body?.detail || body?.error || `Engine error (${res.status})`;
        throw new MaverickRequestError(message, res.status, body?.code ?? null, retryAfterMs(res));
    }
    return res.json();
}

/** Retry-After as delay-seconds, in ms; null when absent or not a plain number of seconds. */
function retryAfterMs(res: Response): number | null {
    const value = res.headers?.get?.('Retry-After');
    return value && /^\d{1,4}$/.test(value) ? Number(value) * 1000 : null;
}

/**
 * GET /api/maverick-move: starts a sleeping engine and says whether its /health answered.
 * true / false from the route; null when the ping itself failed (network, rate limit). Never rejects.
 */
export async function wakeMaverick(): Promise<boolean | null> {
    try {
        const res = await fetch('/api/maverick-move', { method: 'GET' });
        if (!res.ok) return null;
        const body: { ready?: unknown } = await res.json();
        return typeof body?.ready === 'boolean' ? body.ready : null;
    } catch {
        return null;
    }
}
