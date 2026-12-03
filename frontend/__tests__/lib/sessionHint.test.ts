/** The session-cookie hint behind the logo link (ADR 0026): never a security decision. */
import { hasSessionCookie } from '@/lib/auth/sessionHint'

test.each([
    ['sb-abcd-auth-token=base64-eyJ', true],
    ['theme=dark; sb-abcd-auth-token.0=base64-eyJ; sb-abcd-auth-token.1=xyz', true],
    ['sb-abcd-auth-token-code-verifier=abc', false],
    ['sb-abcd-auth-token=', false],
    ['theme=dark', false],
    ['', false],
])('%j → %s', (cookie, expected) => {
    expect(hasSessionCookie(cookie)).toBe(expected)
})
