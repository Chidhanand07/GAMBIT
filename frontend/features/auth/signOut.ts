import type { SupabaseClient } from '@supabase/supabase-js';

type SignOutAuth = Pick<SupabaseClient['auth'], 'signOut'>;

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
