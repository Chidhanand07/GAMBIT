'use client';

import { useEffect } from 'react';

import type { NavigationTarget } from '../board';

export type NavigationStep = NavigationTarget;

const KEY_STEPS: Readonly<Record<string, NavigationStep>> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    Home: 'first',
    End: 'last',
};

/**
 * ArrowLeft / ArrowRight report a step of -1 / +1, Home / End the first / last position (ignored
 * while typing in an input or textarea). The caller moves the cursor; this hook owns no state, so
 * no state setter runs inside another setter's updater (F14).
 */
export function useArrowKeyNavigation(onStep: (delta: NavigationStep) => void) {
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
            const step = KEY_STEPS[e.key];
            if (step === undefined) return;
            e.preventDefault();
            onStep(step);
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [onStep]);
}
