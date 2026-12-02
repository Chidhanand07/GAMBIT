'use client';

import { analysisGameHref } from '@/features/analysis/links';
import type { GameScreen } from '../hooks/useGameScreen';
import { useResultDialogOnce } from '../hooks/useResultDialogOnce';
import { outcomeFlags } from '../utils/outcome';
import { materialBalance } from '../utils/material';
import { normalizeReason, summarizeResult, type Outcome } from '../utils/resultSummary';
import { GameResultDialog } from './GameResultDialog';

function outcomeOf(result: string, myColor: 'white' | 'black'): Outcome {
    const f = outcomeFlags(result, myColor);
    if (f.isAborted) return 'aborted';
    if (f.isWin) return 'win';
    if (f.isDraw) return 'draw';
    return 'loss';
}

/** The live game's result popup (ADR 0019): players only, once per game end. */
export function LiveResultDialog({ gameId, screen }: { gameId: string; screen: GameScreen }) {
    const { state, view } = screen;
    const me = state.myColor;
    const ended = state.gameOver !== null && me !== 'spectator';
    const dialog = useResultDialogOnce(ended ? `game:${gameId}` : null, ended);
    if (!state.gameOver || me === 'spectator') return null;

    const { advantage } = materialBalance(screen.liveChess.fen());
    const ratingChange = me === 'white' ? state.whiteRatingChange : state.blackRatingChange;
    const summary = summarizeResult({
        outcome: outcomeOf(state.gameOver.result, me),
        reason: normalizeReason(state.gameOver.reason),
        opponentName: view.opponentName,
        ratingChange: state.gameData?.is_rated ? ratingChange : null,
        materialLead: me === 'white' ? advantage : -advantage,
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
            opponentName={view.opponentName}
            onRematch={state.rematchState === 'idle' ? then(screen.requestRematch) : undefined}
            onNewGame={then(screen.newGame)}
            analyzeHref={analysisGameHref(gameId)}
        />
    );
}
