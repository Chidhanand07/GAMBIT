'use client';

import { useCallback, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { gameFromFen, gameFromPgn, replayTo, resolveSquareClick, START_FEN, stepIndex } from '../board';
import { useArrowKeyNavigation, type NavigationStep } from './useArrowKeyNavigation';

/** The selected square and its legal targets. */
function useSelection() {
    const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
    const [legalTargets, setLegalTargets] = useState<Square[]>([]);
    const clearSelection = useCallback(() => {
        setSelectedSquare(null);
        setLegalTargets([]);
    }, []);
    return { selectedSquare, legalTargets, setSelectedSquare, setLegalTargets, clearSelection };
}

/**
 * Analysis board state: the current position, the move history (a single line;
 * a new move from an earlier position truncates it), selection and navigation.
 */
export function useAnalysisBoard() {
    const [game, setGame] = useState<Chess>(() => new Chess());
    const [moveHistory, setMoveHistory] = useState<Move[]>([]);
    /** Where the line begins: the standard position, a loaded FEN, or a PGN's [FEN] tag. */
    const [startFen, setStartFen] = useState(START_FEN);
    const [currentMoveIndex, setCurrentMoveIndex] = useState(-1);
    const { selectedSquare, legalTargets, setSelectedSquare, setLegalTargets, clearSelection } = useSelection();

    const navigateToMove = useCallback(
        (index: number) => {
            setGame(replayTo(moveHistory, index, startFen));
            setCurrentMoveIndex(index);
            clearSelection();
        },
        [moveHistory, startFen, clearSelection],
    );

    const handleSquareClick = useCallback(
        (square: Square) => {
            const outcome = resolveSquareClick(game, selectedSquare, square);
            if (outcome.type === 'none') return;
            if (outcome.type === 'select') {
                setSelectedSquare(square);
                setLegalTargets(outcome.targets);
                return;
            }
            if (outcome.type === 'move') {
                const newHistory = [...moveHistory.slice(0, currentMoveIndex + 1), outcome.move];
                setMoveHistory(newHistory);
                setCurrentMoveIndex(newHistory.length - 1);
                setGame(outcome.game);
            }
            clearSelection();
        },
        [game, selectedSquare, moveHistory, currentMoveIndex, setSelectedSquare, setLegalTargets, clearSelection],
    );

    const stepBy = useCallback(
        (step: NavigationStep) => navigateToMove(stepIndex(currentMoveIndex, moveHistory.length, step)),
        [moveHistory.length, currentMoveIndex, navigateToMove],
    );
    useArrowKeyNavigation(stepBy);

    /** Replace the whole line, put the cursor on its last move and drop the selection (F14). */
    const loadLine = (g: Chess, history: Move[], start: string) => {
        setGame(g);
        setStartFen(start);
        setMoveHistory(history);
        setCurrentMoveIndex(history.length - 1);
        clearSelection();
    };
    /** Start a fresh line from `fen` (throws on an invalid FEN). */
    const loadPosition = (fen: string) => {
        const g = gameFromFen(fen);
        loadLine(g, [], g.fen());
    };
    /** Load a PGN and jump to its last move (throws on an invalid PGN). */
    const loadPgn = (pgn: string) => {
        const { game: g, history, startFen: start } = gameFromPgn(pgn);
        loadLine(g, history, start);
    };

    const nav = { navigateToMove, handleSquareClick, loadPosition, loadPgn };
    return { game, moveHistory, currentMoveIndex, selectedSquare, legalTargets, ...nav };
}
