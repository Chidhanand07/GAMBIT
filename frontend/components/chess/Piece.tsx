'use client';

import { memo } from 'react';
import { PieceArt, type PieceProps } from './pieceArt';
import { usePieceSet } from './pieceSets';

// A client module because it reads the piece-set context (ADR F-147). A Server Component that
// needs a piece draws `PieceArt` with an explicit set instead (F-170).

export { pieceName } from './pieceArt';

/** One chess piece in the current piece set (decorative: the board names the square's contents). */
function PieceSvg(props: PieceProps) {
    return <PieceArt {...props} set={usePieceSet()} />;
}

export const Piece = memo(PieceSvg);
