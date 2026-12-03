// Stockfish in a Web Worker (ADR 0025): the analysis page's engine, off the main thread. Loaded with
// a dynamic import only when the engine switch is turned on, so neither this module nor the 7 MB
// wasm touches the first paint.
import { ANALYSIS_DEPTH, type EngineAnalysis } from '@/lib/api/analysis';
import { parseInfo } from './uci';

/** Stockfish.js 18 lite, single-threaded (public/engine/README.md). */
export const STOCKFISH_WORKER_URL = '/engine/stockfish-18-lite-single.js';

export interface PositionEngine {
    /** Evaluate `fen`, reporting each deeper result; replaces any search in progress. */
    analyze(fen: string, onUpdate: (analysis: EngineAnalysis) => void): void;
    stop(): void;
    terminate(): void;
}

/** The slice of Worker the engine uses (tests pass a fake). */
export interface UciWorker {
    postMessage(command: string): void;
    terminate(): void;
    onmessage: ((event: MessageEvent<string>) => void) | null;
    onerror: ((event: ErrorEvent) => void) | null;
}

/**
 * The UCI conversation. A new position stops the running search; the stopped search still sends
 * its last lines and one `bestmove`, which are ignored (counted in `staleSearches`), so no
 * evaluation of an old position is ever reported for the new one.
 */
export function uciEngine(worker: UciWorker, onError: () => void, depth: number = ANALYSIS_DEPTH): PositionEngine {
    let searching = false;
    let staleSearches = 0;
    let current: { fen: string; onUpdate: (a: EngineAnalysis) => void } | null = null;

    worker.onmessage = (event) => {
        const line = String(event.data);
        if (line.startsWith('bestmove')) {
            if (staleSearches > 0) staleSearches--;
            else searching = false;
            return;
        }
        if (staleSearches > 0 || !current) return;
        const analysis = parseInfo(line, current.fen);
        if (analysis) current.onUpdate(analysis);
    };
    worker.onerror = () => onError();
    worker.postMessage('uci');
    worker.postMessage('isready');

    const stop = () => {
        if (!searching) return;
        worker.postMessage('stop');
        staleSearches++;
        searching = false;
    };
    return {
        analyze(fen, onUpdate) {
            stop();
            current = { fen, onUpdate };
            worker.postMessage(`position fen ${fen}`);
            worker.postMessage(`go depth ${depth}`);
            searching = true;
        },
        stop() {
            stop();
            current = null;
        },
        terminate() {
            current = null;
            worker.terminate();
        },
    };
}

/** A Stockfish worker; `onError` when the browser cannot run it (no Worker, no wasm, load failure). */
export function createStockfishEngine(onError: () => void): PositionEngine {
    return uciEngine(new Worker(STOCKFISH_WORKER_URL) as unknown as UciWorker, onError);
}
