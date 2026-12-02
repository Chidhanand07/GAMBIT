/** @jest-environment node */
jest.mock('next/headers', () => require('../helpers/routeHarness').nextHeadersMock)
jest.mock('@supabase/supabase-js', () => require('../helpers/routeHarness').supabaseJsMock)
jest.mock('@supabase/ssr', () => require('../helpers/routeHarness').supabaseSsrMock)

import { GET as notifications } from '@/app/api/notifications/route'
import { PUT as markAllRead } from '@/app/api/notifications/read/route'
import { GET as leaderboard } from '@/app/api/leaderboard/route'
import { GET as leaderboardMe } from '@/app/api/leaderboard/me/route'
import { GET as wakeEngine, POST as maverickMove } from '@/app/api/maverick-move/route'
import { db, req, json, resetHarness, signInWithCookie, uid } from '../helpers/routeHarness'

beforeEach(() => {
    resetHarness()
    jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('notifications', () => {
    beforeEach(() => signInWithCookie('me'))

    test('lists my 30 latest notifications', async () => {
        db.queue('notifications', { data: [{ id: 'n1' }], error: null })
        expect((await json(await notifications())).body).toEqual([{ id: 'n1' }])
        expect(db.callsFor('notifications')[0].ops).toEqual(expect.arrayContaining([
            ['eq', 'user_id', 'me'], ['order', 'created_at', { ascending: false }], ['limit', 30],
        ]))
    })

    test('database error → 500 []', async () => {
        db.queue('notifications', { data: null, error: { message: 'x' } })
        expect(await json(await notifications())).toEqual({ status: 500, body: [] })
    })

    test('mark all read only touches my unread notifications', async () => {
        expect((await json(await markAllRead())).body).toEqual({ success: true })
        const call = db.callsFor('notifications')[0]
        expect(db.op(call, 'update')![0]).toEqual({ read: true })
        expect(call.ops).toEqual(expect.arrayContaining([['eq', 'user_id', 'me'], ['eq', 'read', false]]))
    })
})

describe('GET /api/leaderboard', () => {
    // F-140: the list reads leaderboard_profiles (the profiles that did not opt out).
    // F-125 (was: 'defaults to rapid, top 50' ordered by rating only): the default board is All, a
    // player without a rating on the board is left out, and ties are ordered by username.
    test('defaults to All, top 50, best first, ties by username', async () => {
        db.queue('leaderboard_profiles', { data: [{ username: 'a' }], error: null })
        expect((await json(await leaderboard(req('/api/leaderboard')))).body).toEqual([{ username: 'a' }])
        const call = db.callsFor('leaderboard_profiles')[0]
        expect(call.ops).toEqual(expect.arrayContaining([
            ['not', 'rating_all', 'is', null],
            ['order', 'rating_all', { ascending: false, nullsFirst: false }],
            ['order', 'username', { ascending: true }],
            ['limit', 50],
        ]))
        expect(String(db.op(call, 'select')![0])).toMatch(/rated_games_blitz/)
    })

    test.each(['rating_rapid', 'rating_bullet', 'rating_blitz', 'rating_classical', 'rating_all'])('accepts field=%s', async (field) => {
        await leaderboard(req(`/api/leaderboard?field=${field}`))
        expect(db.callsFor('leaderboard_profiles')[0].ops).toContainEqual(['order', field, { ascending: false, nullsFirst: false }])
    })

    test.each(['password', 'id); drop table profiles;--', 'email'])('rejects field=%s without querying', async (field) => {
        const res = await leaderboard(req(`/api/leaderboard?field=${encodeURIComponent(field)}`))
        expect(res.status).toBe(400)
        expect(db.calls).toEqual([])
    })

    // F-125 (was: a HEAD count of every profile): the count is of the players ranked on that board.
    test('sends the number of players ranked on the board (a HEAD count) as X-Total-Count', async () => {
        db.queue('leaderboard_profiles', { data: [{ username: 'a' }], error: null }, { data: null, error: null, count: 1234 })
        const res = await leaderboard(req('/api/leaderboard?field=rating_blitz'))
        expect(res.headers.get('X-Total-Count')).toBe('1234')
        const count = db.callsFor('leaderboard_profiles')[1]
        expect(count.ops).toEqual([['select', 'id', { count: 'exact', head: true }], ['not', 'rating_blitz', 'is', null]])
    })

    test('no X-Total-Count when the count fails; the list is still returned', async () => {
        db.queue('leaderboard_profiles', { data: [{ username: 'a' }], error: null }, { data: null, error: { message: 'x' } })
        const res = await leaderboard(req('/api/leaderboard'))
        expect(res.headers.get('X-Total-Count')).toBeNull()
        expect((await json(res)).body).toEqual([{ username: 'a' }])
    })

    test('database error → empty list', async () => {
        db.queue('leaderboard_profiles', { data: null, error: { message: 'x' } })
        expect(await json(await leaderboard(req('/api/leaderboard')))).toEqual({ status: 200, body: [] })
    })
})

describe('GET /api/leaderboard/me [F-125]', () => {
    const ME = '11111111-1111-4111-8111-111111111111'
    const POOLS = {
        rating_all: 1376, rating_bullet: 1200, rating_blitz: 1376.4, rating_rapid: 1025, rating_classical: 1200,
        rated_games_bullet: 0, rated_games_blitz: 26, rated_games_rapid: 3, rated_games_classical: 0,
    }

    test('the verified user\'s rank from leaderboard_rank, rating and pool; a userId in the query is ignored', async () => {
        signInWithCookie(ME)
        db.queue('rpc:leaderboard_rank', { data: 73, error: null })
        db.queue('profiles', { data: POOLS, error: null })
        const res = await json(await leaderboardMe(req(`/api/leaderboard/me?field=rating_all&userId=${uid('victim')}`)))
        expect(res).toEqual({ status: 200, body: { rank: 73, rating: 1376, pool: 'blitz' } })
        expect(db.callsFor('rpc:leaderboard_rank')[0].ops).toEqual([['rpc', 'leaderboard_rank', { p_profile_id: ME, p_board: 'all' }]])
        expect(db.callsFor('profiles')[0].ops).toContainEqual(['eq', 'id', ME])
    })

    test('a pool board names its pool; no rating there is a null rank', async () => {
        signInWithCookie(ME)
        db.queue('rpc:leaderboard_rank', { data: null, error: null })
        db.queue('profiles', { data: { ...POOLS, rating_classical: null }, error: null })
        const res = await json(await leaderboardMe(req('/api/leaderboard/me?field=rating_classical')))
        expect(res.body).toEqual({ rank: null, rating: null, pool: 'classical' })
        expect(db.op(db.callsFor('rpc:leaderboard_rank')[0], 'rpc')).toEqual(['leaderboard_rank', { p_profile_id: ME, p_board: 'classical' }])
    })

    test('401 when signed out, 400 for an unknown field, 500 when a read fails', async () => {
        expect((await leaderboardMe(req('/api/leaderboard/me'))).status).toBe(401)
        signInWithCookie(ME)
        expect((await leaderboardMe(req('/api/leaderboard/me?field=email'))).status).toBe(400)
        db.queue('rpc:leaderboard_rank', { data: null, error: { message: 'down' } })
        expect((await leaderboardMe(req('/api/leaderboard/me'))).status).toBe(500)
    })
})

describe('POST /api/maverick-move', () => {
    const post = (body: unknown) => maverickMove(new Request('http://localhost/api/maverick-move', {
        method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    }))
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

    test('400 for invalid JSON or a missing fen', async () => {
        expect((await post('{oops')).status).toBe(400)
        expect((await post({})).status).toBe(400)
    })

    test('proxies to the engine and returns its move', async () => {
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ uci: 'e2e4', san: 'e4', difficulty: 'hard' }), { status: 200 })
        )
        expect((await json(await post({ fen, difficulty: 'hard' }))).body).toEqual({ uci: 'e2e4', san: 'e4', difficulty: 'hard' })
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe('http://engine.test/computer-move')
        expect(JSON.parse(init.body as string)).toEqual({ fen, difficulty: 'hard' })
    })

    describe('engine key and URL [ENG-AUTH]', () => {
        const saved = { ...process.env }
        afterEach(() => {
            process.env = { ...saved }
        })
        const okEngine = () => jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))

        test('sends the shared secret as X-Engine-Key', async () => {
            const fetchMock = okEngine()
            await post({ fen })
            const headers = (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<string, string>
            expect(headers['X-Engine-Key']).toBe('test-engine-secret')
        })

        test.each([[undefined], ['']])('without ENGINE_SHARED_SECRET (%p) → 503 and the engine is not called', async (value) => {
            const fetchMock = okEngine()
            if (value === undefined) delete process.env.ENGINE_SHARED_SECRET
            else process.env.ENGINE_SHARED_SECRET = value
            expect(await json(await post({ fen }))).toEqual({ status: 503, body: { error: 'Engine not configured', code: 'engine_unconfigured' } })
            expect(fetchMock).not.toHaveBeenCalled()
        })

        test('the secret never appears in a response, even when the engine is unreachable', async () => {
            jest.spyOn(global, 'fetch').mockRejectedValue(new Error('connect ECONNREFUSED'))
            const res = await post({ fen })
            expect(await res.text()).not.toContain('test-engine-secret')
        })

        test('GAMBIT_ENGINE_URL is the canonical name; ENGINE_URL still works as a fallback', async () => {
            const fetchMock = okEngine()
            process.env.GAMBIT_ENGINE_URL = 'http://canonical.test'
            process.env.ENGINE_URL = 'http://legacy.test'
            await post({ fen })
            delete process.env.GAMBIT_ENGINE_URL
            await post({ fen })
            expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
                'http://canonical.test/computer-move',
                'http://legacy.test/computer-move',
            ])
        })
    })

    test('an unknown difficulty becomes medium', async () => {
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
        await post({ fen, difficulty: 'grandmaster' })
        expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string).difficulty).toBe('medium')
    })

    test('engine 400 → 400; other engine errors → 502', async () => {
        jest.spyOn(global, 'fetch')
            .mockResolvedValueOnce(new Response('bad fen', { status: 400 }))
            .mockResolvedValueOnce(new Response('boom', { status: 500 }))
        expect(await json(await post({ fen }))).toEqual({ status: 400, body: { error: 'Engine error', detail: 'bad fen', code: 'engine_error' } })
        expect((await post({ fen })).status).toBe(502)
    })

    test('engine 503 (busy) → 503 with the engine\'s Retry-After, not 502', async () => {
        jest.spyOn(global, 'fetch').mockResolvedValue(
            new Response('{"detail":"Engine busy"}', { status: 503, headers: { 'Retry-After': '3' } }),
        )
        const res = await post({ fen })
        expect(res.status).toBe(503)
        expect(res.headers.get('Retry-After')).toBe('3')
        expect((await res.json()).error).toBe('Engine busy')
    })

    test('engine 503 without a usable Retry-After → 503 without the header', async () => {
        jest.spyOn(global, 'fetch')
            .mockResolvedValueOnce(new Response('busy', { status: 503 }))
            .mockResolvedValueOnce(new Response('busy', { status: 503, headers: { 'Retry-After': 'soon; x' } }))
        for (let i = 0; i < 2; i++) {
            const res = await post({ fen })
            expect(res.status).toBe(503)
            expect(res.headers.get('Retry-After')).toBeNull()
        }
    })

    test('engine unreachable → 502', async () => {
        jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))
        expect(await json(await post({ fen }))).toEqual({
            status: 502,
            body: { error: 'Engine unreachable', detail: 'ECONNREFUSED', code: 'engine_unreachable' },
        })
    })

    describe('a missing or sleeping engine [ADR 0009]', () => {
        const saved = { ...process.env }
        afterEach(() => {
            process.env = { ...saved }
        })
        const moveResponse = () => new Response(JSON.stringify({ uci: 'e2e4', san: 'e4' }), { status: 200 })
        const timeout = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })

        test("Render's 404 for a missing service (production): engine_not_found, not the raw \"Not Found\", and a log naming GAMBIT_ENGINE_URL", async () => {
            const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {})
            jest.spyOn(global, 'fetch').mockResolvedValue(
                new Response('Not Found\n', { status: 404, headers: { 'x-render-routing': 'no-server' } }),
            )
            expect(await json(await post({ fen }))).toEqual({ status: 502, body: { error: 'Engine not found', code: 'engine_not_found' } })
            expect(errorLog.mock.calls[0][0]).toMatch(/GAMBIT_ENGINE_URL.*x-render-routing: no-server|x-render-routing: no-server.*GAMBIT_ENGINE_URL/)
        })

        test('a trailing slash on GAMBIT_ENGINE_URL does not produce //computer-move', async () => {
            const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(moveResponse())
            process.env.GAMBIT_ENGINE_URL = 'https://gambit-engine.onrender.com//'
            await post({ fen })
            expect(fetchMock.mock.calls[0][0]).toBe('https://gambit-engine.onrender.com/computer-move')
        })

        test('every attempt is bounded by a timeout signal', async () => {
            const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(moveResponse())
            await post({ fen })
            expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal)
        })

        test("the proxy's 502/504 while the instance boots: one attempt, 504 engine_waking with Retry-After", async () => {
            for (const status of [502, 504]) {
                const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('Bad Gateway', { status }))
                const res = await post({ fen })
                expect(res.status).toBe(504)
                expect(res.headers.get('Retry-After')).toBe('10')
                expect(await res.json()).toEqual({ error: 'Engine waking up', code: 'engine_waking' })
                expect(fetchMock).toHaveBeenCalledTimes(1)
                fetchMock.mockRestore()
            }
        })

        test('an attempt that times out (cold start): 504 engine_waking; the page retries, not the route', async () => {
            const fetchMock = jest.spyOn(global, 'fetch').mockRejectedValue(timeout())
            const res = await post({ fen })
            expect(res.status).toBe(504)
            expect(await res.json()).toEqual({ error: 'Engine waking up', code: 'engine_waking' })
            expect(fetchMock).toHaveBeenCalledTimes(1)
        })

        test('the request path and method come from the shared engine contract', async () => {
            const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(moveResponse())
            const routes = jest.requireActual('../../lib/server/engineRoutes.data.json')
            await post({ fen })
            const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
            expect(url).toBe(`http://engine.test${routes.computerMove.path}`)
            expect(init.method).toBe(routes.computerMove.method)
            expect(routes).toEqual(jest.requireActual('../../../shared/engine-routes.json'))
        })

        test('the engine refuses the key (secret mismatch): engine_rejected, logged, never retried', async () => {
            const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {})
            const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"detail":"Forbidden"}', { status: 403 }))
            expect(await json(await post({ fen }))).toEqual({ status: 502, body: { error: 'Engine refused the request', code: 'engine_rejected' } })
            expect(fetchMock).toHaveBeenCalledTimes(1)
            expect(errorLog.mock.calls[0][0]).toContain('ENGINE_SHARED_SECRET')
        })
    })
})

describe('GET /api/maverick-move (wake the engine) [ADR 0009]', () => {
    const get = () => wakeEngine(new Request('http://localhost/api/maverick-move'))

    test("pings the engine's public /health without the shared secret", async () => {
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"status":"ok"}', { status: 200 }))
        expect(await json(await get())).toEqual({ status: 200, body: { ready: true } })
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
        expect(url).toBe('http://engine.test/health')
        expect(JSON.stringify(init)).not.toContain('test-engine-secret')
    })

    test('an engine that is down or asleep: ready false, never an error', async () => {
        jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(new Response('', { status: 404 }))
        expect(await json(await get())).toEqual({ status: 200, body: { ready: false } })
        expect(await json(await get())).toEqual({ status: 200, body: { ready: false } })
    })
})

// /api/debug/session is deleted [S12]; __tests__/security/noDebugRoutes.test.ts keeps it that way.
