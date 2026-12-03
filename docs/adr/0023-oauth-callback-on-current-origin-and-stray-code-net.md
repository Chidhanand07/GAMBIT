# 0023. OAuth returns to the callback on the current origin; a stray `?code=` is forwarded

- Status: accepted
- Date: 2026-12-03

## Context

After Google sign-in, users landed on `/?code=…` and were not signed in.

The page already built `redirectTo` from `window.location.origin + /auth/callback`. When that URL
is not in Supabase's **Redirect URLs** allow-list (for example a preview URL, or the git-main
branch URL), Supabase silently falls back to the **Site URL**. The code then arrives at `/`, where
nothing exchanges it.

## Decision

- `lib/auth/oauthRedirect.ts` (pure) builds `redirectTo`: the callback on the current origin, with
  a `next` only when it is a real destination. It is validated by `postSignInPath`; the default
  `/lobby` is implied. The login page passes its `?redirect=`.
- The callback (unchanged) exchanges the code and redirects to the validated `next`, else
  `/lobby`.
- **Safety net.** The proxy also matches any page whose URL has a `code` query, excluding `api/`,
  `auth/`, `_next/` and files. It forwards the request to `/auth/callback` with the same code (and
  a validated `next`) before any session work. The code is exchanged, the cookies are set, and the
  user ends on `/lobby` with a clean URL.
- The Supabase allow-list must list every origin. See DEPLOY.md and the report.

## Consequences

- Even with a missing allow-list entry, a sign-in that falls back to the Site URL completes on
  that origin. PKCE requires the code to be exchanged on the origin that started the flow, so a
  preview that falls back to production still fails: the allow-list remains the real fix.
- Password-reset links also come back as `/?code=`. They now sign the user in (to `/lobby`)
  instead of doing nothing. A "set a new password" page is still missing (pre-existing).
