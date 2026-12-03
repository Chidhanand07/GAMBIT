import { NextResponse, type NextRequest } from 'next/server';
import { strayCodeForward } from '@/lib/auth/oauthRedirect';
import { carrySession, refreshSession } from '@/lib/server/sessionRefresh';

// Next 16 proxy (was middleware.ts). Three jobs only (NX-09):
//   1. forward an OAuth `?code=` that landed on a page to the callback (ADR 0023);
//   2. let @supabase/ssr refresh the session cookies;
//   3. send visitors without a verified session away from pages that need one.
// It is an optimistic redirect, NOT an authorization check: every route handler calls
// requireUser() itself, and the data is protected there (and by RLS).

const LOGIN_PATH = '/login';

export async function proxy(request: NextRequest) {
    const forward = strayCodeForward(request.nextUrl);
    if (forward) return NextResponse.redirect(forward);

    const { response, userId } = await refreshSession(request);
    if (userId) return response;

    const { pathname, search } = request.nextUrl;
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = '';
    url.searchParams.set('redirect', pathname + search);
    // Keep whatever Supabase set or cleared while trying to refresh.
    return carrySession(response, NextResponse.redirect(url));
}

// Allow-list: the proxy runs on pages that require a session, and on any page whose URL carries
// an OAuth `code` (only to forward it). API routes verify the caller themselves; other public
// pages and static files never reach this code.
export const config = {
    matcher: [
        {
            source: '/((?!api/|auth/|_next/|.*\\..*).*)',
            has: [{ type: 'query', key: 'code' }],
        },
        '/lobby/:path*',
        '/game/:path*',
        '/profile/:path*',
        '/leaderboard/:path*',
        '/settings/:path*',
        '/challenge/:path*',
    ],
};
