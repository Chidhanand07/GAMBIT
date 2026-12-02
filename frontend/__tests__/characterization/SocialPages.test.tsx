/**
 * Characterization tests (fe-misc, PR 16 track) for
 * app/challenge/[username]/page.tsx, app/join/[token]/page.tsx and app/leaderboard/page.tsx.
 */
import { AXE_TIMEOUT_MS, expectAccessible } from '../helpers/axe'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createFakeSocket, jsonResponse } from './fakeSocket'

const push = jest.fn()
const back = jest.fn()
const router = { push, back, replace: jest.fn(), prefetch: jest.fn() }
jest.mock('next/navigation', () => ({ useRouter: () => router }))
jest.mock('next/link', () => ({
    __esModule: true,
    default: ({ children, href, className }: any) => <a href={href} className={className}>{children}</a>,
}))

const socket = createFakeSocket()
let profile: any = null
jest.mock('@/components/SocketProvider', () => ({ useSocket: () => socket }))
jest.mock('@/components/ProfileProvider', () => ({ useProfile: () => ({ profile }) }))
const toast = jest.fn()
jest.mock('@/components/Toast', () => ({ useToast: () => ({ toast }) }))

let session: any = { access_token: 'at_FAKE' }
jest.mock('@/lib/supabase/client', () => ({
    createClient: () => ({ auth: { getSession: async () => ({ data: { session } }) } }),
}))

import ChallengePage from '@/app/challenge/[username]/page'
import JoinPage from '@/app/join/[token]/page'
import LeaderboardPage from '@/app/leaderboard/page'
import { routeParams } from '../helpers/params'

const flush = async () => {
    for (let i = 0; i < 6; i++) await act(async () => {})
}

let fetchMock: jest.Mock
beforeEach(() => {
    socket.reset()
    toast.mockClear()
    push.mockClear()
    back.mockClear()
    profile = null
    session = { access_token: 'at_FAKE' }
    fetchMock = jest.fn(async () => jsonResponse(null, false))
    ;(global as any).fetch = fetchMock
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('challenge/[username]', () => {
    const BOB = { id: 'bob-id', username: 'bob', display_name: 'Bobby', avatar_url: null, rating_rapid: 1333.4 }

    async function renderChallenge(opponent: any = BOB) {
        fetchMock.mockImplementation(async () => (opponent ? jsonResponse(opponent) : jsonResponse(null, false)))
        const utils = render(<ChallengePage params={routeParams({ username: 'bob b' })} />)
        await flush()
        return utils
    }

    test('fetches the opponent by encoded username; spinner until it loads', async () => {
        await renderChallenge(null)
        expect(fetchMock.mock.calls).toEqual([['/api/profile/bob%20b']])
        // [A3] was: a `.animate-spin` div — now the design's Spinner, announced as a status
        expect(screen.getByRole('status', { name: 'Loading player' })).toBeInTheDocument()
        expect(screen.queryByText('Challenge a Player')).not.toBeInTheDocument()
    })

    test('renders opponent card and defaults (10 min, rated, random)', async () => {
        profile = { id: 'me', username: 'me1', display_name: null }
        await renderChallenge()
        expect(screen.getByText('Bobby')).toBeInTheDocument()
        expect(screen.getByText('@bob · 1333 Rapid')).toBeInTheDocument()
        expect(document.querySelector('img[data-avatar-fallback]')).not.toBeNull() // brand avatar (ADR 0012)
        expect(screen.getByText('Bobby').closest('a')).toHaveAttribute('href', '/profile/bob')
        // [A3] was: legacy `border-accent bg-accent/10` classes — now the design's segmented Tabs
        expect(screen.getByRole('button', { name: '10 min' })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: '⊕ Random' })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('switch', { name: 'Rated Game' })).toHaveAttribute('aria-checked', 'true')
        expect(socket.listenedEvents()).toEqual(['challenge_declined', 'challenge_ready'])
    })

    /** Answer the last challenge_request the page sent, as the server's ack would. */
    const ackChallenge = (ack: unknown) =>
        act(() => {
            const call = socket.emit.mock.calls.filter(([e]) => e === 'challenge_request').at(-1)!
            call[2](ack)
        })

    test('send emits the exact challenge_request payload, shows the spinner until the ack, then waits for bob [ACKS] [F17]', async () => {
        profile = { id: 'me', username: 'me1', display_name: null }
        await renderChallenge()
        fireEvent.click(screen.getByRole('button', { name: '5 min' }))
        fireEvent.click(screen.getByRole('switch', { name: 'Rated Game' }))
        fireEvent.click(screen.getByRole('button', { name: '♚ Black' }))
        fireEvent.click(screen.getByRole('button', { name: /Send Challenge/ }))
        expect(socket.emitted('challenge_request')).toEqual([
            // S2: no from_user_id — the server takes the sender from the socket handshake.
            { to_user_id: 'bob-id', from_username: 'me1', time_control: '5', is_rated: false, color: 'black' },
        ])
        // Was: "Challenge sent!" at once and the spinner never showed (sending was set and reset
        // in the same tick). Now the spinner shows while the server has not acknowledged.
        const sendButton = screen.getByRole('button', { name: /Send Challenge/ })
        expect(sendButton).toBeDisabled()
        expect(sendButton.querySelector('[class*="animate-spin"]')).not.toBeNull()
        expect(screen.queryByText('Challenge sent! Waiting for bob to accept…')).not.toBeInTheDocument()

        ackChallenge({ ok: true })
        expect(screen.getByText('Challenge sent! Waiting for bob to accept…')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Challenge Sent…/ })).toBeDisabled()
        expect(toast).not.toHaveBeenCalled()
    })

    test('a refused challenge_request is shown as an error toast and the button is enabled again [ACKS]', async () => {
        profile = { id: 'me', username: 'me1', display_name: null }
        await renderChallenge()
        fireEvent.click(screen.getByRole('button', { name: /Send Challenge/ }))
        ackChallenge({ ok: false, error: 'rate_limited' })
        expect(toast).toHaveBeenCalledWith('Too many requests. Please wait a moment and try again.', 'error')
        expect(screen.getByRole('button', { name: /Send Challenge/ })).not.toBeDisabled()
        expect(screen.queryByText(/Challenge sent!/)).not.toBeInTheDocument()
    })

    test('no ack within the timeout: an error toast, the request is NOT re-sent, the button is enabled again [ACKS]', async () => {
        profile = { id: 'me', username: 'me1', display_name: null }
        await renderChallenge()
        jest.useFakeTimers()
        try {
            fireEvent.click(screen.getByRole('button', { name: /Send Challenge/ }))
            act(() => {
                jest.advanceTimersByTime(8_000)
            })
            expect(toast).toHaveBeenCalledWith('The server did not answer. Check your connection and try again.', 'error')
            expect(socket.emitted('challenge_request')).toHaveLength(1)
            expect(screen.getByRole('button', { name: /Send Challenge/ })).not.toBeDisabled()
        } finally {
            jest.useRealTimers()
        }
    })

    test('declined re-enables sending; ready navigates to the game', async () => {
        profile = { id: 'me', username: 'me1', display_name: 'Me' }
        await renderChallenge()
        fireEvent.click(screen.getByRole('button', { name: /Send Challenge/ }))
        ackChallenge({ ok: true })
        socket.serverSends('challenge_declined', { by: 'bob-id' })
        expect(screen.getByText('bob declined the challenge.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Send Challenge/ })).not.toBeDisabled()
        socket.serverSends('challenge_ready', { game_id: 'g-42' })
        expect(push.mock.calls).toEqual([['/game/g-42']])
    })

    test('signed-out viewers get a disabled send button; back button calls router.back', async () => {
        await renderChallenge({ ...BOB, display_name: null, avatar_url: 'http://img/a.png', rating_rapid: undefined })
        expect(screen.getByText('@bob · 1200 Rapid')).toBeInTheDocument()
        expect(document.querySelector('img')).toHaveAttribute('src', 'http://img/a.png')
        expect(screen.getByRole('button', { name: /Send Challenge/ })).toBeDisabled()
        fireEvent.click(screen.getByRole('button', { name: 'Back' }))
        expect(back).toHaveBeenCalledTimes(1)
    })
})

describe('join/[token]', () => {
    const GAME = {
        id: 'g-1', white_id: 'creator', black_id: null, time_control: '5', is_rated: true,
        white: { username: 'alice' }, black: null,
    }
    const routes = (game: any, me: any, post?: () => any) =>
        fetchMock.mockImplementation(async (url: string, init?: any) => {
            if (url === 'http://127.0.0.1:3001/api/games/join/tok_FAKE_0001') {
                if (init?.method === 'POST') return post!()
                return game ? jsonResponse(game) : jsonResponse({ error: 'gone' }, false)
            }
            if (url === '/api/profile/me') return me ? jsonResponse(me) : jsonResponse(null, false)
            return jsonResponse(null, false)
        })

    async function renderJoin() {
        const utils = render(<JoinPage params={routeParams({ token: 'tok_FAKE_0001' })} />)
        await flush()
        return utils
    }

    test('missing game shows the expired screen', async () => {
        routes(null, null)
        await renderJoin()
        expect(fetchMock.mock.calls).toEqual([['http://127.0.0.1:3001/api/games/join/tok_FAKE_0001'], ['/api/profile/me']])
        expect(screen.getByText('Invite expired or not found')).toBeInTheDocument()
    })

    test('invitee sees details and joins with a bearer POST', async () => {
        routes(GAME, { id: 'guest' }, () => jsonResponse({ id: 'g-1' }))
        await renderJoin()
        expect(screen.getByText('alice')).toBeInTheDocument()
        expect(screen.getByText(/Blitz · 5 min/)).toBeInTheDocument()
        expect(screen.getByText('Yes')).toBeInTheDocument()
        expect(screen.getByText('♚ Black')).toBeInTheDocument()
        expect(socket.emit).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: /Accept & Play/ }))
        await flush()
        expect(fetchMock).toHaveBeenLastCalledWith('http://127.0.0.1:3001/api/games/join/tok_FAKE_0001', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer at_FAKE' },
            body: JSON.stringify({}),
        })
        expect(push.mock.calls).toEqual([['/game/g-1']])
    })

    test('join failure shows the server error and re-enables the button', async () => {
        routes({ ...GAME, is_rated: false, time_control: '30' }, { id: 'guest' }, () => jsonResponse({ error: 'Game full' }, false))
        await renderJoin()
        expect(screen.getByText('Casual')).toBeInTheDocument()
        expect(screen.getByText(/Classical · 30 min/)).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: /Accept & Play/ }))
        await flush()
        expect(screen.getByText('Game full')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Accept & Play/ })).not.toBeDisabled()
    })

    test('signed-out invitee is sent to login; no session also goes to login', async () => {
        routes(GAME, null)
        await renderJoin()
        fireEvent.click(screen.getByRole('button', { name: /Accept & Play/ }))
        expect(push.mock.calls).toEqual([['/login?redirect=/join/tok_FAKE_0001']])
    })

    test('no supabase session redirects to login', async () => {
        session = null
        routes(GAME, { id: 'guest' })
        await renderJoin()
        fireEvent.click(screen.getByRole('button', { name: /Accept & Play/ }))
        await flush()
        expect(push.mock.calls).toEqual([['/login?redirect=/join/tok_FAKE_0001']])
    })

    test('F17: without a session the button is not left on "Joining..."', async () => {
        session = null
        routes(GAME, { id: 'guest' })
        await renderJoin()
        fireEvent.click(screen.getByRole('button', { name: /Accept & Play/ }))
        await flush()
        expect(screen.queryByText(/Joining/)).toBeNull()
        expect(screen.getByRole('button', { name: /Accept & Play/ })).not.toBeDisabled()
    })

    test('creator joins the room (identity comes from the socket handshake) and follows game_start', async () => {
        routes({ ...GAME, white_id: null, black_id: 'creator', white: null, black: { username: 'carl' }, time_control: '1' }, { id: 'creator' })
        await renderJoin()
        expect(socket.emit.mock.calls).toEqual([['join_game', 'g-1']])
        expect(screen.getByText('Waiting for opponent to join...')).toBeInTheDocument()
        expect(screen.getByText('♚ Black')).toBeInTheDocument()
        expect(screen.getByText(/Bullet · 1 min/)).toBeInTheDocument()
        socket.serverSends('game_start', { id: 'g-1' })
        expect(push.mock.calls).toEqual([['/game/g-1']])
    })
})

describe('leaderboard', () => {
    // F-125: the default tab is All (rating_all, the best pool with a rated game; rapid here).
    const P = (username: string, rating: number, extra: any = {}) => ({
        username, display_name: null, avatar_url: null, rating_all: rating, rating_rapid: rating, rating_bullet: rating - 100,
        rated_games_rapid: 3, games_played: 10, wins: 4, ...extra,
    })
    /** The board for every /api/leaderboard request, `me` for /api/leaderboard/me (F-125). */
    const serve = (board: unknown, me: unknown = { rank: null, rating: null, pool: null }, headers?: Record<string, string>) =>
        fetchMock.mockImplementation(async (url: string) =>
            String(url).startsWith('/api/leaderboard/me') ? jsonResponse(me) : jsonResponse(board, true, headers))
    // Redesign (Leaderboard.dc.html): the table is an ARIA grid of role="row" divs; the podium a "Top three" group.
    const dataRows = () => screen.getAllByRole('row').slice(1)
    const podium = () => screen.queryByRole('group', { name: 'Top three' })

    test('skeleton while loading, then empty state', async () => {
        let resolve!: (v: any) => void
        fetchMock.mockImplementation(() => new Promise(r => { resolve = r }))
        render(<LeaderboardPage />)
        // was: 8 `.skeleton` blocks
        expect(screen.getByRole('status', { name: 'Loading rankings' }).children).toHaveLength(8)
        await act(async () => resolve(jsonResponse([])))
        await flush()
        expect(fetchMock.mock.calls).toEqual([['/api/leaderboard?field=rating_all']])
        expect(screen.getByText('No ranked players yet')).toBeInTheDocument()
    })

    test('podium order, table rows, stats; switching filter refetches', async () => {
        const players = [P('a', 1800, { display_name: 'Ace' }), P('b', 1700), P('c', 1600, { games_played: 0 }), P('d', 1500)]
        serve(players)
        render(<LeaderboardPage />)
        await flush()
        expect([...podium()!.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/profile/b', '/profile/a', '/profile/c'])
        expect(within(podium()!).getByText('#1')).toBeInTheDocument()
        const rows = dataRows()
        expect(rows).toHaveLength(4)
        // Photo-less players show the brand avatar, not their initial (ADR 0012).
        expect(rows[0].textContent).toBe('1Ace@a1800rapid1040%')
        expect(rows[0].querySelector('img[data-avatar-fallback]')).not.toBeNull()
        expect(rows[2].textContent).toBe('3c@c1600rapid00%')
        expect(within(rows[0]).getByRole('link', { name: 'Ace' })).toHaveAttribute('href', '/profile/a')
        expect(screen.getByText('Total players').previousSibling!.textContent).toBe('4')
        expect(screen.getByText('Avg rating').previousSibling!.textContent).toBe('1650')
        // was: '1' — [F-104] outside a PresenceProvider nobody is known to be online (no invented viewer)
        expect(screen.getByText('Online now').previousSibling!.textContent).toBe('0')
        expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(screen.getByRole('button', { name: 'Bullet' }))
        await flush()
        expect(fetchMock.mock.calls.map(c => c[0])).toEqual(['/api/leaderboard?field=rating_all', '/api/leaderboard?field=rating_bullet'])
        expect(screen.getByRole('button', { name: 'Bullet' })).toHaveAttribute('aria-pressed', 'true')
        expect(dataRows()[0].textContent).toBe('1Ace@a1700bullet1040%')
    })

    test('fewer than three players: no podium; non-ok response shows the empty state', async () => {
        fetchMock.mockImplementationOnce(async () => jsonResponse([P('solo', 1234.6, { avatar_url: 'http://img/s.png' })]))
        render(<LeaderboardPage />)
        await flush()
        expect(podium()).toBeNull()
        expect(dataRows()[0].querySelector('img')).toHaveAttribute('src', 'http://img/s.png')
        fetchMock.mockImplementationOnce(async () => jsonResponse(null, false))
        fireEvent.click(screen.getByRole('button', { name: 'Blitz' }))
        await flush()
        expect(screen.getByText('No ranked players yet')).toBeInTheDocument()
    })

    test('a capped board (50 rows) shows the server count of ranked players and labels the mean as the top 50', async () => {
        const fifty = Array.from({ length: 50 }, (_, i) => P(`p${i}`, 1500))
        serve(fifty, undefined, { 'X-Total-Count': '1234' })
        render(<LeaderboardPage />)
        await flush()
        expect(screen.getByText('Total players').previousSibling!.textContent).toBe('1234')
        expect(screen.getByText('Avg rating, top 50').previousSibling!.textContent).toBe('1500')
        expect(screen.queryByText('Avg rating')).toBeNull()
    })

    test('a capped board without a server count leaves "Total players" out instead of showing 50', async () => {
        serve(Array.from({ length: 50 }, (_, i) => P(`p${i}`, 1500)))
        render(<LeaderboardPage />)
        await flush()
        expect(screen.queryByText('Total players')).toBeNull()
        expect(screen.getByText('Avg rating, top 50')).toBeInTheDocument()
    })

    test('the open board re-reads the rankings every 30 s ("Updated live")', async () => {
        jest.useFakeTimers()
        try {
            serve([P('a', 1800)])
            const { unmount } = render(<LeaderboardPage />)
            await act(async () => {})
            expect(fetchMock).toHaveBeenCalledTimes(1)
            await act(async () => { jest.advanceTimersByTime(30_000) })
            expect(fetchMock.mock.calls.map(c => c[0])).toEqual(['/api/leaderboard?field=rating_all', '/api/leaderboard?field=rating_all'])
            unmount()
            await act(async () => { jest.advanceTimersByTime(60_000) })
            expect(fetchMock).toHaveBeenCalledTimes(2)
        } finally {
            jest.useRealTimers()
        }
    })

    test('signed in: own row is marked "You" and the standing card shows rank, rating and record', async () => {
        profile = { id: 'me', username: 'b', display_name: 'Bee', rating_rapid: 1700.2, games_played: 20, wins: 15 }
        serve([P('a', 1800), P('b', 1700), P('c', 1600)], { rank: 2, rating: 1700, pool: 'rapid' })
        render(<LeaderboardPage />)
        await flush()
        // F-125: a signed-in viewer's standing is also read from the server (rank beyond the top 50).
        expect(fetchMock.mock.calls.map(c => c[0])).toEqual(['/api/leaderboard?field=rating_all', '/api/leaderboard/me?field=rating_all'])
        expect(within(dataRows()[1]).getByText('You')).toBeInTheDocument()
        expect(within(dataRows()[0]).queryByText('You')).toBeNull()
        expect(screen.getByText('Your standing')).toBeInTheDocument()
        expect(screen.getByText('#2', { selector: 'span.font-display' })).toBeInTheDocument()
        expect(screen.getByText('Bee · Rapid · 20 games · 75% wins')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/lobby')
    })

    // F-125 (was: 'signed in but outside the returned board: rank shows a dash'): the server's rank
    // is shown beyond the top 50; a dash only when the viewer is not ranked on the board at all.
    test('signed in beyond the returned board: the server rank; unranked: a dash; guests get no standing card', async () => {
        profile = { id: 'me', username: 'zed', display_name: null, rating_rapid: 900, games_played: 32, wins: 19 }
        serve([P('a', 1800)], { rank: 73, rating: 1239, pool: 'blitz' })
        const first = render(<LeaderboardPage />)
        await flush()
        expect(screen.getByText('#73', { selector: 'span.font-display' })).toBeInTheDocument()
        expect(screen.getByText('1239')).toBeInTheDocument()
        expect(screen.getByText('zed · Blitz · 32 games · 59% wins')).toBeInTheDocument()
        first.unmount()

        profile = { id: 'me', username: 'zed', display_name: null, rating_rapid: 900, games_played: 0, wins: 0 }
        serve([P('a', 1800)])
        const { unmount } = render(<LeaderboardPage />)
        await flush()
        expect(screen.getAllByText('—')).toHaveLength(2)
        expect(screen.getByText('zed · All · 0 games · 0% wins')).toBeInTheDocument()
        unmount()
        profile = null
        render(<LeaderboardPage />)
        await flush()
        expect(screen.queryByText('Your standing')).toBeNull()
    })
})

describe('accessibility [A4]', () => {
    test('challenge, invite and leaderboard pages have no axe violations', async () => {
        profile = { id: 'me', username: 'me1', display_name: null }
        fetchMock.mockImplementation(async () => jsonResponse({ id: 'bob-id', username: 'bob', display_name: 'Bobby', avatar_url: null, rating_rapid: 1333 }))
        const challenge = render(<ChallengePage params={routeParams({ username: 'bob' })} />)
        await flush()
        await expectAccessible(challenge.container)
        challenge.unmount()

        fetchMock.mockImplementation(async (url: string) =>
            url.includes('/api/games/join/')
                ? jsonResponse({ id: 'g-1', white_id: 'creator', black_id: null, time_control: '5', is_rated: true, white: { username: 'alice' }, black: null })
                : jsonResponse({ id: 'guest' }))
        const join = render(<JoinPage params={routeParams({ token: 'tok_FAKE_0001' })} />)
        await flush()
        await expectAccessible(join.container)
        join.unmount()

        fetchMock.mockImplementation(async () => jsonResponse([
            { username: 'a', display_name: 'Ace', rating_rapid: 1800, games_played: 10, wins: 4 },
            { username: 'b', display_name: null, rating_rapid: 1700, games_played: 5, wins: 1 },
            { username: 'c', display_name: null, rating_rapid: 1600, games_played: 0, wins: 0 },
        ]))
        const board = render(<LeaderboardPage />)
        await flush()
        await expectAccessible(board.container)
    }, AXE_TIMEOUT_MS)
})
