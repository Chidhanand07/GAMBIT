'use client';

import type { Chess } from 'chess.js';
import { GameResultDialog } from '@/features/game/components/GameResultDialog';
import { useResultDialogOnce } from '@/features/game/hooks/useResultDialogOnce';
import { materialBalance } from '@/features/game/utils/material';
import { summarizeResult } from '@/features/game/utils/resultSummary';
import { offlineOutcome } from '../game';
import type { Side } from '../types';

interface Props {
    gameKey: string | null;
    game: Chess;
    playerColor: Side;
    resigned: boolean;
    gameOver: boolean;
    onRematch: () => void;
    onNewGame: () => void;
}

/** The result popup of a game against MAVERICK (ADR 0019): unrated, so no rating line. */
export function OfflineResultDialog({ gameKey, game, playerColor, resigned, gameOver, onRematch, onNewGame }: Props) {
    const dialog = useResultDialogOnce(gameKey, gameOver);
    if (!gameOver) return null;
    const { advantage } = materialBalance(game.fen());
    const summary = summarizeResult({
        ...offlineOutcome(game, playerColor, resigned),
        opponentName: 'MAVERICK',
        materialLead: playerColor === 'w' ? advantage : -advantage,
    });
    const then = (action: () => void) => () => {
        dialog.close();
        action();
    };
    return (
        <GameResultDialog
            open={dialog.open}
            onClose={dialog.close}
            summary={summary}
            opponentName="MAVERICK"
            onRematch={then(onRematch)}
            onNewGame={then(onNewGame)}
            // Games against MAVERICK are not stored, so the analysis board opens empty.
            analyzeHref="/analysis"
        />
    );
}
