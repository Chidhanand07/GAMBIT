# 0012. One shared default avatar

- Status: superseded by ADR 0021 (initials avatar)
- Date: 2026-12-03

## Context

`Avatar`, `RankAvatar` and `ProfileAvatar` each drew their own placeholder (an initial on a coloured
disc) when a user had no photo, so the same user looked different on each page.

## Decision

`components/ui/AvatarFallback.tsx` owns the placeholder: `DEFAULT_AVATAR_SRC`
(`/brand/avatar-default.png`, from ADR 0011), `AvatarFallback` and `AvatarContent({ src, size })`.
All three components render `AvatarContent`. Their name/initial props stay in the API (callers are
unchanged, and the name still feeds `alt`/`aria-label`) but are no longer drawn.

## Consequences

- Every avatar without a photo looks the same; `__tests__/components/ui/avatarFallback.test.tsx`
  covers all three.
- Users without a photo can no longer be told apart by their initial. Lists, the leaderboard and the
  game header show the name beside the avatar; a screen showing an avatar alone would lose that cue.
