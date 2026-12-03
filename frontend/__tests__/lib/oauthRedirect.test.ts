/** @jest-environment node */
/** The OAuth round trip's URLs (ADR 0023): the callback on the current origin, and the stray-code net. */
import { oauthRedirectTo, strayCodeForward } from '@/lib/auth/oauthRedirect'

describe('redirectTo is built from the current origin', () => {
    test.each([
        'https://gambit-jet.vercel.app',
        'https://gambit-git-main-chidhanand07d-9376s-projects.vercel.app',
        'https://gambit-abc123-chidhanand07d-9376s-projects.vercel.app',
        'http://localhost:3000',
    ])('%s', (origin) => {
        expect(oauthRedirectTo(origin)).toBe(`${origin}/auth/callback`)
    })

    test('a real destination is carried as `next`; the default /lobby is implied', () => {
        expect(oauthRedirectTo('https://gambit-jet.vercel.app', '/game/g1')).toBe(
            'https://gambit-jet.vercel.app/auth/callback?next=%2Fgame%2Fg1',
        )
        expect(oauthRedirectTo('https://gambit-jet.vercel.app', '/lobby')).toBe('https://gambit-jet.vercel.app/auth/callback')
    })

    test('unsafe or auth-page destinations are dropped', () => {
        for (const next of ['//evil.example', 'https://evil.example', '/login', '/auth/callback', '/\\evil']) {
            expect(oauthRedirectTo('https://gambit-jet.vercel.app', next)).toBe('https://gambit-jet.vercel.app/auth/callback')
        }
    })
})

describe('a stray ?code= is forwarded to the callback', () => {
    const forward = (url: string) => strayCodeForward(new URL(url))?.toString() ?? null

    test('the landing page with a code', () => {
        expect(forward('https://gambit-jet.vercel.app/?code=abc')).toBe('https://gambit-jet.vercel.app/auth/callback?code=abc')
    })

    test('a preview origin keeps its origin', () => {
        expect(forward('https://gambit-x-chidhanand07d-9376s-projects.vercel.app/?code=z')).toBe(
            'https://gambit-x-chidhanand07d-9376s-projects.vercel.app/auth/callback?code=z',
        )
    })

    test('no code, or already the callback: nothing to do', () => {
        expect(forward('https://gambit-jet.vercel.app/')).toBeNull()
        expect(forward('https://gambit-jet.vercel.app/auth/callback?code=abc')).toBeNull()
    })

    test('other query parameters are not carried, except a validated next', () => {
        expect(forward('https://gambit-jet.vercel.app/?code=abc&state=s&next=/settings')).toBe(
            'https://gambit-jet.vercel.app/auth/callback?code=abc&next=%2Fsettings',
        )
    })
})
