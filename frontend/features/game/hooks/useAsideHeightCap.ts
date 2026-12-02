'use client';

import { useEffect, useState, type RefObject } from 'react';

/**
 * The board column's height while the side panel sits beside it, else null (stacked on narrow
 * screens). GameLayout caps the side panel at that height so the moves list scrolls inside it
 * instead of stretching the row and leaving empty space under the board.
 */
export function useAsideHeightCap(
    boardRef: RefObject<HTMLElement | null>,
    asideRef: RefObject<HTMLElement | null>,
    /** False while there is no side panel (focus mode); the cap is re-measured when it comes back. */
    enabled: boolean,
): number | null {
    const [cap, setCap] = useState<number | null>(null);
    useEffect(() => {
        const board = boardRef.current;
        const aside = asideRef.current;
        if (!enabled || !board || !aside || typeof ResizeObserver === 'undefined') {
            setCap(null);
            return;
        }
        const measure = () => setCap(asideCap(board.getBoundingClientRect(), aside.getBoundingClientRect()));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(board);
        window.addEventListener('resize', measure);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [boardRef, asideRef, enabled]);
    return cap;
}

type Box = Pick<DOMRect, 'top' | 'left' | 'height'>;

/** Side by side (the panel starts to the right of the board, on the same row): the board's height. */
export function asideCap(board: Box, aside: Box): number | null {
    const sideBySide = aside.left > board.left && Math.abs(aside.top - board.top) < 2;
    return sideBySide && board.height > 0 ? Math.round(board.height) : null;
}
