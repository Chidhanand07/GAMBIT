/**
 * Characterization tests for the auth pages (fe-misc, PR 16 track):
 * app/auth/exchange/page.tsx, app/login/page.tsx, app/signup/page.tsx.
 * Black-box: render the default export, mock only next/* and the Supabase client.
 */
import { AXE_TIMEOUT_MS, expectAccessible } from '../helpers/axe'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const replace = jest.fn()
const push = jest.fn()
const refresh = jest.fn()
let searchParams = new URLSearchParams()
// Next's router object is stable across renders; the mock must be too.
const router = { replace, push, refresh, back: jest.fn(), prefetch: jest.fn() }
jest.mock('next/navigation', () => ({
    useRouter: () => router,
    useSearchParams: () => searchParams,
}))
jest.mock('next/link', () => ({ __esModule: true, default: ({ children, href }: any) => <a href={href}>{children}</a> }))

const auth = {
    exchangeCodeForSession: jest.fn(),
    setSession: jest.fn(),
    signInWithOAuth: jest.fn(),
    signInWithPassword: jest.fn(),
}
jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth }) }))
// After a sign-in the pages do a full page load (ADR 0005), not router.push/replace.
const fullPageLoad = jest.fn()
jest.mock('@/features/auth/signup', () => ({
    ...jest.requireActual('@/features/auth/signup'),
    fullPageLoad: (url: string) => fullPageLoad(url),
}))
/** The same-origin paths fully loaded so far (origin stripped; anything off-site would fail). */
const loads = () =>
    fullPageLoad.mock.calls.map(([url]: [string]) => {
        const u = new URL(url)
        expect(u.origin).toBe(window.location.origin)
        return u.pathname + u.search + u.hash
    })

import ExchangePage from '@/app/auth/exchange/page'
import LoginPage from '@/app/login/page'
import SignupPage from '@/app/signup/page'

const flush = async () => {
    for (let i = 0; i < 5; i++) await act(async () => {})
}

let fetchMock: jest.Mock
beforeEach(() => {
    jest.clearAllMocks()
    searchParams = new URLSearchParams()
    window.location.hash = ''
    fetchMock = jest.fn()
    ;(global as any).fetch = fetchMock
    jest.spyOn(console, 'log').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
})

describe('auth/exchange', () => {
    test('PKCE code: exchanges it and fully loads `next` (ADR 0005)', async () => {
        searchParams = new URLSearchParams('code=c_FAKE&next=/profile/x')
        auth.exchangeCodeForSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('c_FAKE')
        expect(loads()).toEqual(['/profile/x'])
    })

    test('PKCE code: next=/login is not followed after sign-in, so the flow cannot loop (ADR 0005)', async () => {
        searchParams = new URLSearchParams('code=c_FAKE&next=%2Flogin%3Fredirect%3D%252Flobby')
        auth.exchangeCodeForSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(loads()).toEqual(['/lobby'])
    })

    test.each([
        ['https://evil.example'],
        ['//evil.example'],
        ['/\\evil.example'],
        ['/\t/evil.example'],
        ['javascript:alert(1)'],
    ])('PKCE code: next=%j is not followed, the user lands on /lobby [S6]', async (next) => {
        searchParams = new URLSearchParams({ code: 'c_FAKE', next })
        auth.exchangeCodeForSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(loads()).toEqual(['/lobby'])
    })

    test('implicit hash tokens: an off-site `next` is not followed either [S6]', async () => {
        searchParams = new URLSearchParams({ next: 'https://evil.example' })
        window.location.hash = '#access_token=at_FAKE&refresh_token=rt_FAKE'
        auth.setSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(loads()).toEqual(['/lobby'])
    })

    test('implicit hash tokens: a same-origin `next` is followed', async () => {
        searchParams = new URLSearchParams({ next: '/join/tok' })
        window.location.hash = '#access_token=at_FAKE&refresh_token=rt_FAKE'
        auth.setSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(loads()).toEqual(['/join/tok'])
    })

    test('PKCE failure: shows the error, then replaces to /login?error=oauth_failed after 2 s', async () => {
        jest.useFakeTimers()
        searchParams = new URLSearchParams('code=c_FAKE')
        auth.exchangeCodeForSession.mockResolvedValue({ error: { message: 'bad code' } })
        render(<ExchangePage />)
        await flush()
        expect(screen.getByText('Sign-in error: bad code')).toBeInTheDocument()
        expect(console.error).not.toHaveBeenCalled() // S14
        expect(replace).not.toHaveBeenCalled()
        act(() => { jest.advanceTimersByTime(2000) })
        expect(replace.mock.calls).toEqual([['/login?error=oauth_failed']])
    })

    test('F17: leaving the page cancels the pending error redirect', async () => {
        jest.useFakeTimers()
        searchParams = new URLSearchParams('code=c_FAKE')
        auth.exchangeCodeForSession.mockResolvedValue({ error: { message: 'bad code' } })
        const { unmount } = render(<ExchangePage />)
        await flush()
        unmount()
        act(() => { jest.advanceTimersByTime(2000) })
        expect(replace).not.toHaveBeenCalled()
        expect(jest.getTimerCount()).toBe(0)
    })

    test('F17: an exchange that settles after the page is gone navigates nowhere', async () => {
        searchParams = new URLSearchParams('code=c_FAKE')
        let settle!: (v: unknown) => void
        auth.exchangeCodeForSession.mockReturnValue(new Promise(r => { settle = r }))
        const { unmount } = render(<ExchangePage />)
        unmount()
        await act(async () => { settle({ error: null }) })
        expect(replace).not.toHaveBeenCalled()
    })

    test('implicit hash tokens: sets the session and replaces to /lobby by default', async () => {
        window.location.hash = '#access_token=at_FAKE&refresh_token=rt_FAKE'
        auth.setSession.mockResolvedValue({ error: null })
        render(<ExchangePage />)
        await flush()
        expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'at_FAKE', refresh_token: 'rt_FAKE' })
        expect(loads()).toEqual(['/lobby'])
    })

    test('implicit hash failure shows the error', async () => {
        window.location.hash = '#access_token=at_FAKE&refresh_token=rt_FAKE'
        auth.setSession.mockResolvedValue({ error: { message: 'expired' } })
        render(<ExchangePage />)
        await flush()
        expect(screen.getByText('Sign-in error: expired')).toBeInTheDocument()
    })

    test('nothing to exchange: replaces straight to the login error', async () => {
        window.location.hash = '#foo=bar'
        render(<ExchangePage />)
        await flush()
        expect(replace.mock.calls).toEqual([['/login?error=oauth_failed']])
        expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
        expect(auth.setSession).not.toHaveBeenCalled()
    })
})

describe('login', () => {
    // [F-101] was: the form called the browser Supabase client with { email, password }; it now
    // posts { identifier, password } to /api/auth/login, which also accepts a username.
    const fill = (identifier: string, password: string) => {
        fireEvent.change(screen.getByLabelText('Email or username'), { target: { value: identifier } })
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
    }
    const answer = (status: number, body: unknown = {}) =>
        fetchMock.mockResolvedValue({ ok: status === 200, status, json: async () => body })
    const loginCall = (identifier: string, password: string) => ['/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
    }]

    test('[F-101] the field is "Email or username": a text input with username autocomplete', () => {
        render(<LoginPage />)
        const field = screen.getByLabelText('Email or username')
        expect(field).toHaveAttribute('type', 'text')
        expect(field).toHaveAttribute('autocomplete', 'username')
        expect(field).toHaveAttribute('placeholder', 'you@example.com')
        expect(field).toBeRequired()
    })

    test('[F-101] a username is sent to the server as typed (trimmed); the browser client is not used', async () => {
        answer(200, { ok: true })
        render(<LoginPage />)
        fill('  Magnus_C ', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(fetchMock.mock.calls).toEqual([loginCall('Magnus_C', 'pw')])
        expect(auth.signInWithPassword).not.toHaveBeenCalled()
        expect(loads()).toEqual(['/lobby'])
    })

    test('bad credentials show the server\'s message, which clears when the user types again', async () => {
        // was: 'Invalid email or password' from the browser client
        answer(401, { error: 'Invalid email, username or password' })
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(fetchMock.mock.calls).toEqual([loginCall('a@b.c', 'pw')])
        expect(screen.getByText('Invalid email, username or password')).toBeInTheDocument()
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw2' } })
        expect(screen.queryByText('Invalid email, username or password')).not.toBeInTheDocument()
        expect(loads()).toEqual([])
    })

    test('[F-101] 429 says to wait; any other failure is the generic sign-in message', async () => {
        answer(429, { error: 'rate_limited' })
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(screen.getByText('Too many sign-in attempts. Please wait a few minutes and try again.')).toBeInTheDocument()
        answer(400, { error: 'Email and password are required' })
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(screen.getByText('Invalid email, username or password')).toBeInTheDocument()
    })

    test('a thrown sign-in shows the generic error', async () => {
        fetchMock.mockRejectedValue(new Error('net'))
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(screen.getByText('Something went wrong. Please try again.')).toBeInTheDocument()
    })

    test.each([['/login?redirect=%2Flobby'], ['/login'], ['/signup'], ['/auth/exchange?next=/login'], ['/reset-password']])(
        'success with redirect=%s never lands back on an auth page: no loop (ADR 0005)',
        async (redirect) => {
            searchParams = new URLSearchParams({ redirect })
            answer(200, { ok: true })
            render(<LoginPage />)
            fill('a@b.c', 'pw')
            fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
            await flush()
            expect(loads()).toEqual(['/lobby'])
        },
    )

    test('success fully loads ?redirect (or /lobby) so the proxy sees the new cookies (ADR 0005)', async () => {
        searchParams = new URLSearchParams('redirect=/join/tok')
        answer(200, { ok: true })
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(loads()).toEqual(['/join/tok'])
        expect(push).not.toHaveBeenCalled() // a client navigation could replay the cached redirect to /login
    })

    test.each([
        ['https://evil.example'],
        ['//evil.example'],
        ['/\\evil.example'],
        ['/\t/evil.example'],
        ['javascript:alert(1)'],
    ])('success with redirect=%j goes to /lobby, never off-site [S6]', async (redirect) => {
        searchParams = new URLSearchParams({ redirect })
        answer(200, { ok: true })
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(loads()).toEqual(['/lobby'])
    })

    test('success without redirect goes to /lobby', async () => {
        answer(200, { ok: true })
        render(<LoginPage />)
        fill('a@b.c', 'pw')
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await flush()
        expect(loads()).toEqual(['/lobby'])
    })

    test('Google sign-in uses the /auth/callback redirect, always asks Google for the account chooser, and reports failure', async () => {
        auth.signInWithOAuth.mockResolvedValue({ error: { message: 'no' } })
        render(<LoginPage />)
        fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }))
        await flush()
        expect(auth.signInWithOAuth).toHaveBeenCalledWith({
            provider: 'google',
            options: {
                redirectTo: `${window.location.origin}/auth/callback`,
                // F-174: Google shows the account chooser every time.
                queryParams: { prompt: 'select_account' },
            },
        })
        expect(screen.getByText('Google sign-in failed. Please try again.')).toBeInTheDocument()
    })

    test.each([
        ['oauth_failed', 'Google sign-in failed. Please try again.'],
        ['no_code', 'Google sign-in failed. Please try again.'],
        ['Some <b>raw</b> provider text', 'Sign-in failed. Please try again.'],
    ])('F17: ?error=%j from the OAuth callback is shown, not dropped', (code, message) => {
        searchParams = new URLSearchParams({ error: code, redirect: '/game/1' })
        window.history.replaceState(null, '', `/login?${searchParams}`)
        render(<LoginPage />)
        expect(screen.getByText(message)).toBeInTheDocument()
        expect(window.location.search).toBe('?redirect=%2Fgame%2F1')
        fireEvent.change(screen.getByLabelText('Email or username'), { target: { value: 'a' } })
        expect(screen.queryByText(message)).not.toBeInTheDocument()
        window.history.replaceState(null, '', '/')
    })

    test('static content and links', () => {
        render(<LoginPage />)
        // Redesign (Signin.dc.html): "Welcome Back" → "Welcome back", "Sign up" link → "Create an account".
        expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
        expect(screen.getByText('Forgot password?').closest('a')).toHaveAttribute('href', '/reset-password')
        expect(screen.getByText('Create an account').closest('a')).toHaveAttribute('href', '/signup')
    })

    test('Show toggles the password between hidden and visible (aria-pressed)', () => {
        const { container } = render(<LoginPage />)
        const show = screen.getByRole('button', { name: 'Show' })
        expect(show).toHaveAttribute('aria-pressed', 'false')
        fireEvent.click(show)
        expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
        expect(screen.getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
        expect(container.querySelector('input[type="password"]')).toBe(screen.getByLabelText('Password'))
    })
})

describe('signup', () => {
    const type = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } })
    const submit = () => fireEvent.submit(document.querySelector('form')!)

    async function renderSignup() {
        const utils = render(<SignupPage />)
        await flush()
        return utils
    }

    test.each([
        [{ password: 'short', confirm: 'short', username: 'abc' }, 'Password must be at least 8 characters'],
        [{ password: 'longenough', confirm: 'different', username: 'abc' }, 'Passwords do not match'],
        [{ password: 'longenough', confirm: 'longenough', username: 'ab' }, 'Username must be at least 3 characters'],
        [{ password: 'longenough', confirm: 'longenough', username: 'a-b-c' }, 'Username may only contain letters, numbers, and underscores'],
    ])('client validation %#', async (input, message) => {
        fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) })
        await renderSignup()
        type('email', 'a@b.c')
        type('password', input.password)
        type('confirm', input.confirm)
        type('username', input.username)
        submit()
        expect(screen.getByText(message)).toBeInTheDocument()
        expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/signup', expect.anything())
    })

    test('mismatched passwords mark the confirm field red; typing clears the error', async () => {
        await renderSignup()
        type('password', 'longenough')
        type('confirm', 'different')
        submit()
        // Redesign: the red border is the `border-danger` token, flagged with aria-invalid.
        expect(document.getElementById('confirm')).toHaveAttribute('aria-invalid', 'true')
        expect(document.getElementById('confirm')!.className).toContain('border-danger')
        type('confirm', 'longenough')
        expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
        expect(document.getElementById('confirm')).not.toHaveAttribute('aria-invalid')
        expect(document.getElementById('confirm')!.className).not.toContain('border-danger')
    })

    test('debounced username check: 500 ms, then taken disables submit', async () => {
        jest.useFakeTimers()
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ available: false }) })
        await renderSignup()
        type('username', 'taken_name')
        expect(fetchMock).not.toHaveBeenCalled()
        await act(async () => { jest.advanceTimersByTime(500) })
        await flush()
        expect(fetchMock.mock.calls).toEqual([['http://127.0.0.1:3001/api/users/check-username?u=taken_name']])
        expect(screen.getByRole('button', { name: 'Sign up' })).toBeDisabled()
        expect(screen.getByRole('status', { name: 'Username taken' })).toHaveAttribute('data-username-status', 'taken')
        expect(document.querySelector('[data-username-status="taken"] svg.text-danger')).not.toBeNull()
    })

    test('available username shows the green check; short usernames do not hit the API', async () => {
        jest.useFakeTimers()
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ available: true }) })
        await renderSignup()
        type('username', 'ab')
        await act(async () => { jest.advanceTimersByTime(600) })
        expect(fetchMock).not.toHaveBeenCalled()
        type('username', 'free_name')
        await act(async () => { jest.advanceTimersByTime(500) })
        await flush()
        expect(screen.getByRole('status', { name: 'Username available' })).toBeInTheDocument()
        expect(document.querySelector('[data-username-status="available"] svg.text-success')).not.toBeNull()
        expect(screen.getByRole('button', { name: 'Sign up' })).not.toBeDisabled()
    })

    async function fillValid() {
        type('email', 'a@b.c')
        type('password', 'longenough')
        type('confirm', 'longenough')
        type('username', 'new_user')
    }

    test('API error is shown from data.error', async () => {
        fetchMock.mockImplementation(async (url: string) =>
            url === '/api/auth/signup'
                ? { ok: false, status: 400, json: async () => ({ error: 'Email taken' }) }
                : { ok: false, json: async () => ({}) },
        )
        await renderSignup()
        await fillValid()
        submit()
        await flush()
        expect(fetchMock).toHaveBeenCalledWith('/api/auth/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'a@b.c', password: 'longenough', username: 'new_user' }),
        })
        expect(screen.getByText('Email taken')).toBeInTheDocument()
    })

    test.each([
        [{ data: { session: null, user: null }, error: { message: 'nope' } }, 'Account created! Please sign in.'],
        [{ data: { session: null, user: null }, error: null }, 'Account created! Please confirm your email then sign in.'],
    ])('post-signup sign-in outcome %#', async (signIn, message) => {
        fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({}) }))
        auth.signInWithPassword.mockResolvedValue(signIn)
        await renderSignup()
        await fillValid()
        submit()
        await flush()
        expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.c', password: 'longenough' })
        expect(screen.getByText(message)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Sign up' })).not.toBeDisabled()
    })

    test('network failure shows the connection error', async () => {
        fetchMock.mockImplementation(async (url: string) => {
            if (url === '/api/auth/signup') throw new Error('offline')
            return { ok: false, json: async () => ({}) }
        })
        await renderSignup()
        await fillValid()
        submit()
        await flush()
        expect(screen.getByText('Connection failed. Please check your internet connection.')).toBeInTheDocument()
        // S14: the failure is shown to the user, not written to the browser console.
        expect(console.error).not.toHaveBeenCalled()
        expect(console.log).not.toHaveBeenCalled()
        expect(console.warn).not.toHaveBeenCalled()
    })

    test('Google button calls OAuth with the callback redirect and the account chooser', async () => {
        auth.signInWithOAuth.mockResolvedValue({ error: null })
        await renderSignup()
        fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }))
        await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith({
            provider: 'google',
            options: {
                redirectTo: `${window.location.origin}/auth/callback`,
                // F-174: Google shows the account chooser every time.
                queryParams: { prompt: 'select_account' },
            },
        }))
        expect(screen.getByText('Sign in').closest('a')).toHaveAttribute('href', '/login')
    })
})

describe('accessibility [A4]', () => {
    test('sign-in and sign-up have no axe violations', async () => {
        const login = render(<LoginPage />)
        await expectAccessible(login.container)
        login.unmount()
        const signup = render(<SignupPage />)
        await flush()
        await expectAccessible(signup.container)
    }, AXE_TIMEOUT_MS)
})
