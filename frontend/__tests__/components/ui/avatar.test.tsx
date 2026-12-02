/**
 * The one avatar (ADR 0021): the photo when set; else the user's initial on a colour that is stable
 * for that user; MAVERICK gets the flat brand badge.
 */
import { render } from '@testing-library/react'
import { Avatar } from '@/components/ui/Avatar'
import { AVATAR_PALETTE, avatarColors, avatarInitial } from '@/components/ui/avatarIdentity'
import { BRAND_MARK_SRC } from '@/components/ui/BrandMark'

const srcOf = (img: Element) => decodeURIComponent(img.getAttribute('src') ?? '')

describe('the photo', () => {
    test('shown when avatar_url is set, with no initial', () => {
        const { container } = render(<Avatar name="Mia" src="https://img.test/a.png" />)
        expect(container.querySelector('img[src="https://img.test/a.png"]')).not.toBeNull()
        expect(container.querySelector('[data-avatar-initial]')).toBeNull()
        expect(container.textContent).toBe('')
    })
})

describe('the initial fallback', () => {
    test('first letter of the display name, upper-cased', () => {
        const { container } = render(<Avatar name="mia" username="m_wood" />)
        expect(container.querySelector('[data-avatar-initial]')).toHaveTextContent('M')
    })

    test.each([
        ['', 'zed', 'Z'],
        ['   ', 'zed', 'Z'],
        [null, 'zed', 'Z'],
        [undefined, '', '?'],
        ['', null, '?'],
    ])('display name %j, username %j: %s', (name, username, initial) => {
        expect(avatarInitial(name, username)).toBe(initial)
    })

    test('emoji and accented names keep their whole first character', () => {
        expect(avatarInitial('🦊 Fox')).toBe('🦊')
        expect(avatarInitial('👩‍💻 Dev')).toBe('👩‍💻')
        expect(avatarInitial('élodie')).toBe('É')
    })

    test('the colour is stable for a user id and comes from the brand palette', () => {
        const a = avatarColors('2b1f6c0e-user')
        expect(avatarColors('2b1f6c0e-user')).toBe(a)
        expect(AVATAR_PALETTE).toContain(a)
        const seen = new Set(['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10'].map((id) => avatarColors(id).bg))
        expect(seen.size).toBeGreaterThan(1)
    })

    test('the same user gets the same colour on every avatar, whatever its size', () => {
        const bg = (el: Element | null) => (el as HTMLElement).style.backgroundColor
        const { container } = render(
            <>
                <Avatar name="Mia" userId="user-42" size="sm" />
                <Avatar name="Mia" userId="user-42" px={72} />
            </>,
        )
        const [small, large] = Array.from(container.querySelectorAll('[data-avatar-initial]'))
        expect(bg(small)).toBe(bg(large))
        expect(bg(small)).not.toBe('')
    })
})

describe('MAVERICK', () => {
    test('the bot shows the flat brand badge, never an initial or a photo', () => {
        const { container } = render(<Avatar name="MAVERICK" bot src="https://img.test/x.png" />)
        expect(srcOf(container.querySelector('img[data-brand-mark]')!)).toContain(BRAND_MARK_SRC)
        expect(container.querySelector('[data-avatar-initial]')).toBeNull()
        expect(container.querySelector('img[src="https://img.test/x.png"]')).toBeNull()
    })
})

test('sizes: presets and exact pixels', () => {
    const { container } = render(
        <>
            <Avatar name="A" size="xl" />
            <Avatar name="B" px={44} />
        </>,
    )
    const boxes = Array.from(container.querySelectorAll<HTMLElement>('[data-avatar]'))
    expect(boxes.map((b) => b.style.width)).toEqual(['96px', '44px'])
})
