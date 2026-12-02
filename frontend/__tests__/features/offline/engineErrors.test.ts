// features/offline/engineErrors.ts (ADR 0009): what the offline page says for each engine error.
import { backoffMs, ENGINE_OFFLINE, engineErrorMessage, isRetryable } from '@/features/offline/engineErrors';

test('every "the engine is not there" code reads the same plain sentence, never the raw text', () => {
    for (const code of ['engine_not_found', 'engine_unreachable', 'engine_unconfigured', 'engine_rejected'] as const) {
        expect(engineErrorMessage(code, 'Not Found\n')).toBe(ENGINE_OFFLINE);
    }
});

test('waking and busy have their own sentences; an engine error or no code keeps its own text', () => {
    expect(engineErrorMessage('engine_waking', 'x')).toMatch(/wake up.*Retry/);
    expect(engineErrorMessage('engine_busy', 'x')).toMatch(/busy/);
    expect(engineErrorMessage('engine_error', 'Invalid FEN')).toBe('Invalid FEN');
    expect(engineErrorMessage(null, 'Engine error (500)')).toBe('Engine error (500)');
});

test('a booting or saturated engine is retried; a missing or misconfigured one is shown at once', () => {
    for (const code of ['engine_waking', 'engine_busy', 'engine_unreachable'] as const) expect(isRetryable(code)).toBe(true);
    for (const code of ['engine_not_found', 'engine_rejected', 'engine_unconfigured', 'engine_error'] as const) {
        expect(isRetryable(code)).toBe(false);
    }
    expect(isRetryable(null)).toBe(false);
});

test('backoff: 2 s, 4 s, then 8 s each time', () => {
    expect([0, 1, 2, 3, 9].map(backoffMs)).toEqual([2000, 4000, 8000, 8000, 8000]);
});
