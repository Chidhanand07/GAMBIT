import Image from 'next/image';
import { cn } from '@/lib/design/cn';

/** The flat brand mark (ADR 0020): assets/brand/gambit-mark.svg, copied here by scripts/build-brand-icons.js. */
export const BRAND_MARK_SRC = '/brand/gambit-mark.svg';

export type BrandMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'splash';

/** Avatar 24-44px (pass `px`), footer 32px, header 40px, auth card 56px, intro splash 160px. */
const SIZES: Record<BrandMarkSize, number> = { xs: 24, sm: 32, md: 40, lg: 56, splash: 160 };

interface BrandMarkProps {
    size?: BrandMarkSize;
    /** An exact pixel size (e.g. an avatar's); overrides `size`. */
    px?: number;
    className?: string;
    /** The header badge is above the fold. */
    priority?: boolean;
}

/**
 * The one Gambit logo everywhere: header badge, footer, auth pages, intro splash and MAVERICK's
 * avatar. Decorative (the name is always written next to it); an SVG, so it is served unoptimised.
 */
export function BrandMark({ size = 'md', px, className, priority = false }: BrandMarkProps) {
    const side = px ?? SIZES[size];
    return (
        <Image
            src={BRAND_MARK_SRC}
            alt=""
            aria-hidden="true"
            data-brand-mark=""
            width={side}
            height={side}
            unoptimized
            priority={priority}
            className={cn('shrink-0', className)}
        />
    );
}
