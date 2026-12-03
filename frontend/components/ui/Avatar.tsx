import { AvatarImage } from '@/components/ui/AvatarImage';
import { BrandMark } from '@/components/ui/BrandMark';
import { cn } from '@/lib/design/cn';
import { avatarColors, avatarInitial } from './avatarIdentity';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';
export type AvatarTone = 'accent' | 'surface';
export type AvatarStatus = 'online' | 'away' | 'offline';

/** Pixel size per preset: 36 / 40 / 52 / 96px (any other size: `px`). */
const PRESET_PX: Record<AvatarSize, number> = { sm: 36, md: 40, lg: 52, xl: 96 };

/** The ring around the circle: none on accent avatars, a 1.5px line on surface ones. */
const TONES: Record<AvatarTone, string> = {
    accent: '',
    surface: 'box-content border-1.5 border-line',
};

const STATUS: Record<AvatarStatus, string> = {
    online: 'bg-success',
    away: 'bg-accent',
    offline: 'bg-ink-disabled',
};

export interface AvatarProps {
    /** Display name; its first letter is the initial (else `username`'s). */
    name: string | null | undefined;
    username?: string | null;
    /** Picks the initial's colour, so a user looks the same everywhere (else `username`, then `name`). */
    userId?: string | null;
    src?: string | null;
    /** MAVERICK, the computer opponent: the flat Gambit badge (ADR 0020). */
    bot?: boolean;
    size?: AvatarSize;
    /** An exact size in px, for boxes the presets do not cover (leaderboard, settings). */
    px?: number;
    tone?: AvatarTone;
    status?: AvatarStatus;
    /** The profile hero's double ring (bg-base gap, then accent). */
    ring?: boolean;
    /** The leaderboard's number one: a gold ring. */
    gold?: boolean;
    className?: string;
}

function AvatarFace({ name, username, userId, src, bot, px }: AvatarProps & { px: number }) {
    if (bot) return <BrandMark px={px} className="h-full w-full" />;
    if (src) return <AvatarImage src={src} size={px} />;
    const colors = avatarColors(userId || username || name);
    return (
        <span
            data-avatar-initial=""
            className="flex h-full w-full items-center justify-center font-display font-bold leading-none"
            style={{ backgroundColor: colors.bg, color: colors.fg, fontSize: Math.round(px * 0.42) }}
        >
            {avatarInitial(name, username)}
        </span>
    );
}

/**
 * The one avatar of the app (ADR 0021): the photo when there is one, else the user's initial on a
 * colour stable for that user; MAVERICK gets the brand badge. Decorative (`aria-hidden`): the name
 * is always written next to it.
 */
export function Avatar(props: AvatarProps) {
    const { size = 'sm', tone = 'accent', status, ring = false, gold = false, className } = props;
    const px = props.px ?? PRESET_PX[size];
    const dot = px >= 52 ? 'h-[13px] w-[13px] border-[2.5px]' : 'h-[11px] w-[11px] border-2';
    return (
        <span
            aria-hidden="true"
            data-avatar=""
            style={{ width: px, height: px }}
            className={cn(
                'relative flex shrink-0 items-center justify-center rounded-full',
                TONES[tone],
                ring && 'shadow-avatar-ring',
                gold && 'box-content border-2 border-accent',
                className,
            )}
        >
            <span className="h-full w-full overflow-hidden rounded-full">
                <AvatarFace {...props} px={px} />
            </span>
            {status && (
                <span
                    data-presence={status}
                    className={cn(
                        'absolute -bottom-[2px] -right-[2px] box-content rounded-full border-bg-base',
                        dot,
                        STATUS[status],
                    )}
                />
            )}
        </span>
    );
}
