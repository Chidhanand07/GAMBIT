// Reading Stockfish's UCI output (ADR 0025). Pure: the worker wrapper and the tests share it.
import { MATE_SCORE_PAWNS, type EngineAnalysis } from '@/lib/api/analysis';

const CENTIPAWNS_PER_PAWN = 100;

/** Whose move it is in `fen` (UCI scores are from the side to move's point of view). */
export function whiteToMove(fen: string): boolean {
    return fen.split(' ')[1] !== 'b';
}

/**
 * An `info … depth N … score cp X | score mate M … pv m1 m2 …` line as an evaluation from
 * White's point of view; null for any other line (bound-only scores, currmove reports, strings).
 */
export function parseInfo(line: string, fen: string): EngineAnalysis | null {
    if (!line.startsWith('info ')) return null;
    const words = line.split(/\s+/);
    const at = (key: string) => words.indexOf(key);
    const depthAt = at('depth');
    const scoreAt = at('score');
    const pvAt = at('pv');
    if (depthAt < 0 || scoreAt < 0 || pvAt < 0) return null;
    if (words.includes('lowerbound') || words.includes('upperbound')) return null;
    const kind = words[scoreAt + 1];
    const value = Number(words[scoreAt + 2]);
    const pv = words.slice(pvAt + 1).filter(Boolean);
    if (!Number.isFinite(value) || pv.length === 0 || (kind !== 'cp' && kind !== 'mate')) return null;
    const sign = whiteToMove(fen) ? 1 : -1;
    const depth = Number(words[depthAt + 1]);
    const base = { best_move: pv[0], pv: pv.join(' '), depth: Number.isFinite(depth) ? depth : undefined };
    if (kind === 'mate') {
        const mate = sign * value;
        // "mate 0": the side to move is already mated, so it is lost for that side.
        const winner = value === 0 ? -sign : Math.sign(mate);
        return { ...base, score: winner * MATE_SCORE_PAWNS, mate };
    }
    return { ...base, score: (sign * value) / CENTIPAWNS_PER_PAWN, mate: null };
}
