// Keeps MAVERICK's engine awake while a game against it is open (ADR 0018). Render's free plan stops
// the engine after 15 idle minutes; one ping every KEEP_WARM_INTERVAL_MS while the tab is visible
// keeps it up. Hidden tab: no pings (the player is away, and the engine may sleep). Visible again:
// one ping at once, so a sleeping engine starts booting before the next move.

export const KEEP_WARM_INTERVAL_MS = 5 * 60_000;

/** The slice of `document` the scheduler needs (tests pass a fake). */
export interface VisibilitySource {
    readonly visibilityState: DocumentVisibilityState;
    addEventListener(type: 'visibilitychange', listener: () => void): void;
    removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/** Starts pinging; returns the function that stops it for good. */
export function startKeepWarm(
    ping: () => void,
    doc: VisibilitySource,
    intervalMs: number = KEEP_WARM_INTERVAL_MS,
): () => void {
    let timer: ReturnType<typeof setInterval> | null = null;
    const stopTimer = () => {
        if (timer !== null) clearInterval(timer);
        timer = null;
    };
    const startTimer = () => {
        if (timer === null) timer = setInterval(ping, intervalMs);
    };
    const onVisibility = () => {
        if (doc.visibilityState === 'visible') {
            ping();
            startTimer();
        } else {
            stopTimer();
        }
    };
    if (doc.visibilityState === 'visible') startTimer();
    doc.addEventListener('visibilitychange', onVisibility);
    return () => {
        stopTimer();
        doc.removeEventListener('visibilitychange', onVisibility);
    };
}
