// Reading Stockfish's UCI output (ADR 0025). Pure: the worker wrapper and the tests share it.
import { MATE_SCORE_PAWNS, type EngineAnalysis } from '@/lib/api/analysis';

const CENTIPAWNS_PER_PAWN = 100;

/** Whose move it is in `fen` (UCI scores are from the side to move's point of view). */
export function whiteToMove(fen: string): boolean {
    return fen.split(' ')[1] !== 'b';
}

interface InfoFields {
    depth: number | undefined;
    kind: 'cp' | 'mate';
    value: number;
    pv: string[];
}

/** `score cp X` / `score mate M` at `scoreAt`, or null for a missing, bound-only or unreadable score. */
function readScore(words: string[], scoreAt: number): Pick<InfoFields, 'kind' | 'value'> | null {
    if (scoreAt < 0 || words.includes('lowerbound') || words.includes('upperbound')) return null;
    const kind = words[scoreAt + 1];
    const value = Number(words[scoreAt + 2]);
    if (kind !== 'cp' && kind !== 'mate') return null;
    return Number.isFinite(value) ? { kind, value } : null;
}

/** The fields of an exact-score `info` line with a line of moves; null for anything else. */
function readInfo(line: string): InfoFields | null {
    if (!line.startsWith('info ')) return null;
    const words = line.split(/\s+/);
    const score = readScore(words, words.indexOf('score'));
    const pvAt = words.indexOf('pv');
    const pv = pvAt < 0 ? [] : words.slice(pvAt + 1).filter(Boolean);
    if (!score || pv.length === 0) return null;
    const depth = Number(words[words.indexOf('depth') + 1]);
    return { ...score, depth: words.includes('depth') && Number.isFinite(depth) ? depth : undefined, pv };
}

/** The score from White's side: `sign` is +1 when White is to move, -1 when Black is. */
function whiteScore({ kind, value }: InfoFields, sign: number): Pick<EngineAnalysis, 'score' | 'mate'> {
    if (kind === 'cp') return { score: (sign * value) / CENTIPAWNS_PER_PAWN, mate: null };
    const mate = sign * value;
    // "mate 0": the side to move is already mated, so it is lost for that side.
    const winner = value === 0 ? -sign : Math.sign(mate);
    return { score: winner * MATE_SCORE_PAWNS, mate };
}

/**
 * An `info … depth N … score cp X | score mate M … pv m1 m2 …` line as an evaluation from
 * White's point of view; null for any other line (bound-only scores, currmove reports, strings).
 */
export function parseInfo(line: string, fen: string): EngineAnalysis | null {
    const info = readInfo(line);
    if (!info) return null;
    const { score, mate } = whiteScore(info, whiteToMove(fen) ? 1 : -1);
    return { score, mate, best_move: info.pv[0], pv: info.pv.join(' '), depth: info.depth };
}
