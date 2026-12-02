'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_PIECE_SET, type PieceSet } from './pieceSetData';

// The piece-set context (ADR F-147). The shared Piece component draws the set that the nearest
// provider names; the app's provider is the settings (features/settings/SettingsProvider), a
// preview can wrap its own board in another. Only components and hooks are exported here: the
// sets themselves are plain data in pieceSetData.ts, which server code may import (ADR 0001).

const PieceSetContext = createContext<PieceSet>(DEFAULT_PIECE_SET);

export function PieceSetProvider({ value, children }: { value: PieceSet; children: ReactNode }) {
    return <PieceSetContext.Provider value={value}>{children}</PieceSetContext.Provider>;
}

/** The piece set in effect here (the default Gambit set without a provider). */
export function usePieceSet(): PieceSet {
    return useContext(PieceSetContext);
}
