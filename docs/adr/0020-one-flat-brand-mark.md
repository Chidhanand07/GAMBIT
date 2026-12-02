# 0020. One flat brand mark, the source of every logo and icon

- Status: accepted
- Date: 2026-12-03
- Supersedes: ADR 0011

## Context

ADR 0011 generated every icon from `gambit-app-icon-1024-rounded.png`, a 3D gold-textured knight.
At favicon and avatar sizes the texture turns to noise, and it clashed with the flat knight the
landing intro still drew in code (`KnightGlyph`). There were two marks and neither was the source
of the other.

## Decision

- **Single source:** `frontend/assets/brand/gambit-mark.svg`. A `#1B3A2B` rounded square (22%
  corner radius) with a flat gold `#EFBF5B` knight on its base. The knight is the earlier
  `KnightGlyph` shape, scaled 1.2× and centred. No gradients, textures, bevels or shadows; a test
  enforces this.
- **One component:** `components/ui/BrandMark.tsx` serves the copy at `/brand/gambit-mark.svg`. It
  is used for the header badge, the footer, the auth pages, the intro splash (the animation,
  timing and gold dust are unchanged; only the mark is swapped) and MAVERICK's avatar.
  `KnightMark.tsx` (`LogoTile`, `KnightGlyph`) is deleted.
- **Generator:** `scripts/build-brand-icons.js` (sharp) renders, from the SVG:
  - `app/favicon.ico` (16/32/48);
  - `app/icon.png` (512);
  - `app/apple-icon.png` (180, a full-bleed square; iOS rounds it);
  - `public/icons/icon-{192,512}.png`;
  - maskable `public/icons/icon-maskable-{192,512}.png`, full-bleed with the knight at 0.9 scale
    inside the 80% safe zone;
  - the 1200×630 OpenGraph/Twitter card on `#0F1E18` with the mark and the
    "Gambit · Chess, perfected." wordmark.

  `--check` verifies sizes and that the served SVG equals the source. The outputs are committed.
  They reach the browser through Next's file conventions and `app/manifest.ts`.
- **Removed:** the 3D PNGs (`assets/brand/gambit-app-icon-1024*.png`,
  `public/brand/gambit-mark-128.png`, `public/brand/avatar-default.png`) and
  `scripts/generate-brand-assets.js`. A test fails if any of them, or a reference to them,
  comes back in the frontend.

## Consequences

- To change the logo, edit one SVG and run the script.
- The OG wordmark is rendered with the fonts of the machine running the script (Space Grotesk
  when installed, else Helvetica/Arial); the PNG is committed, so production does not depend on
  that machine.
