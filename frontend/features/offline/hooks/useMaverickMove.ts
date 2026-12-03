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
 * The one request allowed in flight (ADR 0018): `begin` claims the slot (null when taken), `owns`
 * tells a request it is still current, `end` releases it, and `cancel` forgets it, so a reply that
 * arrives after a new game or a takeback is dropped.
 */
function useRequestSlot() {
    const [thinking, setThinking] = useState(false);
    const inFlight = useRef<number | null>(null);
    const nextId = useRef(0);
    const { long, start, stop } = usePendingTimer();
    const begin = useCallback((): number | null => {
        if (inFlight.current !== null) return null;
        inFlight.current = ++nextId.current;
        setThinking(true);
        start();
        return inFlight.current;
    }, [start]);
    const owns = useCallback((id: number) => inFlight.current === id, []);
    const cancel = useCallback(() => {
        inFlight.current = null;
        stop();
        setThinking(false);
    }, [stop]);
    const end = useCallback(
        (id: number) => {
            if (inFlight.current === id) cancel();
        },
        [cancel],
    );
    return { thinking, pendingLong: long, begin, owns, end, cancel };
}

/** The engine error shown under the board and the run of consecutive failures (F13). */
function useEngineFailures() {
    const [engineError, setEngineError] = useState<string | null>(null);
    const [failures, setFailures] = useState(0);
    const failed = useCallback((e: unknown) => {
        setEngineError(failureMessage(e));
        setFailures((n) => n + 1);
    }, []);
    const succeeded = useCallback(() => setFailures(0), []);
    const clearShown = useCallback(() => setEngineError(null), []);
    const clearEngineError = useCallback(() => {
        setEngineError(null);
        setFailures(0);
    }, []);
    /** The first failure plus MAX_ENGINE_RETRIES retries; after that only a new game helps. */
    const canRetry = engineError !== null && failures <= MAX_ENGINE_RETRIES;
    return { engineError, canRetry, failed, succeeded, clearShown, clearEngineError };
}

interface ReplyHooks {
    isCurrent: () => boolean;
    onRetry: (code: EngineErrorCode | null) => void;
    onAnswered: () => void;
}

/** MAVERICK's reply for `fen` after at least MIN_THINK_MS, or null once the request is no longer current. */
async function awaitReply(fen: string, difficulty: Difficulty, hooks: ReplyHooks) {
    const startedAt = Date.now();
    const data = await requestWithRetries(fen, difficulty, hooks);
    if (!data || !hooks.isCurrent()) return null;
    hooks.onAnswered();
    const elapsed = Date.now() - startedAt;
    if (elapsed < MIN_THINK_MS) await sleep(MIN_THINK_MS - elapsed);
    return hooks.isCurrent() ? data : null;
}

/** Plays MAVERICK's move (UCI) on `game`, with its sound and the last-move marks. */
function applyReply(game: Chess, uci: string, effects: Pick<Options, 'refresh' | 'setLastMove'>) {
    const result = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || 'q' });
    if (!result) return;
    effects.setLastMove({ from: result.from, to: result.to });
    playSoundForMove(game, result);
    effects.refresh();
    if (game.isGameOver()) playGameEndSound(false);
}

/**
 * Asks MAVERICK (POST /api/maverick-move) for a move and applies it to `game`. Each request is
 * tied to the position it was asked for: a reply that arrives after a new game or a takeback is
 * dropped, so no move is ever applied twice or to the wrong position.
 */
export function useMaverickMove({ game, difficulty, refresh, setLastMove, engine }: Options) {
    const slot = useRequestSlot();
    const outcome = useEngineFailures();
    const { report, ping } = engine;
    const { begin, owns, end } = slot;
    const { failed, succeeded, clearShown } = outcome;

    const onRetry = useCallback(
        (code: EngineErrorCode | null) => {
            if (code !== 'engine_waking') return;
            report('waking-reply');
            void ping();
        },
        [report, ping],
    );

    const maverickMove = useCallback(async () => {
        if (game.isGameOver()) return;
        const id = begin();
        if (id === null) return;
        const fen = game.fen();
        const isCurrent = () => owns(id) && game.fen() === fen;
        clearShown();
        try {
            const data = await awaitReply(fen, difficulty, {
                isCurrent,
                onRetry,
                onAnswered: () => report('move-answered'),
            });
            if (!data) return;
            succeeded();
            applyReply(game, data.uci, { setLastMove, refresh });
        } catch (e) {
            if (isCurrent()) failed(e);
        } finally {
            end(id);
        }
    }, [game, difficulty, refresh, setLastMove, begin, owns, end, clearShown, succeeded, failed, onRetry, report]);

    const retry = () => {
        if (outcome.canRetry) void maverickMove();
    };
    /** "Waking up the engine…" only for a sleeping or never-answered engine (ADR 0018). */
    const waking = slot.thinking && pendingLabel(engine.warmth, slot.pendingLong ? WAKING_HINT_MS : 0) === 'waking';

    return {
        thinking: slot.thinking,
        waking,
        engineError: outcome.engineError,
        canRetry: outcome.canRetry,
        retry,
        clearEngineError: outcome.clearEngineError,
        maverickMove,
        cancel: slot.cancel,
    };
}
