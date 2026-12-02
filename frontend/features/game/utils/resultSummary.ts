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
 * The server's reason ('Checkmate', 'Time', 'Threefold repetition', 'Agreement', …;
 * server/src/domain/adjudication.js REASON) or a lower-case variant, as an EndReason.
 */
export function normalizeReason(raw: string | null | undefined): EndReason {
    const r = (raw ?? '').toLowerCase();
    if (r.includes('checkmate')) return 'checkmate';
    if (r.includes('resign')) return 'resignation';
    if (r === 'time' || r.includes('timeout') || r.includes('flag') || r.includes('on time')) return 'timeout';
    if (r.includes('stalemate')) return 'stalemate';
    if (r.includes('agree')) return 'agreement';
    if (r.includes('repetition')) return 'repetition';
    if (r.includes('insufficient')) return 'insufficient_material';
    if (r.includes('fifty')) return 'fifty_move';
    if (r.includes('abandon')) return 'abandonment';
    if (r.includes('abort')) return 'aborted';
    return 'other';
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
