// What the MAVERICK game says while it waits for the engine, and when it tries again (ADR 0018).
// Pure rules, no React: hooks/useMaverickMove.ts and hooks/useEngineWarmth.ts apply them.
//
// "Waking up the engine…" means one thing: the engine was asleep (Render's free plan stops it after
// 15 idle minutes) and is booting. Mid-game a slow or busy engine is just "thinking", and is asked
// again silently; only a real outage that outlasts WAKE_DEADLINE_MS shows an error with Retry.
import type { EngineErrorCode } from '@/types/maverick';
import { backoffMs, isRetryable, WAKE_DEADLINE_MS, WAKING_HINT_MS } from './engineErrors';

/**
 * What we know about the engine this session:
 * - unknown: no answer yet (a cold start is possible);
 * - awake: it answered (a move, or GET /api/maverick-move said ready);
 * - asleep: the health ping did not get an answer, so it is booting.
 */
export type EngineWarmth = 'unknown' | 'awake' | 'asleep';

export type WarmthEvent =
    /** MAVERICK answered a move. */
    | 'move-answered'
    /** A move request came back 504/502 "engine_waking" (a timeout, or Render's proxy while it boots). */
    | 'waking-reply'
    /** GET /api/maverick-move: the engine's /health answered (true) or not (false). */
    | { ready: boolean };

export function nextWarmth(previous: EngineWarmth, event: WarmthEvent): EngineWarmth {
    if (event === 'move-answered') return 'awake';
    // Before the engine's first answer, a waking reply is a cold start. After it, the same reply is
    // more likely a slow move on a busy engine: only the health ping may call it asleep.
    if (event === 'waking-reply') return previous === 'awake' ? 'awake' : 'asleep';
    // A ping without an answer means the engine is not up (asleep or booting), whatever we knew
    // before; the next answer sets it back to awake.
    return event.ready ? 'awake' : 'asleep';
}

/** The status line while a MAVERICK request is pending. */
export type PendingLabel = 'thinking' | 'waking';

/**
 * "waking" only when the engine is known to be asleep, or before its first answer of the session
 * once the request has been pending for WAKING_HINT_MS. An engine that has answered is "thinking",
 * however long it takes.
 */
export function pendingLabel(warmth: EngineWarmth, pendingMs: number): PendingLabel {
    if (warmth === 'asleep') return 'waking';
    if (warmth === 'unknown' && pendingMs >= WAKING_HINT_MS) return 'waking';
    return 'thinking';
}

/** Retry-After is honoured between these bounds (a busy engine asks for seconds, not minutes). */
export const MIN_RETRY_AFTER_MS = 1_000;
export const MAX_RETRY_AFTER_MS = 15_000;

/** The wait before retry number `retry` (0-based): the server's Retry-After when it sent one, else backoff. */
export function retryDelayMs(retry: number, retryAfterMs: number | null): number {
    if (retryAfterMs === null || !Number.isFinite(retryAfterMs)) return backoffMs(retry);
    return Math.min(Math.max(retryAfterMs, MIN_RETRY_AFTER_MS), MAX_RETRY_AFTER_MS);
}

/**
 * Ask again silently? Only for failures a booting or saturated engine produces, and only while the
 * whole attempt (elapsed + the next wait) stays within WAKE_DEADLINE_MS. After that it is a real
 * outage and the player gets the error with Retry.
 */
export function shouldRetry(code: EngineErrorCode | null, elapsedMs: number, nextDelayMs: number): boolean {
    return isRetryable(code) && elapsedMs + nextDelayMs <= WAKE_DEADLINE_MS;
}
