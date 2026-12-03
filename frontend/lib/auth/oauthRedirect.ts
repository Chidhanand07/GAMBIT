// The OAuth round trip's URLs (ADR 0023). Pure, shared by the sign-in pages (browser) and the proxy.
import { DEFAULT_REDIRECT_PATH, postSignInPath } from '@/lib/safeRedirect';

/** The route that exchanges an OAuth `?code=` for a session (app/auth/callback/route.ts). */
export const AUTH_CALLBACK_PATH = '/auth/callback';

/**
 * Where Supabase sends the browser back after Google: the callback on the origin the user is on
 * (production, the git-main branch URL or a preview), with `next` only when it is a real
 * destination (validated like every post-sign-in path; the default /lobby is implied).
 */
export function oauthRedirectTo(origin: string, next?: string | null): string {
    const url = new URL(AUTH_CALLBACK_PATH, origin);
    const target = postSignInPath(next);
    if (next && target !== DEFAULT_REDIRECT_PATH) url.searchParams.set('next', target);
    return url.toString();
}

/**
 * Safety net for an OAuth code that landed on a page instead of the callback (Supabase falls back
 * to the Site URL when `redirectTo` is not in its allow-list): the callback URL that finishes the
 * sign-in with the same code, or null when `url` carries no code or already is the callback.
 */
export function strayCodeForward(url: URL): URL | null {
    const code = url.searchParams.get('code');
    if (!code || url.pathname.startsWith(AUTH_CALLBACK_PATH)) return null;
    const forward = new URL(AUTH_CALLBACK_PATH, url.origin);
    forward.searchParams.set('code', code);
    const next = url.searchParams.get('next');
    if (next) forward.searchParams.set('next', postSignInPath(next));
    return forward;
}
