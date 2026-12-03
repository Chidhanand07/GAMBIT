'use client';

import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { cn } from '@/lib/design/cn';
import { formatRatingChange, materialText, type ResultSummary } from '../utils/resultSummary';

/** Trophy (win), equals (draw), flag (loss / aborted). */
const ICONS = {
    win: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3',
    draw: 'M5 9h14M5 15h14',
    loss: 'M4 22V4M4 4h13l-2 4 2 4H4',
    aborted: 'M4 22V4M4 4h13l-2 4 2 4H4',
} as const;

const PRIMARY =
    'flex min-h-[52px] items-center justify-center rounded-pill border-0 bg-accent text-[16px] font-bold text-on-accent no-underline';
const SECONDARY =
    'flex min-h-[48px] items-center justify-center rounded-pill border-1.5 border-line-muted bg-transparent text-[15px] font-semibold text-ink no-underline';

export interface GameResultDialogProps {
    open: boolean;
    onClose: () => void;
    summary: ResultSummary;
    opponentName: string;
    /** Absent when a rematch is not possible (e.g. spectating, opponent gone). */
    onRematch?: () => void;
    onNewGame: () => void;
    /** The analysis page for this game (/analysis?game=<id>), or the empty board for unsaved games. */
    analyzeHref: string;
}

function RatingLine({ change }: { change: number }) {
    const tone = change > 0 ? 'text-success-ink' : change < 0 ? 'text-danger' : 'text-ink-muted';
    return (
        <span className="text-[15px]">
            Rating <strong className={cn('font-mono', tone)}>{formatRatingChange(change)}</strong>
        </span>
    );
}

/**
 * The end-of-game popup for bot and online games alike (ADR 0019): headline, reason, the rating
 * change of a rated game, the material balance, then Rematch / New game / Analyze game / Close.
 * Built on the shared Dialog: focus trap, Esc closes, aria-labelledby, focus returns on close.
 */
export function GameResultDialog({
    open,
    onClose,
    summary,
    opponentName,
    onRematch,
    onNewGame,
    analyzeHref,
}: GameResultDialogProps) {
    const description = summary.reasonText ? `${summary.headline} ${summary.reasonText}.` : undefined;
    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={summary.headline}
            description={description}
            iconPath={ICONS[summary.outcome]}
            tone={summary.outcome === 'loss' ? 'danger' : 'accent'}
            body={
                <div data-testid="result-details" className="flex flex-col items-center gap-1 text-ink-muted">
                    {summary.ratingChange !== null && <RatingLine change={summary.ratingChange} />}
                    <span className="text-[14px]">{materialText(summary.materialLead, opponentName)}</span>
                </div>
            }
        >
            {onRematch && (
                <button type="button" onClick={onRematch} className={PRIMARY}>
                    Rematch
                </button>
            )}
            <button type="button" onClick={onNewGame} className={onRematch ? SECONDARY : PRIMARY}>
                New game
            </button>
            <Link href={analyzeHref} className={SECONDARY}>
                Analyze game
            </Link>
            <button type="button" onClick={onClose} className={cn(SECONDARY, 'border-transparent')}>
                Close
            </button>
        </Dialog>
    );
}
