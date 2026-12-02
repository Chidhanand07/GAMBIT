'use client';

import { useCallback, useEffect, useState } from 'react';

/** Where the ids of games whose result dialog was already shown are kept (per browser). */
export const SEEN_RESULTS_KEY = 'gambit:result-dialog-seen';
const MAX_REMEMBERED = 50;

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

function readSeen(store: KeyValueStore): string[] {
    try {
        const parsed: unknown = JSON.parse(store.getItem(SEEN_RESULTS_KEY) ?? '[]');
        return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

/** True the first time `gameKey` is offered; records it so a refresh never shows it again. */
export function claimResultDialog(gameKey: string, store: KeyValueStore | null): boolean {
    if (!store) return true;
    const seen = readSeen(store);
    if (seen.includes(gameKey)) return false;
    try {
        store.setItem(SEEN_RESULTS_KEY, JSON.stringify([...seen, gameKey].slice(-MAX_REMEMBERED)));
    } catch {
        // Storage full or blocked: still show it this once.
    }
    return true;
}

function browserStore(): KeyValueStore | null {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
}

/**
 * Opens the result dialog once per game end (ADR 0019): when `ended` turns true for `gameKey`,
 * unless this browser already showed it (a refresh of a finished game does not reopen it).
 */
export function useResultDialogOnce(gameKey: string | null, ended: boolean) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!gameKey || !ended) return;
        if (claimResultDialog(gameKey, browserStore())) setOpen(true);
    }, [gameKey, ended]);
    useEffect(() => {
        if (!ended) setOpen(false);
    }, [ended]);
    const close = useCallback(() => setOpen(false), []);
    return { open, close };
}
