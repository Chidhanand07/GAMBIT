# 0002. `GET /api/settings` fails soft; `PATCH` does not

- Status: accepted (refines F-171)
- Date: 2026-12-03
- PR: fix/landing-500 (#60)

## Context

`GET /api/settings` returned 500 when `public.user_preferences` was missing (`PGRST205`, before
the owner applied the migrations) and when mapping the row threw (ADR 0001). The settings page
and every page that reads preferences then failed.

## Decision

- GET guards the whole read-and-map step. On any failure it returns `200` with the defaults,
  `stored: false` and `unavailable: true`.
- It logs one structured line:
  `console.error('[api/settings] preferences unavailable, serving the defaults', { event: 'preferences_unavailable', stage: 'read' | 'map', code, message })`.
  The log has no user id and no row data.
- The response never includes the database message.
- `features/settings/store.ts` treats `unavailable: true` as a load failure. It does not show
  the defaults as the user's choices, so a user who turned "show online" off is never shown
  (or saved back) as on.
- `PATCH` keeps its error status (500 on a failed write). A save that did not happen must not
  look saved.

## Consequences

While the table is unreadable, users see the defaults and a "could not load" state, not a
crash. The logged code (`PGRST205`) points the operator to `npm run db:drift` (ADR 0003).
