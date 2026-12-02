# 0006. Sign-out also clears the session cookies on the server

- Status: accepted
- Date: 2026-12-03
- PR: fix/google-account-chooser (#61)

## Context

Sign-out ran only in the browser: `signOutCompletely` uses global scope, falling back to local
(ADR F-174). The browser client removes the cookies it knows about. The server can see cookies
the browser client does not clear, and those would keep the proxy seeing a session:

- stale chunks (`sb-<ref>-auth-token.N`) from a larger earlier session;
- a leftover PKCE `code-verifier`.

## Decision

- New route `POST /api/auth/signout`:
  - calls `auth.signOut({ scope: 'local' })` on a server client bound to the request and
    response cookies;
  - then expires every `sb-*` cookie in the request (`Max-Age=0`, `Path=/`);
  - answers 204 with `Cache-Control: no-store`.
  - It is public: without a session it does nothing. It never logs a cookie value.
- `signOutEverywhere(auth)` runs the browser sign-out, then this route. A failed route call
  never blocks the sign-out. The header then does a full page load to `/` (ADR 0005).

## Consequences

A cross-site page could POST to this route and sign the user out of this browser. That is no
worse than any sign-out link. It cannot read or change anything.
