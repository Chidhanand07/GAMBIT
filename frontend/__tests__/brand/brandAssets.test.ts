/** @jest-environment node */
/**
 * Brand assets (ADR 0011): generated from frontend/assets/brand by scripts/generate-brand-assets.js
 * and wired through Next's file conventions. Fails when an output is missing or the wrong size,
 * when the share-image alt text drifts from the site copy, or when an old next/og generator is back.
 */
import fs from 'node:fs'
import path from 'node:path'
import { SHARE_IMAGE_ALT } from '@/features/landing/siteCopy'
import manifest from '@/app/manifest'
import { BRAND_COLORS } from '@/lib/design/brandColors'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const brand = require('../../../scripts/generate-brand-assets.js')
const FRONTEND = path.join(__dirname, '..', '..')

test('every generated file exists with its size (favicon 16/32/48, apple 180, PWA 192/512, OG 1200x630)', () => {
    expect(brand.check()).toEqual([])
})

test('the sources are committed: the rounded and the square app icon, 1024px', () => {
    for (const file of ['gambit-app-icon-1024-rounded.png', 'gambit-app-icon-1024.png']) {
        const data = fs.readFileSync(path.join(FRONTEND, 'assets/brand', file))
        expect(brand.pngSize(data)).toEqual({ width: 1024, height: 1024 })
    }
})

test('the share images carry the site copy as alt text', () => {
    for (const file of ['app/opengraph-image.alt.txt', 'app/twitter-image.alt.txt']) {
        expect(fs.readFileSync(path.join(FRONTEND, file), 'utf8').trim()).toBe(SHARE_IMAGE_ALT)
    }
})

test('no code-drawn icon or share image competes with the files', () => {
    for (const file of ['app/icon.tsx', 'app/apple-icon.tsx', 'app/opengraph-image.tsx', 'app/twitter-image.tsx']) {
        expect(fs.existsSync(path.join(FRONTEND, file))).toBe(false)
    }
})

test('the web manifest lists the PWA icons and the brand colours', () => {
    const m = manifest()
    expect(m.icons).toEqual([
        expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192' }),
        expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512' }),
    ])
    expect(m.theme_color).toBe(BRAND_COLORS['bg-base'])
    expect(m.background_color).toBe(BRAND_COLORS['splash-center'])
    for (const icon of m.icons!) expect(fs.existsSync(path.join(FRONTEND, 'public', icon.src))).toBe(true)
})

test('the ICO encoder writes a directory the reader understands', () => {
    const png = fs.readFileSync(path.join(FRONTEND, 'public/brand/gambit-mark-128.png'))
    const ico = brand.encodeIco([
        { size: 16, data: png },
        { size: 256, data: png },
    ])
    expect(brand.icoSizes(ico)).toEqual([16, 256])
})
