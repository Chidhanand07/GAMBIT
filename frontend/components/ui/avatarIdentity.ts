// What an avatar without a photo shows (ADR 0021): the user's initial on a colour picked from a small
// brand palette, the same colour for the same user everywhere. Pure, so it is tested on its own.

/** Background / ink pairs from the brand palette (all pass WCAG AA for one bold letter). */
export const AVATAR_PALETTE = [
    { bg: '#EFBF5B', fg: '#10140F' },
    { bg: '#5BD69A', fg: '#10140F' },
    { bg: '#8FC1E3', fg: '#10140F' },
    { bg: '#F0A58C', fg: '#10140F' },
    { bg: '#C3A6E8', fg: '#10140F' },
    { bg: '#2F6B4F', fg: '#F6F0E0' },
] as const;

export type AvatarColors = (typeof AVATAR_PALETTE)[number];

/** The first user-perceived character (an emoji or accented letter stays whole), else null. */
function firstGrapheme(text: string): string | null {
    const trimmed = text.trim();
    if (!trimmed) return null;
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        const first = segmenter.segment(trimmed)[Symbol.iterator]().next();
        if (!first.done) return first.value.segment;
    }
    return Array.from(trimmed)[0] ?? null;
}

/** The initial: from the display name, else the username, else "?"; letters upper-cased. */
export function avatarInitial(displayName: string | null | undefined, username?: string | null): string {
    const g = firstGrapheme(displayName ?? '') ?? firstGrapheme(username ?? '');
    return g ? g.toLocaleUpperCase() : '?';
}

/** FNV-1a: a small, stable string hash (the same id always gives the same colour). */
function hash(text: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

/** The palette entry for `seed` (the user id; the username when no id is at hand). */
export function avatarColors(seed: string | null | undefined): AvatarColors {
    return AVATAR_PALETTE[hash(seed ?? '') % AVATAR_PALETTE.length];
}
