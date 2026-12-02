import type { EngineErrorCode } from '@/types/maverick';

// What the offline page says when MAVERICK cannot answer (ADR 0009): a plain sentence per error
// code instead of the engine's raw text ("Not Found"). Every one of them comes with Retry.

/** After this long without an answer, the status line says the engine is waking up. */
export const WAKING_HINT_MS = 3_000;
/** A Render free instance boots in ~50 s: retryable failures are retried for this long. */
export const WAKE_DEADLINE_MS = 60_000;
const BACKOFF_BASE_MS = 2_000;
const BACKOFF_MAX_MS = 8_000;

/** Shown in the status line while the engine boots (design copy; ADR 0009). */
export const WAKING_STATUS = 'Waking up the engine…';

export const ENGINE_OFFLINE = 'MAVERICK is offline right now. Retry in a minute, or try again later.';

const MESSAGES: Record<EngineErrorCode, string | null> = {
    engine_waking: 'The engine took too long to wake up. Press Retry to try again.',
    engine_busy: 'MAVERICK is busy with other games. Retry in a moment.',
    engine_not_found: ENGINE_OFFLINE,
    engine_unreachable: ENGINE_OFFLINE,
    engine_unconfigured: ENGINE_OFFLINE,
    engine_rejected: ENGINE_OFFLINE,
    // A bad position or another engine error: its own text is the most useful thing to show.
    engine_error: null,
};

/** The banner text for a failed request: the code's sentence, else the error's own message. */
export function engineErrorMessage(code: EngineErrorCode | null | undefined, fallback: string): string {
    return (code && MESSAGES[code]) || fallback;
}

/** Failures a booting or saturated engine produces; anything else is shown at once. */
const RETRYABLE: ReadonlySet<EngineErrorCode> = new Set(['engine_waking', 'engine_busy', 'engine_unreachable']);

export function isRetryable(code: EngineErrorCode | null | undefined): boolean {
    return !!code && RETRYABLE.has(code);
}

/** The wait before retry number `retry` (0-based): 2 s, 4 s, then 8 s each time. */
export function backoffMs(retry: number): number {
    return Math.min(BACKOFF_BASE_MS * 2 ** retry, BACKOFF_MAX_MS);
}
