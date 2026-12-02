# 0005. After a sign-in change, never return to an auth page and always do a full page load

- Status: accepted
- Date: 2026-12-03
- PR: fix/google-account-chooser (#61)

## Context

Users reported being sent back to the login page after signing in. The session code checks out:

- the proxy (`proxy.ts`) and `lib/server/sessionRefresh.ts` use `getClaims()`;
- refreshed cookies are carried onto the redirect;
- the browser and server clients use the same cookie encoding (`raw`);
- `SecondFactorGate` skips the auth pages.

Two mechanisms can still send a signed-in user back to `/login`:

1. **Auth pages as the destination.** `safeRedirectPath` correctly accepts any same-site
   path, so `?redirect=/login?redirect=…` or `?next=/login` were followed after a sign-in.
   That restarts the flow, and with the proxy's `?redirect=` it nests.
   - `features/auth/hooks/useLogin.ts:41`
   - `features/auth/hooks/useSignInExchange.ts:38`
   - `app/auth/callback/route.ts:26`
2. **Client navigation after the cookies change.**
   - Password login: `router.push(target)` then `router.refresh()` (`useLogin.ts:41-42`).
   - OAuth exchange: `router.replace(next)` (`useSignInExchange.ts:50`).
   - Sign-out: `router.push('/')` then `router.refresh()` (`AppHeaderContainer.tsx:84-85`).

   All three navigate inside the client router. The router can still hold renders from before
   the change: the proxy's redirect to `/login` for a prefetched protected page, and the
   signed-in header after sign-out. A refresh issued straight after a push races it. Sign-up
   already avoids this with a full page load (F-024, `features/auth/signup.ts`).

The loop was not reproduced against production. This fix removes both mechanisms.

## Decision

- `postSignInPath(candidate)` in `lib/safeRedirect.ts` is `safeRedirectPath`, except that the
  auth pages fall back to `/lobby`:
  - `/login`
  - `/signup`
  - `/auth/*`
  - `/reset-password`

  It is used after a sign-in: in the OAuth callback, the OAuth exchange page and password
  login. `safeRedirectPath` itself is unchanged; `/auth/confirm` still uses it, so a recovery
  link can go to `/reset-password`.
- After password login, a successful OAuth exchange, and sign-out, the page does a full page
  load (`fullPageLoad`, the function sign-up uses). The proxy and server components then see
  the new cookies on the very next request.

## Consequences

- One full reload after sign-in and after sign-out. That is the moment the whole page changes
  anyway.
- Not covered here: Google sign-in still lands on `/lobby` instead of the page's `?redirect=`.
  `redirectTo` would need a `?next=`, and Supabase's redirect allow-list must accept that URL
  first. Left as a follow-up, because a URL outside the allow-list breaks the sign-in.
