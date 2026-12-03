import { oauthRedirectTo } from '@/lib/auth/oauthRedirect';
import { createClient } from '@/lib/supabase/client';

export const GOOGLE_SIGN_IN_FAILED = 'Google sign-in failed. Please try again.';

/**
 * Google's own query parameters: `prompt=select_account` shows the account chooser every time, so
 * a user signed in to several Google accounts (or who just signed out) can pick one (ADR F-174).
 */
export const GOOGLE_QUERY_PARAMS = { prompt: 'select_account' } as const;

/**
 * Starts the Google OAuth redirect via Supabase (login and signup pages), coming back to the
 * callback on the current origin (ADR 0023), then to `next` when given (validated there).
 * Calls `onError` with the shared message when Supabase returns an error or throws.
 */
export async function startGoogleSignIn(onError: (message: string) => void, next?: string | null): Promise<void> {
    try {
        const supabase = createClient();
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: oauthRedirectTo(window.location.origin, next),
                queryParams: { ...GOOGLE_QUERY_PARAMS },
            },
        });
        if (error) onError(GOOGLE_SIGN_IN_FAILED);
    } catch {
        onError(GOOGLE_SIGN_IN_FAILED);
    }
}
