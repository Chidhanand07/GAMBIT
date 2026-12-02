/** Where the header logo goes (ADR 0022): the lobby when signed in, else the landing page. */
import { homeHref, logoHref } from '@/features/navigation/navLinks'

test('signed in: /lobby; signed out: /', () => {
    expect(homeHref(true)).toBe('/lobby')
    expect(homeHref(false)).toBe('/')
})

test('the server answer holds while the profile loads, then the browser decides', () => {
    expect(logoHref(true, true, false)).toBe('/lobby')
    expect(logoHref(false, true, false)).toBe('/')
    // The server check timed out (false) but the browser has a profile: the lobby.
    expect(logoHref(false, false, true)).toBe('/lobby')
    expect(logoHref(true, false, false)).toBe('/')
})
