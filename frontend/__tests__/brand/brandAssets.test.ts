/** @jest-environment node */
/**
 * Brand icons (ADR 0020): every icon is generated from the flat assets/brand/gambit-mark.svg by
 * scripts/build-brand-icons.js and wired through Next's file conventions and the manifest. Fails
 * when an output is missing, the wrong size or stale, when the mark stops being flat, or when the
 * old 3D app icon comes back anywhere in the frontend.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { SHARE_IMAGE_ALT } from '@/features/landing/siteCopy'
import manifest from '@/app/manifest'
import { BRAND_COLORS } from '@/lib/design/brandColors'

const brand = require('../../../scripts/build-brand-icons.js')
const FRONTEND = path.join(__dirname, '..', '..')
const SOURCE = fs.readFileSync(path.join(FRONTEND, 'assets/brand/gambit-mark.svg'), 'utf8')

test('every generated file exists with its size, and the served SVG is the source', () => {
    expect(brand.check()).toEqual([])
})

test('the mark is flat: dark green rounded square (22% radius), gold knight, no gradients or effects', () => {
    expect(SOURCE).toContain('viewBox="0 0 100 100"')
    expect(SOURCE).toMatch(/<rect width="100" height="100" rx="22" ry="22" fill="#1B3A2B"\/>/)
    expect(SOURCE).toContain('fill="#EFBF5B"')
    // Elements and attributes only: comments may mention words like "gradients".
    const markup = SOURCE.replace(/<!--[\s\S]*?-->/g, '')
    expect(markup).not.toMatch(/<(linearGradient|radialGradient|filter|image|pattern|mask)\b/)
    expect(markup).not.toMatch(/\s(opacity|fill-opacity|filter|style)=/)
})

test('variants: square for iOS, and a maskable one with the knight inside the safe zone', () => {
    expect(brand.variantSvg(SOURCE, 'square')).toContain('rx="0" ry="0"')
    expect(brand.variantSvg(SOURCE, 'maskable')).toContain('scale(0.9)')
    expect(brand.variantSvg(SOURCE, 'rounded')).toBe(SOURCE)
})

test('the share card carries the mark and the wordmark', () => {
    const card = brand.shareCardSvg(SOURCE)
    expect(card).toContain('Gambit · Chess, perfected.')
    expect(card).toContain('#1B3A2B')
    expect(card).toContain('#0F1E18')
})

test('the share images carry the site copy as alt text', () => {
    for (const file of ['app/opengraph-image.alt.txt', 'app/twitter-image.alt.txt']) {
        expect(fs.readFileSync(path.join(FRONTEND, file), 'utf8').trim()).toBe(SHARE_IMAGE_ALT)
    }
})

test('the web manifest lists the icons, maskable ones included, and the brand colours', () => {
    const m = manifest()
    expect(m.icons).toEqual([
        expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-maskable-192.png', sizes: '192x192', purpose: 'maskable' }),
        expect.objectContaining({ src: '/icons/icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' }),
    ])
    expect(m.theme_color).toBe(BRAND_COLORS['bg-base'])
    expect(m.background_color).toBe(BRAND_COLORS['splash-center'])
    for (const icon of m.icons!) expect(fs.existsSync(path.join(FRONTEND, 'public', icon.src))).toBe(true)
})

test('the ICO encoder writes a directory the reader understands', () => {
    const png = fs.readFileSync(path.join(FRONTEND, 'public/icons/icon-192.png'))
    expect(brand.icoSizes(brand.encodeIco([{ size: 16, data: png }, { size: 256, data: png }]))).toEqual([16, 256])
})

/** Every file git tracks under frontend/: untracked local files can never affect the result. */
function trackedFiles(): string[] {
    const out = execFileSync('git', ['ls-files', '-z', '--', '.'], { cwd: FRONTEND, encoding: 'utf8' })
    return out.split('\0').filter(Boolean).map((f) => path.join(FRONTEND, f))
}

test('the 3D app icon is gone: no tracked file and no reference anywhere in the frontend', () => {
    const files = trackedFiles()
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => /gambit-app-icon|gambit-mark-128|avatar-default\.png/.test(f))).toEqual([])
    const self = path.join(FRONTEND, '__tests__/brand/brandAssets.test.ts')
    const referencing = files
        .filter((f) => f !== self && /\.(tsx?|jsx?|css|json|md|html)$/.test(f))
        .filter((f) => /gambit-app-icon|gambit-mark-128|avatar-default\.png/.test(fs.readFileSync(f, 'utf8')))
    expect(referencing).toEqual([])
})
