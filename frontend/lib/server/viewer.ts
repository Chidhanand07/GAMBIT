import 'server-only';
import { cache } from 'react';
import { unstable_rethrow } from 'next/navigation';
import type { Viewer, ViewerProfile } from '@/types/viewer';
import { getVerifiedUserId } from './identity';
import { createUserClient } from './supabase';

// The viewer of a public page (the landing): verified claims first (identity.ts), then the
// viewer's own profile read AS that user, so RLS and the column grants apply (NX-08, SEC-03).

const VIEWER_COLUMNS = 'id, username, display_name, avatar_url, rating_rapid';

const GUEST: Viewer = { status: 'guest' };
const UNKNOWN: Viewer = { status: 'unknown' };

/**
 * The landing must not wait on Supabase (ADR F-173): past this, the viewer is `unknown` and the
 * header resolves it in the browser instead. Supabase answers a healthy request in well under 1 s.
 */
export const VIEWER_TIMEOUT_MS = 2500;

/** The allow-listed fields of a profile row (NX-04); null when the row is not usable. */
export function toViewerProfile(row: Record<string, unknown> | null): ViewerProfile | null {
    if (!row || typeof row.id !== 'string' || typeof row.username !== 'string') return null;
    const text = (v: unknown) => (typeof v === 'string' ? v : null);
    return {
        id: row.id,
        username: row.username,
        display_name: text(row.display_name),
        avatar_url: text(row.avatar_url),
        rating_rapid: typeof row.rating_rapid === 'number' ? row.rating_rapid : null,
    };
}

/** The verified viewer and their profile; throws only what `getVerifiedUserId` throws. */
async function resolveViewer(): Promise<Viewer> {
    const userId = await getVerifiedUserId();
    if (!userId) return GUEST;
    try {
        const client = await createUserClient();
        const { data, error } = await client.from('profiles').select(VIEWER_COLUMNS).eq('id', userId).maybeSingle();
        const profile = error ? null : toViewerProfile(data);
        return profile ? { status: 'signed-in', profile } : UNKNOWN;
    } catch (e) {
        console.error('[viewer] could not read the viewer profile:', (e as Error)?.message ?? e);
        return UNKNOWN;
    }
}

/**
 * The current request's viewer. Reads the request cookies, so a page that calls it renders per
 * request and is never cached (NX-11). Never throws and never waits past VIEWER_TIMEOUT_MS: any
 * failure, or a slow Supabase, gives `unknown` (F-173). Next's own signals (dynamic usage during
 * the build) are rethrown, so the route still renders per request.
 */
export const getViewer = cache(async function getViewer(): Promise<Viewer> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<Viewer>((resolve) => {
        timer = setTimeout(() => {
            console.warn(`[viewer] no answer within ${VIEWER_TIMEOUT_MS} ms; rendering an unknown viewer`);
            resolve(UNKNOWN);
        }, VIEWER_TIMEOUT_MS);
    });
    try {
        return await Promise.race([resolveViewer(), timedOut]);
    } catch (e) {
        unstable_rethrow(e);
        console.error('[viewer] could not verify the viewer:', (e as Error)?.message ?? e);
        return UNKNOWN;
    } finally {
        clearTimeout(timer);
    }
});
