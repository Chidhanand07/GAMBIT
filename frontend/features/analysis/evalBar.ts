// The evaluation bar's geometry and text (ADR 0025). Pure, so it is tested on its own.
import { formatEvaluation } from './evaluation';
import type { EngineAnalysis } from './types';

/** Evaluations beyond ±10 pawns fill the bar. */
export const EVAL_CLAMP_PAWNS = 10;
const HALF = 50;

export const EVAL_BAR_DISABLED_HINT = 'Turn on Stockfish to see the evaluation';

export interface EvalBarModel {
    /** White's share of the bar, 0-100. */
    whitePercent: number;
    /** "+0.4", "-1.3", "M3", "-M2"; null when there is nothing to show. */
    text: string | null;
    /** White's share sits at the top (the board is flipped: Black at the bottom). */
    whiteOnTop: boolean;
    disabled: boolean;
    label: string;
}

/** White's share in percent: 50 for no evaluation, ±10 pawns clamp, a forced mate fills the bar. */
export function whitePercent(data: EngineAnalysis | null): number {
    if (!data) return HALF;
    if (data.mate !== null) return data.score >= 0 ? 100 : 0;
    const score = Math.max(-EVAL_CLAMP_PAWNS, Math.min(EVAL_CLAMP_PAWNS, data.score));
    return HALF + (score / EVAL_CLAMP_PAWNS) * HALF;
}

export function evalBarModel(input: { data: EngineAnalysis | null; enabled: boolean; flipped: boolean }): EvalBarModel {
    if (!input.enabled) {
        return {
            whitePercent: HALF,
            text: null,
            whiteOnTop: input.flipped,
            disabled: true,
            label: `Evaluation bar: off. ${EVAL_BAR_DISABLED_HINT}.`,
        };
    }
    const text = input.data ? formatEvaluation(input.data) : null;
    return {
        whitePercent: whitePercent(input.data),
        text,
        whiteOnTop: input.flipped,
        disabled: false,
        label: text ? `Evaluation bar: ${text}` : 'Evaluation bar: no evaluation',
    };
}
