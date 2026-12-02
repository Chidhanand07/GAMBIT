import type { MetadataRoute } from 'next';
import { BRAND_COLORS } from '@/lib/design/brandColors';
import { LANDING_DESCRIPTION, SITE_NAME } from '@/features/landing/siteCopy';

/** /manifest.webmanifest: installable app with the brand icon (ADR 0011). */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: SITE_NAME,
        short_name: SITE_NAME,
        description: LANDING_DESCRIPTION,
        start_url: '/',
        display: 'standalone',
        background_color: BRAND_COLORS['splash-center'],
        theme_color: BRAND_COLORS['bg-base'],
        icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
    };
}
