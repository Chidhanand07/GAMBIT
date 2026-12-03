# 0022. The header logo links to the lobby when signed in, decided on the server

- Status: superseded by ADR 0026 (pages static again)
- Date: 2026-12-03

## Context

The header logo always linked to `/` (`HEADER_ROUTES.home`), so signed-in players were sent to
the marketing landing page instead of the lobby. Choosing the target in the browser would change
the link after hydration, a visible flash of the wrong target. Static HTML is shared by every
visitor, so a per-user link has to be rendered per request.

## Decision

- The root layout asks `isViewerSignedIn()` (`lib/server/viewer.ts`) once per request. It wraps
  the existing session helper `getVerifiedUserId()`: verified claims, checked locally against the
  cached JWKS, no profile query. It times out after 1.5 s and never throws.
- The layout passes the answer to `AppHeaderContainer`; the landing's `SeededAppHeader` uses its
  server viewer.
- `logoHref()` (`features/navigation/navLinks.ts`) gives `/lobby` when signed in, else `/`. While
  the profile loads it uses the server's answer; once loaded, the browser's. They differ only when
  the server check timed out.

## Consequences

- The logo is right on the first paint, with no flash.
- The root layout reads the request cookies, so every page renders per request instead of being
  prerendered (NX-11). Most pages already needed the session in the browser; the extra server
  work is one local JWT verification per request.
- Sign-in and sign-out are full page loads (ADR 0005), so the layout re-renders with the new
  answer.
