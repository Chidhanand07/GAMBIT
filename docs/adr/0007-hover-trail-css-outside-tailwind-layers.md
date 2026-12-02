# 0007. Hover-trail CSS lives outside Tailwind's layers, and `lib/` is in `content`

- Status: accepted
- Date: 2026-12-03
- PR: fix/hover-trail-css

## Context

The background hover trail (design/HANDOFF.md §4.1) showed no fading trace in production.

- Its rules were in `@layer components` in `app/globals.css`. Tailwind v3 purges a layered rule
  when it finds none of the rule's class names in its `content` files.
- `content` covered `pages/`, `components/`, `features/` and `app/`. The trail's `.tc` and
  `.gtrace` elements are created in code, in `lib/design/hoverTrail.ts`.
- Reproduced by compiling `globals.css` with the app's config on `main`:
  - the `.gtrace { … animation: gtrace … }` rule was missing;
  - only the reduced-motion `.gtrace, .ghl` rule survived, kept alive by `.ghl`;
  - `.tc` survived only because the token `tc` (time control) happens to appear in feature code.

## Decision

- Add `./lib/**/*.{js,ts,jsx,tsx}` to Tailwind `content`.
- Move the whole trail block out of `@layer components` and append it unlayered at the end of
  `globals.css`. Unlayered CSS is never purged, so the trail cannot depend on where a class
  name happens to appear.
  - This is safe for the cascade: the trail elements (`.g-trail`, `.tc`, `.ghl`, `.gtrace`)
    carry no utility classes, and no other element uses these names.
  - A safelist was rejected. It would need every compound selector (`.tc.hot`, `.ghl.on`,
    `:nth-child` variants) kept in sync by hand.
- Guards:
  - `__tests__/design/trailCss.test.ts` compiles the stylesheet as `next build` does and checks
    every trail rule, the 2.4 s keyframe, the glyph reveals and the gold glow.
  - The Frontend CI job checks the real build output for `.gtrace{`, `.g-trail{`, `.tc{` and
    `@keyframes gtrace`.

## Consequences

Any future class that only appears in `lib/` is now generated too. Other component rules stay
in `@layer components`.
