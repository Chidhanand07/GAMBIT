'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { Chess } from 'chess.js';
import { MaverickRequestError, requestMaverickMove, type MaverickMoveResponse } from '@/lib/api/offline';
import { playGameEndSound } from '@/lib/sounds';
import { playSoundForMove } from '../game';
import { backoffMs, engineErrorMessage, isRetryable, WAKE_DEADLINE_MS, WAKING_HINT_MS } from '../engineErrors';
import type { Difficulty, LastMove } from '../types';

/** Keep a minimum "thinking" beat so the move feels natural, not instant. */
const MIN_THINK_MS = 400;
const ENGINE_UNAVAILABLE = 'MAVERICK is unavailable. Is the engine running?';
/** Retry policy (F13): after a failed request the player may retry this many times in a row. */
export const MAX_ENGINE_RETRIES = 3;

interface Options {
    game: Chess;
    difficulty: Difficulty;
    refresh: () => void;
    setLastMove: Dispatch<SetStateAction<LastMove | null>>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The request, retried with backoff while the engine boots or is saturated (ADR 0009): up to
 * WAKE_DEADLINE_MS in all. `onRetry` runs before each wait (the page then says it is waking up).
 */
async function requestWithBackoff(
    fen: string,
    difficulty: Difficulty,
    onRetry: () => void,
): Promise<MaverickMoveResponse> {
    const startedAt = Date.now();
    for (let retry = 0; ; retry++) {
        try {
            return await requestMaverickMove(fen, difficulty);
        } catch (e) {
            const wait = backoffMs(retry);
            const retryable = e instanceof MaverickRequestError && isRetryable(e.code);
            if (!retryable || Date.now() - startedAt + wait > WAKE_DEADLINE_MS) throw e;
            onRetry();
            await sleep(wait);
        }
    }
}

/** The banner text for a failed request (ADR 0009): a sentence per error code, else its message. */
function failureMessage(e: unknown): string {
    const message = (e as { message?: string } | null | undefined)?.message || ENGINE_UNAVAILABLE;
    return e instanceof MaverickRequestError ? engineErrorMessage(e.code, message) : message;
}

/** True once a request has been pending for WAKING_HINT_MS (a sleeping engine is booting). */
function useWakingHint() {
    const [waking, setWaking] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const now = useCallback(() => setWaking(true), []);
    const start = useCallback(() => {
        timer.current = setTimeout(() => setWaking(true), WAKING_HINT_MS);
    }, []);
    const stop = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setWaking(false);
    }, []);
    useEffect(() => stop, [stop]);
    return { waking, start, now, stop };
}

/** Asks MAVERICK (POST /api/maverick-move) for a move and applies it to `game`. */
export function useMaverickMove({ game, difficulty, refresh, setLastMove }: Options) {
    const [thinking, setThinking] = useState(false);
    const [engineError, setEngineError] = useState<string | null>(null);
    /** Consecutive failed requests; reset by a successful move or clearEngineError. */
    const [failures, setFailures] = useState(0);
    const thinkingRef = useRef(false);
    const hint = useWakingHint();

    const maverickMove = useCallback(async () => {
        if (thinkingRef.current) return;
        if (game.isGameOver()) return;
        thinkingRef.current = true;
        setThinking(true);
        setEngineError(null);
        hint.start();
        const startedAt = Date.now();
        try {
            const data = await requestWithBackoff(game.fen(), difficulty, hint.now);
            const elapsed = Date.now() - startedAt;
            if (elapsed < MIN_THINK_MS) await new Promise((r) => setTimeout(r, MIN_THINK_MS - elapsed));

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
            setEngineError(failureMessage(e));
            setFailures((n) => n + 1);
        } finally {
            hint.stop();
            thinkingRef.current = false;
            setThinking(false);
        }
    }, [game, difficulty, refresh, setLastMove, hint]);

    const clearEngineError = useCallback(() => {
        setEngineError(null);
        setFailures(0);
    }, []);
    /** The first failure plus MAX_ENGINE_RETRIES retries; after that only a new game helps. */
    const canRetry = engineError !== null && failures <= MAX_ENGINE_RETRIES;
    const retry = () => {
        if (canRetry) void maverickMove();
    };

    return { thinking, waking: hint.waking, engineError, canRetry, retry, clearEngineError, maverickMove };
}
