import { AvatarContent } from '@/components/ui/AvatarFallback';
import { cn } from '@/lib/design/cn';

const SIZES = {
    72: 'h-[72px] w-[72px] text-[30px]',
    56: 'h-14 w-14 text-[24px]',
    44: 'h-11 w-11 text-[15px]',
} as const;

/** A round accent avatar: the photo when there is one, else the brand avatar (decorative, ADR 0012). `name` is not drawn. */
export function ProfileAvatar({ src, size }: { name: string; src: string | null; size: keyof typeof SIZES }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-display font-bold text-on-accent',
                SIZES[size],
            )}
        >
            <AvatarContent src={src} size={size} />
        </span>
    );
}
