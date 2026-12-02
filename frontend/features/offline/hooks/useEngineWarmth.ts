'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { wakeMaverick } from '@/lib/api/offline';
import { nextWarmth, type EngineWarmth, type WarmthEvent } from '../engineStatus';
import { startKeepWarm } from '../keepWarm';

/**
 * What the page knows about MAVERICK's engine (ADR 0018): `ping` wakes it and records whether its
 * /health answered; `report` records what a move request showed.
 */
export function useEngineWarmth() {
    const [warmth, setWarmth] = useState<EngineWarmth>('unknown');
    const warmthRef = useRef<EngineWarmth>('unknown');
    const apply = useCallback((event: WarmthEvent) => {
        warmthRef.current = nextWarmth(warmthRef.current, event);
        setWarmth(warmthRef.current);
    }, []);
    const ping = useCallback(async () => {
        const ready = await wakeMaverick();
        if (ready !== null) apply({ ready });
    }, [apply]);
    return { warmth, ping, report: apply };
}

/** Pings every few minutes while `active` and the tab is visible (Render sleeps after 15 idle minutes). */
export function useKeepEngineWarm(active: boolean, ping: () => Promise<void> | void) {
    useEffect(() => {
        if (!active || typeof document === 'undefined') return;
        return startKeepWarm(() => void ping(), document);
    }, [active, ping]);
}
