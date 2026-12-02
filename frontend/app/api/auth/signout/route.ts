import { NextRequest, NextResponse } from 'next/server';
import { createResponseCookieClient } from '@/lib/server/supabase';

const HTTP_NO_CONTENT = 204;
/** Every cookie @supabase/ssr writes: the session (`sb-<ref>-auth-token`, chunked `.0`, `.1`, …) and the PKCE verifier. */
const SUPABASE_COOKIE_PREFIX = 'sb-';

// POST /api/auth/signout — clears this browser's Supabase session cookies on the server (ADR 0006).
// The browser has already revoked the session (features/auth/signOut.ts); this removes every
// session cookie the server can see, including chunks the browser client did not know about, so
// the proxy and server components stop seeing a session. PUBLIC: without a session it only
// answers 204. Never reads or logs a cookie value.
export async function POST(request: NextRequest) {
    const response = new NextResponse(null, { status: HTTP_NO_CONTENT });
    try {
        await createResponseCookieClient(request, response).auth.signOut({ scope: 'local' });
    } catch (e) {
        console.warn('[auth/signout] Supabase sign-out failed; clearing the cookies anyway:', (e as Error)?.message);
    }
    for (const { name } of request.cookies.getAll()) {
        if (name.startsWith(SUPABASE_COOKIE_PREFIX)) response.cookies.set(name, '', { path: '/', maxAge: 0 });
    }
    response.headers.set('Cache-Control', 'no-store');
    return response;
}
