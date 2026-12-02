'use client';

import { useEffect } from 'react';
import { wakeMaverick } from '@/lib/api/offline';

/**
 * Starts MAVERICK's engine booting as soon as the player shows interest (ADR 0018): rendered where
 * "Computer" is chosen, so a sleeping Render instance has the setup time to wake. Renders nothing.
 */
export function WakeMaverick() {
    useEffect(() => {
        void wakeMaverick();
    }, []);
    return null;
}
