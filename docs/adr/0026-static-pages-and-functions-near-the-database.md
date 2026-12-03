# 0026. Pages are static again; server functions run next to the database

- Status: accepted
- Date: 2026-12-03
- Supersedes: ADR 0022

## Context

Everything felt slow. Measured on production (curl, signed out, 5 runs, median TTFB):

| Page | TTFB | Rendering | `x-vercel-id` |
|---|---|---|---|
| `/` | 452 ms | per request | `bom1::iad1` |
| `/analysis` | 609 ms | per request | `bom1::iad1` |

There were two causes:

- **ADR 0022** made the root layout read the session to choose the logo link, so **every** page
  rendered per request.
- **Wrong region.** The functions run in **iad1** (US East), while Supabase is in Tokyo
  (ap-northeast-1). Every server query crossed the Pacific, and the edge that served the
  measurement was bom1 (Mumbai).

## Decision

- **Logo link without server work.** The header reads a session-cookie *hint* in the browser
  (`lib/auth/sessionHint.ts`). `useSyncExternalStore` gives "signed out" for the static HTML and
  the real value right after hydration, before any click. The loaded profile then decides. The
  layout no longer reads cookies, so static pages are static again. The hint is never used for
  access.
- **Home vs logo.** `HeaderRoutes.home` (site menu) is `/` for everyone; `HeaderRoutes.logo` is
  `/lobby` when signed in.
- **Region.** `frontend/vercel.json` pins functions to **hnd1** (Tokyo), next to the database.
- **`/analysis` static.** It reads `?game=` in the browser (`useSearchParams` inside Suspense);
  the board needs no server data.
- **Per-request dedupe.** `getViewer()` is wrapped in React `cache()`.
- **No waterfall.** The profile's friends list and pending requests load in parallel.
- **Engine.** The analysis engine loads only when switched on (ADR 0025).

`/` stays per request: its header and hero buttons are personalised from the server viewer
(F-112, F-173). It gets faster from the region pin. Avoiding the profile query there would change
what it shows.

## Consequences

- Static pages are served from the CDN. Functions are about 1 ms from Supabase instead of about
  150 ms each way.
- Users far from Tokyo pay their own latency to hnd1 for dynamic requests, instead of iad1 paying
  it to Tokyo on every query.
