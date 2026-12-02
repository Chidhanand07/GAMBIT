/** The side panel is capped at the board column's height only while it sits beside the board. */
import { asideCap } from '@/features/game/hooks/useAsideHeightCap'

const box = (left: number, top: number, height: number) => ({ left, top, height })

test('beside the board (1440, 1280, 1024 px): capped at the board height', () => {
    expect(asideCap(box(32, 200, 812.4), box(700, 200, 1400))).toBe(812)
})

test('stacked under the board (768, 390 px): no cap, so nothing is cut off', () => {
    expect(asideCap(box(32, 200, 700), box(32, 930, 600))).toBeNull()
})

test('a board with no height yet: no cap', () => {
    expect(asideCap(box(32, 200, 0), box(700, 200, 300))).toBeNull()
})
