/** @jest-environment node */
/**
 * POST /api/auth/signout (ADR 0006): signs the session out on the server and expires every
 * Supabase cookie the request carries (chunks and the PKCE verifier included), other cookies kept.
 */
const signOut = jest.fn()
jest.mock('@/lib/server/supabase', () => ({ createResponseCookieClient: () => ({ auth: { signOut } }) }))

import { NextRequest } from 'next/server'
import { POST } from '@/app/api/auth/signout/route'

const COOKIES = 'sb-ref-auth-token.0=part0; sb-ref-auth-token.1=part1; sb-ref-auth-token-code-verifier=v; theme=dark'
const signout = (cookie = COOKIES) =>
    POST(new NextRequest('https://gambit.example/api/auth/signout', { method: 'POST', headers: { cookie } }))

/** name -> Set-Cookie line for every cookie the response sets. */
function setCookies(res: Response): Map<string, string> {
    const lines = res.headers.getSetCookie()
    return new Map(lines.map((line) => [line.split('=', 1)[0], line]))
}

beforeEach(() => {
    jest.clearAllMocks()
    signOut.mockResolvedValue({ error: null })
    jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

test('signs out locally on the server and expires every sb- cookie, and only those', async () => {
    const res = await signout()
    expect(res.status).toBe(204)
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
    const set = setCookies(res)
    expect([...set.keys()].sort()).toEqual(['sb-ref-auth-token-code-verifier', 'sb-ref-auth-token.0', 'sb-ref-auth-token.1'])
    for (const line of set.values()) {
        expect(line).toMatch(/Max-Age=0/i)
        expect(line).toMatch(/Path=\//i)
    }
    expect(res.headers.get('cache-control')).toBe('no-store')
})

test('a failing Supabase sign-out still clears the cookies and never leaks their values', async () => {
    signOut.mockRejectedValue(new Error('network down'))
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await signout()
    expect(res.status).toBe(204)
    expect(setCookies(res).size).toBe(3)
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/part0|part1/)
})

test('without a session it just answers 204', async () => {
    const res = await signout('theme=dark')
    expect(res.status).toBe(204)
    expect(setCookies(res).size).toBe(0)
})
