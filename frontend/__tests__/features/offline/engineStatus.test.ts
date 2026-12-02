/**
 * When the MAVERICK game says "Waking up the engine…" and when it asks again (ADR 0018):
 * cold start, slow mid-game, busy, and a real outage.
 */
import {
    MAX_RETRY_AFTER_MS,
    MIN_RETRY_AFTER_MS,
    nextWarmth,
    pendingLabel,
    retryDelayMs,
    shouldRetry,
} from '@/features/offline/engineStatus'
import { WAKE_DEADLINE_MS, WAKING_HINT_MS } from '@/features/offline/engineErrors'

describe('warmth', () => {
    test('an answered move means awake, whatever we knew before', () => {
        for (const prev of ['unknown', 'asleep', 'awake'] as const) expect(nextWarmth(prev, 'move-answered')).toBe('awake')
    })
    test('the health ping decides: answered is awake, no answer is asleep', () => {
        expect(nextWarmth('unknown', { ready: true })).toBe('awake')
        expect(nextWarmth('awake', { ready: false })).toBe('asleep')
        expect(nextWarmth('asleep', { ready: true })).toBe('awake')
    })
    test('a waking reply is a cold start only before the first answer', () => {
        expect(nextWarmth('unknown', 'waking-reply')).toBe('asleep')
        expect(nextWarmth('asleep', 'waking-reply')).toBe('asleep')
        // Mid-game a timeout is a slow move; only /health may say the engine fell asleep.
        expect(nextWarmth('awake', 'waking-reply')).toBe('awake')
    })
})

describe('the pending status line', () => {
    test('cold start: thinking at first, waking once the wait passes the hint', () => {
        expect(pendingLabel('unknown', 0)).toBe('thinking')
        expect(pendingLabel('unknown', WAKING_HINT_MS - 1)).toBe('thinking')
        expect(pendingLabel('unknown', WAKING_HINT_MS)).toBe('waking')
    })
    test('slow mid-game: an engine that has answered is always thinking', () => {
        expect(pendingLabel('awake', 0)).toBe('thinking')
        expect(pendingLabel('awake', 120_000)).toBe('thinking')
    })
    test('asleep (per /health): waking at once', () => {
        expect(pendingLabel('asleep', 0)).toBe('waking')
    })
})

describe('retries', () => {
    test('busy: Retry-After is honoured, within bounds', () => {
        expect(retryDelayMs(0, 5_000)).toBe(5_000)
        expect(retryDelayMs(3, 2_000)).toBe(2_000)
        expect(retryDelayMs(0, 0)).toBe(MIN_RETRY_AFTER_MS)
        expect(retryDelayMs(0, 600_000)).toBe(MAX_RETRY_AFTER_MS)
    })
    test('no Retry-After: backoff 2 s, 4 s, then 8 s', () => {
        expect([0, 1, 2, 3].map((r) => retryDelayMs(r, null))).toEqual([2_000, 4_000, 8_000, 8_000])
    })
    test('busy, waking and unreachable are retried silently within the deadline', () => {
        for (const code of ['engine_busy', 'engine_waking', 'engine_unreachable'] as const) {
            expect(shouldRetry(code, 10_000, 5_000)).toBe(true)
        }
    })
    test('a real outage: past the deadline the player gets the error with Retry', () => {
        expect(shouldRetry('engine_busy', WAKE_DEADLINE_MS - 1_000, 2_000)).toBe(false)
        expect(shouldRetry('engine_waking', WAKE_DEADLINE_MS, 0)).toBe(true)
    })
    test('failures retrying cannot fix are shown at once', () => {
        for (const code of ['engine_not_found', 'engine_rejected', 'engine_unconfigured', 'engine_error', null] as const) {
            expect(shouldRetry(code, 0, 2_000)).toBe(false)
        }
    })
})
