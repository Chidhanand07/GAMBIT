# 0021. One avatar component: photo, else a coloured initial; photo upload is planned

- Status: accepted
- Date: 2026-12-03
- Supersedes: ADR 0012

## Context

ADR 0012 showed the app icon to every user without a photo, so every such user looked the same
(the Gambit logo). Avatars were also drawn by four components: `Avatar`, `RankAvatar`,
`ProfileAvatar`, and hand-written initial circles in the profile's Friends and Overview tabs.

## Decision

- `components/ui/Avatar.tsx` is the only avatar.
  - With `avatar_url`: the photo.
  - Without it: the first character of the display name, else the username, else `?`. The first
    character is a whole grapheme, so emoji and accented letters stay intact. It sits on a colour
    from a six-entry brand palette (`avatarIdentity.ts`), picked by an FNV-1a hash of the user id,
    or the username where the id is not at hand, so a user has the same colour everywhere.
  - `bot`: MAVERICK gets the flat brand mark (ADR 0020).
  - Sizes: presets, or an exact `px` for the leaderboard and settings boxes.
- `RankAvatar`, `ProfileAvatar` and `AvatarFallback` are deleted. The header, lobby friends,
  game player bars, leaderboard (table and podium), profile (hero, Friends, Overview), challenge
  card and settings previews all render `Avatar`.
- **Photo upload is planned, not built.** Users get a photo today only from their OAuth provider
  (Google), stored in `profiles.avatar_url`. An upload flow (Supabase Storage bucket, size and
  type limits, moderation, a settings control) will be its own change. `Avatar` already shows any
  `avatar_url`, so the upload needs no avatar change.

## Consequences

- Users without photos can be told apart again.
- Online game seats seed the colour from the player's name: the seat view does not carry the id.
  A renamed user may change colour there.
