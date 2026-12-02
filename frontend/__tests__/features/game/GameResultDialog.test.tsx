/**
 * The shared end-of-game popup (ADR 0019): every end reason, the rating line, opening once per
 * game (never again after a refresh), and the buttons.
 */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { GameResultDialog } from '@/features/game/components/GameResultDialog'
import { claimResultDialog, SEEN_RESULTS_KEY, useResultDialogOnce } from '@/features/game/hooks/useResultDialogOnce'
import {
    formatRatingChange,
    normalizeReason,
    summarizeResult,
    type EndReason,
    type Outcome,
} from '@/features/game/utils/resultSummary'

jest.mock('next/link', () => ({
    __esModule: true,
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}))

const summary = (outcome: Outcome, reason: EndReason, ratingChange: number | null = null, materialLead = 0) =>
    summarizeResult({ outcome, reason, opponentName: 'Bob', ratingChange, materialLead })

function renderDialog(props: Partial<React.ComponentProps<typeof GameResultDialog>> = {}) {
    const handlers = { onClose: jest.fn(), onRematch: jest.fn(), onNewGame: jest.fn() }
    render(
        <GameResultDialog
            open
            summary={summary('win', 'checkmate')}
            opponentName="Bob"
            analyzeHref="/analysis?game=g1"
            {...handlers}
            {...props}
        />,
    )
    return handlers
}

describe('the server and chess.js reasons', () => {
    test.each([
        ['Checkmate', 'checkmate', 'by checkmate'],
        ['Resignation', 'resignation', 'by resignation'],
        ['Time', 'timeout', 'on time'],
        ['Timeout', 'timeout', 'on time'],
        ['Stalemate', 'stalemate', 'by stalemate'],
        ['Agreement', 'agreement', 'by agreement'],
        ['Threefold repetition', 'repetition', 'by repetition'],
        ['Insufficient material', 'insufficient_material', 'by insufficient material'],
        ['Fifty-move rule', 'fifty_move', 'by the fifty-move rule'],
        ['Abandonment', 'abandonment', 'by abandonment'],
        ['Aborted', 'aborted', 'before the first moves'],
    ])('%s', (raw, reason, text) => {
        expect(normalizeReason(raw)).toBe(reason)
        renderDialog({ summary: summary('draw', reason as EndReason) })
        expect(screen.getByRole('dialog', { name: 'Draw' })).toHaveAccessibleDescription(`Draw ${text}.`)
    })

    test('an unknown reason shows the headline alone', () => {
        expect(normalizeReason('Game over')).toBe('other')
        renderDialog({ summary: summary('draw', 'other') })
        expect(screen.getByRole('dialog', { name: 'Draw' })).not.toHaveAttribute('aria-describedby')
    })
})

describe('headline, rating and material', () => {
    test('win, loss, draw and abort headlines', () => {
        expect(summary('win', 'checkmate').headline).toBe('You won')
        expect(summary('loss', 'timeout').headline).toBe('Bob wins')
        expect(summary('draw', 'stalemate').headline).toBe('Draw')
        expect(summary('aborted', 'aborted').headline).toBe('Game aborted')
    })

    test('a rated game shows the rating change; an unrated one does not', () => {
        renderDialog({ summary: summary('win', 'checkmate', 8, 3) })
        expect(screen.getByTestId('result-details')).toHaveTextContent('Rating +8')
        expect(screen.getByTestId('result-details')).toHaveTextContent('Material: you +3')
    })

    test('no rating line without a change, and none for an aborted game', () => {
        renderDialog({ summary: summary('loss', 'resignation', null, -2) })
        expect(screen.getByTestId('result-details')).not.toHaveTextContent('Rating')
        expect(screen.getByTestId('result-details')).toHaveTextContent('Material: Bob +2')
        expect(summary('aborted', 'aborted', 5).ratingChange).toBeNull()
    })

    test('rating changes are signed', () => {
        expect([8, -5, 0].map(formatRatingChange)).toEqual(['+8', '−5', '±0'])
    })
})

describe('buttons and keyboard', () => {
    test('Rematch, New game, Analyze game and Close', () => {
        const on = renderDialog()
        fireEvent.click(screen.getByRole('button', { name: 'Rematch' }))
        fireEvent.click(screen.getByRole('button', { name: 'New game' }))
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        expect(on.onRematch).toHaveBeenCalledTimes(1)
        expect(on.onNewGame).toHaveBeenCalledTimes(1)
        expect(on.onClose).toHaveBeenCalledTimes(1)
        expect(screen.getByRole('link', { name: 'Analyze game' })).toHaveAttribute('href', '/analysis?game=g1')
    })

    test('no Rematch when it is not possible', () => {
        renderDialog({ onRematch: undefined })
        expect(screen.queryByRole('button', { name: 'Rematch' })).toBeNull()
    })

    test('Esc closes it, and focus starts inside the dialog', () => {
        const on = renderDialog()
        expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
        fireEvent.keyDown(document, { key: 'Escape' })
        expect(on.onClose).toHaveBeenCalledTimes(1)
    })
})

describe('opens once per game end', () => {
    beforeEach(() => localStorage.clear())

    test('the first claim wins; the same game is never offered again (a refresh reads storage)', () => {
        const store = new Map<string, string>()
        const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
        expect(claimResultDialog('game:g1', storage)).toBe(true)
        expect(claimResultDialog('game:g1', storage)).toBe(false)
        expect(claimResultDialog('game:g2', storage)).toBe(true)
        expect(JSON.parse(store.get(SEEN_RESULTS_KEY)!)).toEqual(['game:g1', 'game:g2'])
    })

    test('the hook opens when the game ends, closes on request, and stays closed after a remount', () => {
        const first = renderHook(({ ended }) => useResultDialogOnce('game:g7', ended), { initialProps: { ended: false } })
        expect(first.result.current.open).toBe(false)
        first.rerender({ ended: true })
        expect(first.result.current.open).toBe(true)
        act(() => first.result.current.close())
        expect(first.result.current.open).toBe(false)
        first.unmount()
        const afterRefresh = renderHook(() => useResultDialogOnce('game:g7', true))
        expect(afterRefresh.result.current.open).toBe(false)
    })

    test('corrupt storage does not block the dialog', () => {
        localStorage.setItem(SEEN_RESULTS_KEY, '{not json')
        const { result } = renderHook(() => useResultDialogOnce('game:g8', true))
        expect(result.current.open).toBe(true)
    })
})
