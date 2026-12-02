// The piece sets of design/Settings.dc.html ("Board & pieces" → "Piece set", ADR F-147) as plain
// data. No 'use client' on purpose (ADR 0001): the settings model parses `pieceSet` on the server
// (/api/settings), and a value imported from a 'use client' module is only a client reference
// there (`PIECE_SETS.includes` crashed with "t.includes is not a function"). The React context
// that picks the set lives in pieceSets.tsx.

export type PieceSet = 'gambit' | 'classic' | 'lineart';

export const PIECE_SETS: readonly PieceSet[] = ['gambit', 'classic', 'lineart'];
export const PIECE_SET_LABELS: Record<PieceSet, string> = { gambit: 'Gambit', classic: 'Classic', lineart: 'Line art' };
export const DEFAULT_PIECE_SET: PieceSet = 'gambit';
