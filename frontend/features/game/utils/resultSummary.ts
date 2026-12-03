// What the end-of-game dialog says (GameResultDialog, ADR 0019): one model for bot and online games.
// Pure: no React, no storage.

/** Why a game ended, normalised from the server's REASON text or chess.js (bot games). */
export type EndReason =
    | 'checkmate'
    | 'resignation'
    | 'timeout'
    | 'stalemate'
    | 'agreement'
    | 'repetition'
    | 'insufficient_material'
    | 'fifty_move'
    | 'abandonment'
    | 'aborted'
    | 'other';

export const REASON_TEXT: Record<EndReason, string> = {
    checkmate: 'by checkmate',
    resignation: 'by resignation',
    timeout: 'on time',
    stalemate: 'by stalemate',
    agreement: 'by agreement',
    repetition: 'by repetition',
    insufficient_material: 'by insufficient material',
    fifty_move: 'by the fifty-move rule',
    abandonment: 'by abandonment',
    aborted: 'before the first moves',
    other: '',
};

/**
 * How the server's reason text (server/src/domain/adjudication.js REASON: 'Checkmate', 'Time',
 * 'Threefold repetition', 'Agreement', …) or a lower-case variant maps to an EndReason. Checked in
 * order; the first match wins.
 */
const REASON_PATTERNS: readonly (readonly [RegExp, EndReason])[] = [
    [/checkmate/, 'checkmate'],
    [/resign/, 'resignation'],
    [/^time$|timeout|flag|on time/, 'timeout'],
    [/stalemate/, 'stalemate'],
    [/agree/, 'agreement'],
    [/repetition/, 'repetition'],
    [/insufficient/, 'insufficient_material'],
    [/fifty/, 'fifty_move'],
    [/abandon/, 'abandonment'],
    [/abort/, 'aborted'],
];

export function normalizeReason(raw: string | null | undefined): EndReason {
    const r = (raw ?? '').toLowerCase();
    return REASON_PATTERNS.find(([pattern]) => pattern.test(r))?.[1] ?? 'other';
}

export type Outcome = 'win' | 'loss' | 'draw' | 'aborted';

export interface ResultSummary {
    outcome: Outcome;
    /** "You won" | "<opponent> wins" | "Draw" | "Game aborted". */
    headline: string;
    reason: EndReason;
    /** e.g. "by checkmate"; empty when the reason is unknown. */
    reasonText: string;
    /** The viewer's rating change for a rated game, once known; null otherwise. */
    ratingChange: number | null;
    /** The viewer's material lead in pawns (negative: behind). */
    materialLead: number;
}

export function headline(outcome: Outcome, opponentName: string): string {
    if (outcome === 'win') return 'You won';
    if (outcome === 'loss') return `${opponentName} wins`;
    if (outcome === 'draw') return 'Draw';
    return 'Game aborted';
}

export function summarizeResult(input: {
    outcome: Outcome;
    reason: EndReason;
    opponentName: string;
    ratingChange?: number | null;
    materialLead: number;
}): ResultSummary {
    return {
        outcome: input.outcome,
        headline: headline(input.outcome, input.opponentName),
        reason: input.reason,
        reasonText: REASON_TEXT[input.reason],
        ratingChange: input.outcome === 'aborted' ? null : (input.ratingChange ?? null),
        materialLead: input.materialLead,
    };
}

/** "+8" / "−5" / "±0" for a rating change. */
export function formatRatingChange(change: number): string {
    if (change > 0) return `+${change}`;
    if (change < 0) return `−${Math.abs(change)}`;
    return '±0';
}

/** "Material: you +3" / "Material: MAVERICK +2" / "Material: even". */
export function materialText(lead: number, opponentName: string): string {
    if (lead > 0) return `Material: you +${lead}`;
    if (lead < 0) return `Material: ${opponentName} +${-lead}`;
    return 'Material: even';
}
