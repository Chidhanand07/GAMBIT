'use client';

import { useEffect, useState } from 'react';
import type { PositionEngine } from '@/lib/engine/stockfishEngine';
import type { EngineAnalysis } from '../types';

/** A position is evaluated once the board has rested this long (clicking through moves stays instant). */
export const ENGINE_DEBOUNCE_MS = 150;

/** Starts an engine; `onError` when it cannot run. Injected in tests. */
export type EngineLoader = (onError: () => void) => Promise<PositionEngine>;

/** The real engine: a Stockfish worker, its module fetched only when the switch is first turned on. */
const loadStockfish: EngineLoader = async (onError) =>
    (await import('@/lib/engine/stockfishEngine')).createStockfishEngine(onError);

interface EngineResult {
    fen: string;
    data: EngineAnalysis;
}

/** The worker, alive while the switch is on (ADR 0025); `failed` when it could not start or crashed. */
function useEngineWorker(enabled: boolean, load: EngineLoader) {
    const [engine, setEngine] = useState<PositionEngine | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        let created: PositionEngine | null = null;
        const fail = () => {
            if (alive) setFailed(true);
        };
        load(fail)
            .then((e) => {
                created = e;
                if (alive) setEngine(e);
                else e.terminate();
            })
            .catch(fail);
        return () => {
            alive = false;
            created?.terminate();
            setEngine(null);
            setFailed(false);
        };
    }, [enabled, load]);
    return { engine, failed };
}

/**
 * Stockfish's evaluation of `fen` (undefined before the board exists) while the switch is on:
 * in-browser, in a Web Worker, re-asked ENGINE_DEBOUNCE_MS after the position changes and refined
 * as the search deepens. A result is shown only for the position it belongs to.
 */
export function useEngineAnalysis(fen: string | undefined, load: EngineLoader = loadStockfish) {
    const [engineEnabled, setEngineEnabled] = useState(false);
    const [result, setResult] = useState<EngineResult | null>(null);
    const { engine, failed } = useEngineWorker(engineEnabled, load);

    useEffect(() => {
        if (!engine || fen === undefined) return;
        const t = setTimeout(() => engine.analyze(fen, (data) => setResult({ fen, data })), ENGINE_DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [engine, fen]);

    const current = engineEnabled && result !== null && result.fen === fen ? result : null;
    return {
        engineEnabled,
        setEngineEnabled,
        engineData: current?.data ?? null,
        engineFailed: engineEnabled && failed,
    };
}
