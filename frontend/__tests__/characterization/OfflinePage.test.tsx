/**
 * Characterization tests for app/offline/page.tsx (PR 10/13, fe-shell).
 *
 * Pins the setup screen, the /api/maverick-move request (URL, options, body),
 * reply timing (250 ms after the player's move, 500 ms when the player is
 * Black, 400 ms minimum thinking beat), error messages, takeback, resign and
 * the sounds played.
 *
 * [REDESIGN-GAME] The game screen now uses the live game's board, player bars, controls card and
 * move list (Game.dc.html): squares are found by data-square, pieces by data-piece, marks by
 * aria-pressed / data-dot / data-mark; "Thinking…" is the status line "MAVERICK is thinking...",
 * and the Game Over overlay is the controls card's result state (status + Rematch).
 */
import { AXE_TIMEOUT_MS, expectAccessible } from '../helpers/axe'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { jsonResponse } from './fakeSocket'

jest.mock('@/lib/sounds', () => ({
    playMoveSound: jest.fn(),
    playCaptureSound: jest.fn(),
    playCheckSound: jest.fn(),
    playGameEndSound: jest.fn(),
    playGameStartSound: jest.fn(),
    setSoundsEnabled: jest.fn(),
}))
import * as sounds from '@/lib/sounds'

import ComputerPage from '@/app/offline/page'
import { DEFAULT_SETTINGS, type UserSettings } from '@/features/settings/model'
import { SettingsProvider } from '@/features/settings/SettingsProvider'
import { settingsStore } from '../helpers/settingsStore'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

let fetchMock: jest.Mock
/** GET /api/maverick-move warm-ups (ADR 0009), kept apart so fetchMock sees only move requests. */
let warmUps: jest.Mock
let replies: string[]

beforeEach(() => {
    jest.useFakeTimers()
    jest.clearAllMocks()
    localStorage.clear()
    replies = ['e7e5', 'b8c6', 'g8f6']
    fetchMock = jest.fn(async () => jsonResponse({ uci: replies.shift() }))
    warmUps = jest.fn(async () => jsonResponse({ ready: true }))
    ;(global as any).fetch = (url: string, init?: RequestInit) =>
        init?.method === 'GET' ? warmUps(url, init) : fetchMock(url, init)
})
afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
})

const click = (el: Element) => fireEvent.click(el)
/** Closes the end-of-game result dialog (ADR 0019) the way a player would, with Esc. */
const dismissResult = () => fireEvent.keyDown(document, { key: 'Escape' })
const squares = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-square]')) as HTMLElement[]
const square = (c: HTMLElement, sq: string) => c.querySelector(`[data-square="${sq}"]`) as HTMLElement
const isSelected = (el: HTMLElement) => el.getAttribute('aria-pressed') === 'true'
/** The piece drawn on `sq` (pieces are positioned over the grid by percentage). */
function pieceOn(c: HTMLElement, sq: string, black = false): string | null {
    const file = sq.charCodeAt(0) - 97
    const rank = Number(sq[1]) - 1
    const [col, row] = black ? [7 - file, rank] : [file, 7 - rank]
    const slot = Array.from(c.querySelectorAll<HTMLElement>('.g-piece-slot')).find(
        (el) => el.style.left === `${col * 12.5}%` && el.style.top === `${row * 12.5}%`,
    )
    return slot?.querySelector('svg')?.getAttribute('data-piece') ?? null
}
const THINKING = 'MAVERICK is thinking...'
async function flush(ms: number) {
    await act(async () => { jest.advanceTimersByTime(ms) })
    for (let i = 0; i < 5; i++) await act(async () => {})
}
function start(opts: { difficulty?: string; color?: string } = {}) {
    const utils = render(<ComputerPage />)
    if (opts.difficulty) click(screen.getByRole('button', { name: new RegExp(`^${opts.difficulty}`) }))
    if (opts.color) click(screen.getByRole('button', { name: new RegExp(opts.color) }))
    click(screen.getByRole('button', { name: 'Start Game' }))
    return utils
}
/** Start a game under a SettingsProvider holding `changes` over the default settings. */
function startWithSettings(changes: Partial<UserSettings>) {
    const stored = { ...DEFAULT_SETTINGS, ...changes }
    const utils = render(
        <SettingsProvider store={settingsStore(stored)}>
            <ComputerPage />
        </SettingsProvider>,
    )
    click(screen.getByRole('button', { name: 'Start Game' }))
    return utils
}
const moveLog = () => screen.getByText('Moves').parentElement!

describe('setup screen', () => {
    test('shows difficulties, colour choices and Start Game; no fetch', () => {
        render(<ComputerPage />)
        expect(screen.getByRole('heading', { name: 'Play MAVERICK' })).toBeInTheDocument()
        // [A3] was: the old setup copy and inline legacy-token styles — now the lobby's MAVERICK
        // choices (Main.dc.html copy, aria-pressed, design tokens)
        expect(screen.getByText('Plays your style and makes real mistakes.')).toBeInTheDocument()
        expect(screen.getByText('Plays like you, but avoids blunders.')).toBeInTheDocument()
        expect(screen.getByText('Your style, sharpened by Stockfish.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /^Medium/ })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: /^Easy/ })).toHaveAttribute('aria-pressed', 'false')
        expect(screen.getByRole('button', { name: /White/ })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: /Random/ })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Black/ })).toBeInTheDocument()
        expect(fetchMock).not.toHaveBeenCalled()
    })

    test('opening the page wakes the engine once (GET, no position sent) [ADR 0009]', async () => {
        render(<ComputerPage />)
        await flush(0)
        expect(warmUps.mock.calls).toEqual([['/api/maverick-move', { method: 'GET' }]])
    })
})

describe('playing as white', () => {
    test('start plays the start sound and shows the board with MAVERICK header', () => {
        const { container } = start()
        expect(sounds.playGameStartSound).toHaveBeenCalledTimes(1)
        expect(squares(container)).toHaveLength(64)
        expect(screen.getByText('MAVERICK')).toBeInTheDocument()
        expect(screen.getByText('medium')).toBeInTheDocument()
        expect(screen.getByText('Your move')).toBeInTheDocument()
        expect(screen.getByText('No moves yet.')).toBeInTheDocument()
        expect(pieceOn(container, 'e1')).toBe('wk')
        expect(squares(container)[0]).toHaveAttribute('data-square', 'a8')
        // was: a1 shows '1' and 'a' — [F-100] coordinates are off by default app-wide
        expect(square(container, 'a1').textContent).toBe('')
        expect(screen.getByRole('button', { name: /Takeback/ })).toBeDisabled()
        expect(fetchMock).not.toHaveBeenCalled()
    })

    test('[F-100] coordinates show when the setting is on', () => {
        const { container } = startWithSettings({ showCoordinates: true })
        expect(square(container, 'a1').textContent).toContain('1')
        expect(square(container, 'a1').textContent).toContain('a')
    })

    test('player move then MAVERICK reply after 250 ms with exact request; 400 ms minimum think', async () => {
        const { container } = start({ difficulty: 'Hard' })
        click(square(container, 'e2'))
        expect(isSelected(square(container, 'e2'))).toBe(true)
        expect(square(container, 'e4').querySelector('[data-dot]')).not.toBeNull()
        click(square(container, 'e4'))
        expect(sounds.playMoveSound).toHaveBeenCalledTimes(1)
        expect(within(moveLog()).getByText('e4')).toBeInTheDocument()
        await flush(249)
        expect(fetchMock).not.toHaveBeenCalled()
        await flush(1)
        expect(fetchMock.mock.calls).toEqual([['/api/maverick-move', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fen: AFTER_E4, difficulty: 'hard' }),
        }]])
        expect(screen.getByText(THINKING)).toBeInTheDocument()
        expect(within(moveLog()).queryByText('e5')).toBeNull()
        await flush(400)
        expect(within(moveLog()).getByText('e5')).toBeInTheDocument()
        expect(screen.queryByText(THINKING)).toBeNull()
        expect(screen.getByText('Your move')).toBeInTheDocument()
        expect(sounds.playMoveSound).toHaveBeenCalledTimes(2)
        expect(square(container, 'e7').querySelector('[data-mark="last"]')).not.toBeNull()
    })

    test('clicks are ignored while MAVERICK is thinking and on its turn', async () => {
        const { container } = start()
        click(square(container, 'e2'))
        click(square(container, 'e4'))
        click(square(container, 'e7'))
        expect(isSelected(square(container, 'e7'))).toBe(false)
        await flush(250)
        click(square(container, 'd2'))
        expect(isSelected(square(container, 'd2'))).toBe(false)
        await flush(400)
        click(square(container, 'd2'))
        expect(isSelected(square(container, 'd2'))).toBe(true)
        click(square(container, 'd2'))
        expect(isSelected(square(container, 'd2'))).toBe(false)
    })

    test('reselects own piece on illegal target; clears on empty illegal square', () => {
        const { container } = start()
        click(square(container, 'e2'))
        click(square(container, 'g1'))
        expect(isSelected(square(container, 'g1'))).toBe(true)
        click(square(container, 'g4'))
        expect(isSelected(square(container, 'g1'))).toBe(false)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    test('Takeback undoes both moves; Resign shows the result state', async () => {
        const { container } = start()
        click(square(container, 'e2'))
        click(square(container, 'e4'))
        await flush(650)
        click(screen.getByRole('button', { name: /Takeback/ }))
        expect(screen.getByText('No moves yet.')).toBeInTheDocument()
        click(screen.getByRole('button', { name: /Resign/ }))
        expect(sounds.playGameEndSound).toHaveBeenCalledWith(false)
        dismissResult()
        // Was: a "Game Over" overlay on the board with Rematch / New Setup.
        expect(screen.getByText('You resigned')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Rematch' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Resign/ })).toBeDisabled()
        expect(screen.queryByText('Your move')).toBeNull()
        click(screen.getByRole('button', { name: 'New game' }))
        expect(screen.getByRole('heading', { name: 'Play MAVERICK' })).toBeInTheDocument()
    })

    test('Rematch restarts the game', () => {
        start()
        click(screen.getByRole('button', { name: /Resign/ }))
        dismissResult()
        click(screen.getByRole('button', { name: 'Rematch' }))
        expect(screen.queryByText('You resigned')).toBeNull()
        expect(screen.queryByRole('button', { name: 'Rematch' })).toBeNull()
        expect(sounds.playGameStartSound).toHaveBeenCalledTimes(2)
    })

    test('New game returns to setup keeping the previous choices', () => {
        start({ difficulty: 'Easy' })
        click(screen.getByRole('button', { name: 'New game' }))
        expect(screen.getByRole('button', { name: /^Easy/ })).toHaveAttribute('aria-pressed', 'true')
    })

    test('player checkmate (fool\'s mate reversed) shows win text and plays end sound(true)', async () => {
        replies = ['f7f6', 'g7g5']
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(650)
        click(square(container, 'a2')); click(square(container, 'a3'))
        await flush(650)
        click(square(container, 'd1')); click(square(container, 'h5'))
        expect(sounds.playGameEndSound).toHaveBeenCalledWith(false) // soundFor: checkmate
        expect(sounds.playGameEndSound).toHaveBeenCalledWith(true)
        expect(screen.getByText('You win by checkmate!')).toBeInTheDocument()
        await flush(1000)
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })
})

describe('board preferences (Settings)', () => {
    test('defaults: legal-move dots and the last-move tint after MAVERICK replies', async () => {
        const { container } = start()
        click(square(container, 'e2'))
        expect(container.querySelectorAll('[data-dot]')).toHaveLength(2)
        click(square(container, 'e4'))
        await flush(250)
        await flush(400)
        const last = Array.from(container.querySelectorAll('[data-mark="last"]')).map(m => m.parentElement!.getAttribute('data-square'))
        expect(last).toEqual(['e7', 'e5'])
    })

    test('switched off: no dots, no last-move tint, no coordinates; the theme colours the squares', async () => {
        const { container } = startWithSettings({ highlightLegalMoves: false, highlightLastMove: false, showCoordinates: false, boardTheme: 'slate' })
        expect(square(container, 'a1').textContent).toBe('')
        expect(square(container, 'a1').className).toContain('bg-board-slate-dark')
        click(square(container, 'e2'))
        expect(container.querySelectorAll('[data-dot]')).toHaveLength(0)
        click(square(container, 'e4'))
        await flush(250)
        await flush(400)
        expect(pieceOn(container, 'e5')).toBe('bp')
        expect(container.querySelectorAll('[data-mark="last"]')).toHaveLength(0)
    })
})

describe('engine errors', () => {
    test('non-ok response uses body.detail, then body.error, then status', async () => {
        fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 503, json: async () => ({ detail: 'Detail msg', error: 'Err msg' }) }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('Detail msg')).toBeInTheDocument()

        fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 503, json: async () => ({ error: 'Err msg' }) }))
        click(screen.getByRole('button', { name: 'New game' }))
        click(screen.getByRole('button', { name: 'Start Game' }))
        expect(screen.queryByText('Detail msg')).toBeNull()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('Err msg')).toBeInTheDocument()

        fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 500, json: async () => { throw new Error('bad json') } }))
        click(screen.getByRole('button', { name: 'New game' }))
        click(screen.getByRole('button', { name: 'Start Game' }))
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('Engine error (500)')).toBeInTheDocument()
    })

    test('a thrown error without message uses the fallback text', async () => {
        fetchMock.mockImplementationOnce(async () => { throw {} })
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('MAVERICK is unavailable. Is the engine running?')).toBeInTheDocument()
        expect(screen.queryByText(THINKING)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('MAVERICK is unavailable. Is the engine running?')
    })
})

describe('engine error retry [F13]', () => {
    const failOnce = () => fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 503, json: async () => ({ detail: 'Engine down' }) }))

    test('an engine error shows Retry; retrying asks again and plays the reply', async () => {
        failOnce()
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('Engine down')).toBeInTheDocument()
        click(screen.getByRole('button', { name: 'Retry' }))
        await flush(400)
        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(JSON.parse(fetchMock.mock.calls[1][1].body).fen).toBe(AFTER_E4)
        expect(screen.queryByText('Engine down')).toBeNull()
        expect(screen.getByText('Your move')).toBeInTheDocument()
    })

    test('as Black, a failed opening move can be retried (nothing else could restart MAVERICK)', async () => {
        failOnce()
        replies = ['e2e4']
        start({ color: 'Black' })
        await flush(500)
        expect(screen.getByText('Engine down')).toBeInTheDocument()
        click(screen.getByRole('button', { name: 'Retry' }))
        await flush(400)
        expect(screen.getByText('Your move')).toBeInTheDocument()
    })

    test('retries are bounded: after 3 failed retries Retry is replaced by a hint', async () => {
        fetchMock.mockImplementation(async () => ({ ok: false, status: 503, json: async () => ({ detail: 'Engine down' }) }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        for (let i = 0; i < 3; i++) {
            click(screen.getByRole('button', { name: 'Retry' }))
            await flush(0)
        }
        expect(fetchMock).toHaveBeenCalledTimes(4)
        expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
        expect(screen.getByText(/Start a new game/)).toBeInTheDocument()
    })
})

describe('playing as black', () => {
    test('board is flipped and MAVERICK moves first after 500 ms with the start FEN', async () => {
        replies = ['e2e4']
        const { container } = start({ color: 'Black', difficulty: 'Easy' })
        expect(pieceOn(container, 'e1', true)).toBe('wk')
        expect(squares(container)[0]).toHaveAttribute('data-square', 'h1')
        expect(screen.queryByText('Your move')).toBeNull()
        await flush(499)
        expect(fetchMock).not.toHaveBeenCalled()
        await flush(1)
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ fen: START_FEN, difficulty: 'easy' })
        await flush(400)
        expect(screen.getByText('Your move')).toBeInTheDocument()
    })

    test('Takeback after only MAVERICK\'s opening move is disabled and the game goes on [F13]', async () => {
        replies = ['e2e4', 'g1f3']
        const { container } = start({ color: 'Black' })
        await flush(900)
        expect(screen.getByText('Your move')).toBeInTheDocument()
        const takeback = screen.getByRole('button', { name: /Takeback/ })
        // Was: enabled, and undid e4, leaving White to move with nobody to move it: stuck.
        expect(takeback).toBeDisabled()
        click(takeback)
        expect(screen.getByText('Your move')).toBeInTheDocument()
        click(square(container, 'e7')); click(square(container, 'e5'))
        await flush(650)
        expect(fetchMock).toHaveBeenCalledTimes(2)
        click(screen.getByRole('button', { name: /Takeback/ }))
        expect(screen.getByText('Your move')).toBeInTheDocument()
        expect(within(moveLog()).getByText('e4')).toBeInTheDocument()
    })

    test('random colour resolves with Math.random (< 0.5 → white)', () => {
        jest.spyOn(Math, 'random').mockReturnValue(0.7)
        const { container } = start({ color: 'Random' })
        expect(pieceOn(container, 'e1', true)).toBe('wk')
        expect(squares(container)[0]).toHaveAttribute('data-square', 'h1')
    })
})

describe('accessibility [A4]', () => {
    // axe schedules its work with timers; this file runs on fake ones by default
    beforeEach(() => jest.useRealTimers())

    test('setup and the running game have no axe violations', async () => {
        const { container } = render(<ComputerPage />)
        await expectAccessible(container)
        click(screen.getByRole('button', { name: 'Start Game' }))
        await expectAccessible(container)
    }, AXE_TIMEOUT_MS)
})

describe('a missing or sleeping engine [ADR 0009]', () => {
    const errorReply = (status: number, body: object) => async () => ({ ok: false, status, json: async () => body })
    // A sleeping engine: its /health does not answer while it boots, so the warm-up ping hangs and
    // the page has had no answer yet (ADR 0018: "waking" is only for an engine not known to be up).
    beforeEach(() => {
        warmUps.mockImplementation(() => new Promise(() => {}))
    })

    test('the production failure ("Not Found" from a wrong engine URL) reads as a plain sentence with Retry', async () => {
        fetchMock.mockImplementationOnce(errorReply(502, { error: 'Engine not found', code: 'engine_not_found' }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByRole('alert')).toHaveTextContent('MAVERICK is offline right now.')
        expect(screen.queryByText(/Not Found/)).toBeNull()
        expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    })

    test('a slow answer says the engine is waking up, then plays the move', async () => {
        let answer: (value: unknown) => void = () => {}
        fetchMock.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText(THINKING)).toBeInTheDocument()
        await flush(3000)
        expect(screen.getByText('Waking up the engine…')).toBeInTheDocument()
        await act(async () => { answer(jsonResponse({ uci: 'e7e5' })) })
        await flush(0)
        expect(screen.getByText('Your move')).toBeInTheDocument()
        expect(screen.queryByText('Waking up the engine…')).toBeNull()
    })

    test('a booting engine (504 engine_waking) is retried with backoff, no error shown, then the move is played', async () => {
        fetchMock
            .mockImplementationOnce(errorReply(504, { error: 'Engine waking up', code: 'engine_waking' }))
            .mockImplementationOnce(errorReply(502, { error: 'Engine unreachable', code: 'engine_unreachable' }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText('Waking up the engine…')).toBeInTheDocument()
        await flush(2000)
        expect(fetchMock).toHaveBeenCalledTimes(2)
        await flush(4000)
        expect(fetchMock).toHaveBeenCalledTimes(3)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(within(moveLog()).getByText('e5')).toBeInTheDocument()
    })

    test('still not awake after about a minute: a clear message with Retry, and retrying asks again', async () => {
        fetchMock.mockImplementation(errorReply(504, { error: 'Engine waking up', code: 'engine_waking' }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        for (let i = 0; i < 10; i++) await flush(8000)
        const calls = fetchMock.mock.calls.length
        expect(calls).toBeGreaterThan(3)
        expect(calls).toBeLessThan(12)
        expect(screen.getByRole('alert')).toHaveTextContent('The engine took too long to wake up. Press Retry to try again.')
        fetchMock.mockImplementation(async () => jsonResponse({ uci: 'e7e5' }))
        click(screen.getByRole('button', { name: 'Retry' }))
        await flush(400)
        expect(within(moveLog()).getByText('e5')).toBeInTheDocument()
    })
})

describe('an awake engine mid-game [ADR 0018]', () => {
    const errorReply = (status: number, body: object, headers: Record<string, string> = {}) => async () => ({
        ok: false,
        status,
        headers: new Headers(headers),
        json: async () => body,
    })

    test('a slow answer stays "MAVERICK is thinking..." (never "waking"), then plays the move', async () => {
        let answer: (value: unknown) => void = () => {}
        fetchMock.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(20_000)
        expect(screen.getByText(THINKING)).toBeInTheDocument()
        expect(screen.queryByText('Waking up the engine…')).toBeNull()
        await act(async () => { answer(jsonResponse({ uci: 'e7e5' })) })
        await flush(400)
        expect(within(moveLog()).getByText('e5')).toBeInTheDocument()
    })

    test('busy (503 with Retry-After): asked again silently after the given seconds, no error, no "waking"', async () => {
        fetchMock.mockImplementationOnce(errorReply(503, { error: 'Engine busy', code: 'engine_busy' }, { 'Retry-After': '5' }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        expect(screen.getByText(THINKING)).toBeInTheDocument()
        expect(screen.queryByRole('alert')).toBeNull()
        await flush(4_000)
        expect(fetchMock).toHaveBeenCalledTimes(1)
        await flush(1_500)
        expect(fetchMock).toHaveBeenCalledTimes(2)
        await flush(400)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.queryByText('Waking up the engine…')).toBeNull()
        expect(within(moveLog()).getByText('e5')).toBeInTheDocument()
    })

    test('a reply that arrives after New game is dropped, not played on the new board', async () => {
        let answer: (value: unknown) => void = () => {}
        fetchMock.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const { container } = start()
        click(square(container, 'e2')); click(square(container, 'e4'))
        await flush(250)
        click(screen.getByRole('button', { name: 'New game' }))
        click(screen.getByRole('button', { name: /start game/i }))
        await flush(0)
        await act(async () => { answer(jsonResponse({ uci: 'e7e5' })) })
        await flush(400)
        expect(pieceOn(container, 'e5')).toBeNull()
        expect(pieceOn(container, 'e7')).toBe('bp')
    })
})
