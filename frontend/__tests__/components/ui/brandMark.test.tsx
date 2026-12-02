/** The one flat logo (ADR 0020): every badge renders the same SVG mark. */
import { render } from '@testing-library/react'
import { BRAND_MARK_SRC, BrandMark } from '@/components/ui/BrandMark'

const srcOf = (img: Element) => decodeURIComponent(img.getAttribute('src') ?? '')

test.each([
    ['sm', 32],
    ['md', 40],
    ['lg', 56],
    ['splash', 160],
] as const)('size %s is %ipx of the SVG mark', (size, px) => {
    const { container } = render(<BrandMark size={size} />)
    const img = container.querySelector('img[data-brand-mark]')!
    expect(srcOf(img)).toContain(BRAND_MARK_SRC)
    expect(BRAND_MARK_SRC).toBe('/brand/gambit-mark.svg')
    expect(img).toHaveAttribute('width', String(px))
    expect(img).toHaveAttribute('aria-hidden', 'true')
})

test('an exact pixel size (avatars)', () => {
    const { container } = render(<BrandMark px={44} />)
    expect(container.querySelector('img')).toHaveAttribute('width', '44')
})
