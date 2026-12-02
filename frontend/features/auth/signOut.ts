import type { SupabaseClient } from '@supabase/supabase-js';

type SignOutAuth = Pick<SupabaseClient['auth'], 'signOut'>;

/** Server route that clears the session cookies it can see (ADR 0006). */
export const SERVER_SIGN_OUT_PATH = '/api/auth/signout';

/**
 * Signs out everywhere (Supabase's default `global` scope revokes every refresh token of the user)
 * and always clears this browser's session (ADR F-174). A global sign-out that fails (offline,
 * Supabase down) returns an error and KEEPS the local session; the local scope then removes it, so
 * the header never shows "signed out" while the session cookie survives.
 */
export async function signOutCompletely(auth: SignOutAuth): Promise<void> {
    const global = await auth.signOut().catch((error: unknown) => ({ error }));
    if (!global.error) return;
    await auth.signOut({ scope: 'local' }).catch(() => undefined);
}

/** Asks the server to expire every Supabase cookie too (ADR 0006). Never throws: sign-out must finish. */
export async function clearServerSession(fetchFn: typeof fetch = fetch): Promise<void> {
    await fetchFn(SERVER_SIGN_OUT_PATH, { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
}

/** Browser and server sign-out, in that order. The caller then does a full page load (ADR 0005). */
export async function signOutEverywhere(auth: SignOutAuth, fetchFn: typeof fetch = fetch): Promise<void> {
    await signOutCompletely(auth);
    await clearServerSession(fetchFn);
}
