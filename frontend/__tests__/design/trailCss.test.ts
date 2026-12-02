/** @jest-environment node */
/**
 * The hover trail's CSS must survive Tailwind's purge (ADR 0007). Compiles app/globals.css with
 * the app's own tailwind.config.ts, as `next build` does, and checks the trail rules are in the
 * output. Before the fix the `.gtrace` rule (the fading trace) was purged from production CSS:
 * the class is only ever created in lib/design/hoverTrail.ts, outside Tailwind's `content`.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

const ROOT = path.join(__dirname, '..', '..')
let css = ''

beforeAll(async () => {
    const input = fs.readFileSync(path.join(ROOT, 'app', 'globals.css'), 'utf8')
    const result = await postcss([tailwindcss(path.join(ROOT, 'tailwind.config.ts'))]).process(input, {
        from: path.join(ROOT, 'app', 'globals.css'),
    })
    css = result.css
}, 60_000)

/** The declarations of the first rule whose selector is exactly `selector`, or null. */
function rule(selector: string): string | null {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)
    return match ? match[1] : null
}

test.each([['.g-trail'], ['.tc'], ['.ghl'], ['.ghl.on'], ['.gtrace']])('the compiled CSS has the %s rule', (selector) => {
    expect(rule(selector)).not.toBeNull()
})

test('the trace fades with the 2.4 s keyframe (HANDOFF §4.1)', () => {
    expect(rule('.gtrace')).toMatch(/animation:\s*gtrace var\(--duration-2400\) ease forwards/)
    expect(css).toMatch(/@keyframes gtrace\s*\{/)
})

test('cells reveal their gold glyphs (7n+4 ♞ … 41n+25 ♚)', () => {
    expect(rule('.tc:nth-child(7n+4)::after')).toMatch(/content:/)
    expect(rule('.tc:nth-child(41n+25)::after')).toMatch(/content:/)
    expect(rule('.tc.hot')).toMatch(/box-shadow: var\(--shadow-trail-hot\)/)
})

test('the active cell has the gold glow', () => {
    expect(rule('.ghl')).toMatch(/box-shadow: var\(--shadow-trail-active\)/)
    expect(css).toMatch(/--shadow-trail-active:\s*0 0 32px rgba\(239,191,91,0\.3\)/)
})
