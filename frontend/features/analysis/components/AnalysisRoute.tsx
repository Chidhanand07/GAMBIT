'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnalysisContainer } from './AnalysisContainer';

export type AnalysisSearchParams = { game?: string | string[] };

/** The `game` query parameter, when it is a single non-empty value (the route validates it). */
export function gameIdFrom(params: AnalysisSearchParams): string | null {
    return typeof params.game === 'string' && params.game ? params.game : null;
}

/** Reads `?game=` in the browser, so the page itself is static (ADR 0026). */
function AnalysisWithParams() {
    const params = useSearchParams();
    return <AnalysisContainer gameId={gameIdFrom({ game: params?.get('game') ?? undefined })} />;
}

/**
 * The analysis screen, opened on `?game=<id>` when given. The query is read on the client inside
 * Suspense: the static shell streams at once, and the board needs no server data.
 */
export function AnalysisRoute() {
    return (
        <Suspense fallback={<AnalysisContainer gameId={null} />}>
            <AnalysisWithParams />
        </Suspense>
    );
}
