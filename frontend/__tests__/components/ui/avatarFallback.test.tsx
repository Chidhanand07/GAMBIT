/**
 * One default avatar everywhere (ADR 0012): every avatar without a photo renders the shared
 * brand fallback; with a photo, the photo. The logo badge is the app icon (ADR 0011).
 */
import { render } from '@testing-library/react'
import { Avatar } from '@/components/ui/Avatar'
import { DEFAULT_AVATAR_SRC } from '@/components/ui/AvatarFallback'
import { BRAND_MARK_SRC, LogoTile } from '@/components/ui/KnightMark'
import { RankAvatar } from '@/features/leaderboard/components/RankAvatar'
import { ProfileAvatar } from '@/features/settings/components/ProfileAvatar'

const fallbacks = (c: HTMLElement) => c.querySelectorAll('img[data-avatar-fallback]')
const srcOf = (img: Element) => decodeURIComponent(img.getAttribute('src') ?? '')

test.each([
    ['Avatar', <Avatar key="a" name="Mia" />],
    ['RankAvatar', <RankAvatar key="r" initial="M" src={null} size="row" />],
    ['ProfileAvatar', <ProfileAvatar key="p" name="Mia" src={null} size={44} />],
])('%s without a photo shows the brand avatar, not an initial', (_name, element) => {
    const { container } = render(element)
    const [img] = fallbacks(container)
    expect(srcOf(img)).toContain(DEFAULT_AVATAR_SRC)
    expect(container.textContent).toBe('')
})

test('with a photo, the photo and no fallback', () => {
    const { container } = render(<Avatar name="Mia" src="https://img.test/a.png" />)
    expect(fallbacks(container)).toHaveLength(0)
    expect(container.querySelector('img[src="https://img.test/a.png"]')).not.toBeNull()
})

test('the logo badge is the app icon', () => {
    const { container } = render(<LogoTile />)
    const img = container.querySelector('img')!
    expect(srcOf(img)).toContain(BRAND_MARK_SRC)
    expect(img).toHaveAttribute('width', '40')
})
