'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { Chess } from 'chess.js';
import { MaverickRequestError, requestMaverickMove, type MaverickMoveResponse } from '@/lib/api/offline';
import { playGameEndSound } from '@/lib/sounds';
import type { EngineErrorCode } from '@/types/maverick';
import { playSoundForMove } from '../game';
import { engineErrorMessage, WAKING_HINT_MS } from '../engineErrors';
import { pendingLabel, retryDelayMs, shouldRetry, type EngineWarmth, type WarmthEvent } from '../engineStatus';
import type { Difficulty, LastMove } from '../types';

/** Keep a minimum "thinking" beat so the move feels natural, not instant. */
const MIN_THINK_MS = 400;
const ENGINE_UNAVAILABLE = 'MAVERICK is unavailable. Is the engine running?';
/** Retry policy (F13): after a failed request the player may retry this many times in a row. */
export const MAX_ENGINE_RETRIES = 3;

/** What the engine connection tells this hook, and what the hook reports back (useEngineWarmth). */
export interface EngineLink {
    warmth: EngineWarmth;
    report: (event: WarmthEvent) => void;
    /** Ask /health whether the engine is up (it may have gone to sleep). */
    ping: () => Promise<void> | void;
}

interface Options {
    game: Chess;
    difficulty: Difficulty;
    refresh: () => void;
    setLastMove: Dispatch<SetStateAction<LastMove | null>>;
    engine: EngineLink;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const errorCode = (e: unknown): EngineErrorCode | null => (e instanceof MaverickRequestError ? e.code : null);
const retryAfter = (e: unknown): number | null => (e instanceof MaverickRequestError ? e.retryAfterMs : null);

/**
 * The request, asked again silently while the engine boots or is busy (ADR 0018): the server's
 * Retry-After or backoff between tries, for up to WAKE_DEADLINE_MS in all. Resolves to null when
 * the request stopped being current (new game, takeback) while it waited.
 */
async function requestWithRetries(
    fen: string,
    difficulty: Difficulty,
    hooks: { onRetry: (code: EngineErrorCode | null) => void; isCurrent: () => boolean },
): Promise<MaverickMoveResponse | null> {
    const startedAt = Date.now();
    for (let retry = 0; ; retry++) {
        try {
            return await requestMaverickMove(fen, difficulty);
        } catch (e) {
            const code = errorCode(e);
            const wait = retryDelayMs(retry, retryAfter(e));
            if (!shouldRetry(code, Date.now() - startedAt, wait)) throw e;
            hooks.onRetry(code);
            await sleep(wait);
            if (!hooks.isCurrent()) return null;
        }
    }
}

/** The banner text for a failed request (ADR 0009): a sentence per error code, else its message. */
function failureMessage(e: unknown): string {
    const message = (e as { message?: string } | null | undefined)?.message || ENGINE_UNAVAILABLE;
    return e instanceof MaverickRequestError ? engineErrorMessage(e.code, message) : message;
}

/** True once the current request has been pending for WAKING_HINT_MS. */
function usePendingTimer() {
    const [long, setLong] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const start = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setLong(true), WAKING_HINT_MS);
    }, []);
    const stop = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setLong(false);
    }, []);
    useEffect(() => stop, [stop]);
    return { long, start, stop };
}

/**
 * Asks MAVERICK (POST /api/maverick-move) for a move and applies it to `game`. Each request is
 * tied to the position it was asked for: a reply that arrives after a new game or a takeback is
 * dropped, so no move is ever applied twice or to the wrong position.
 */
export function useMaverickMove({ game, difficulty, refresh, setLastMove, engine }: Options) {
    const [thinking, setThinking] = useState(false);
    const [engineError, setEngineError] = useState<string | null>(null);
    /** Consecutive failed requests; reset by a successful move or clearEngineError. */
    const [failures, setFailures] = useState(0);
    /** The request in flight, if any; cancel() and every new request replace it. */
    const inFlight = useRef<number | null>(null);
    const nextId = useRef(0);
    const { long: pendingLong, start: startPending, stop: stopPending } = usePendingTimer();
    const { report, ping } = engine;

    const maverickMove = useCallback(async () => {
        if (inFlight.current !== null || game.isGameOver()) return;
        const id = ++nextId.current;
        inFlight.current = id;
        const fen = game.fen();
        const isCurrent = () => inFlight.current === id && game.fen() === fen;
        setThinking(true);
        setEngineError(null);
        startPending();
        const startedAt = Date.now();
        const onRetry = (code: EngineErrorCode | null) => {
            if (code !== 'engine_waking') return;
            report('waking-reply');
            void ping();
        };
        try {
            const data = await requestWithRetries(fen, difficulty, { onRetry, isCurrent });
            if (!data || !isCurrent()) return;
            report('move-answered');
            const elapsed = Date.now() - startedAt;
            if (elapsed < MIN_THINK_MS) await sleep(MIN_THINK_MS - elapsed);
            if (!isCurrent()) return;

            const result = game.move({
                from: data.uci.slice(0, 2),
                to: data.uci.slice(2, 4),
                promotion: data.uci.slice(4) || 'q',
            });
            setFailures(0);
            if (result) {
                setLastMove({ from: result.from, to: result.to });
                playSoundForMove(game, result);
                refresh();
                if (game.isGameOver()) playGameEndSound(false);
            }
        } catch (e) {
            if (!isCurrent()) return;
            setEngineError(failureMessage(e));
            setFailures((n) => n + 1);
        } finally {
            if (inFlight.current === id) {
                inFlight.current = null;
                stopPending();
                setThinking(false);
            }
        }
    }, [game, difficulty, refresh, setLastMove, startPending, stopPending, report, ping]);

    /** Forget the pending request (new game, takeback): its reply, if any, is dropped. */
    const cancel = useCallback(() => {
        inFlight.current = null;
        stopPending();
        setThinking(false);
    }, [stopPending]);

    const clearEngineError = useCallback(() => {
        setEngineError(null);
        setFailures(0);
    }, []);
    /** The first failure plus MAX_ENGINE_RETRIES retries; after that only a new game helps. */
    const canRetry = engineError !== null && failures <= MAX_ENGINE_RETRIES;
    const retry = () => {
        if (canRetry) void maverickMove();
    };
    /** "Waking up the engine…" only for a sleeping or never-answered engine (ADR 0018). */
    const waking = thinking && pendingLabel(engine.warmth, pendingLong ? WAKING_HINT_MS : 0) === 'waking';

    return { thinking, waking, engineError, canRetry, retry, clearEngineError, maverickMove, cancel };
}
