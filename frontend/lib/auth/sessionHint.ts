'use client';

import { useSyncExternalStore } from 'react';

// Is there a Supabase session cookie in this browser? A HINT for choices that are not security
// decisions (where the header logo links, ADR 0026), read without a request and without making the
// page render per request. Never used for access: the server verifies the token (NX-07).

/** `sb-<project>-auth-token` (or a chunk `.0`, `.1`…), but not the PKCE `-code-verifier` cookie. */
const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=[^;]/;

export function hasSessionCookie(cookieHeader: string): boolean {
    return SESSION_COOKIE.test(cookieHeader);
}

const subscribe = () => () => {};
const readCookie = () => hasSessionCookie(document.cookie);
/** Static HTML is the same for everyone: the server snapshot is "signed out". */
const serverSnapshot = () => false;

/** The session-cookie hint, false while server-rendering and during hydration's first pass. */
export function useSessionHint(): boolean {
    return useSyncExternalStore(subscribe, readCookie, serverSnapshot);
}
