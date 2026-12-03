/** The evaluation bar (ADR 0025): the eval → height mapping, mate, perspective flip, disabled state. */
import { render, screen } from '@testing-library/react'
import { EvalBar } from '@/features/analysis/components/EvalBar'
import { EVAL_BAR_DISABLED_HINT, evalBarModel, whitePercent } from '@/features/analysis/evalBar'

const cp = (score: number) => ({ score, mate: null, best_move: 'e2e4' })

test('the mapping: 50% at equality, linear to ±10 pawns, clamped beyond', () => {
    expect(whitePercent(cp(0))).toBe(50)
    expect(whitePercent(cp(5))).toBe(75)
    expect(whitePercent(cp(-10))).toBe(0)
    expect(whitePercent(cp(25))).toBe(100)
    expect(whitePercent(cp(-25))).toBe(0)
})

test('mate fills the bar for the mating side and reads M#', () => {
    expect(evalBarModel({ data: { score: 100, mate: 3, best_move: 'd1h5' }, enabled: true, flipped: false })).toMatchObject({
        whitePercent: 100,
        text: 'M3',
    })
    render(<EvalBar data={{ score: -100, mate: -2, best_move: 'd8h4' }} enabled flipped={false} />)
    expect(screen.getByRole('img', { name: 'Evaluation bar: -M2' })).toBeInTheDocument()
    expect(screen.getByText('-M2')).toBeInTheDocument()
    expect(screen.getByTestId('eval-bar-white')).toHaveStyle({ flexGrow: '0' })
})

test('the bar flips with the board: White\'s share at the top when Black is at the bottom', () => {
    const { rerender } = render(<EvalBar data={cp(2)} enabled flipped={false} />)
    expect(screen.getByTestId('eval-bar')).toHaveClass('flex-col')
    rerender(<EvalBar data={cp(2)} enabled flipped />)
    expect(screen.getByTestId('eval-bar')).toHaveClass('flex-col-reverse')
    expect(screen.getByTestId('eval-bar-white')).toHaveStyle({ flexGrow: '60' })
})

test('off: neutral, visibly disabled, with a hint to turn the engine on', () => {
    expect(evalBarModel({ data: cp(4), enabled: false, flipped: false })).toMatchObject({ whitePercent: 50, text: null, disabled: true })
    const { container } = render(<EvalBar data={cp(4)} enabled={false} flipped={false} />)
    const bar = screen.getByRole('img', { name: /Evaluation bar: off/ })
    expect(bar).toHaveAttribute('aria-disabled', 'true')
    expect(bar).toHaveClass('opacity-40')
    expect(container.firstElementChild).toHaveAttribute('title', EVAL_BAR_DISABLED_HINT)
    expect(screen.getByTestId('eval-bar-white')).toHaveStyle({ flexGrow: '50' })
})
