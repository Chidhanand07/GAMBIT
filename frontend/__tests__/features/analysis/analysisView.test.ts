import { normalizeFen } from '@/features/analysis/board'
import { whitePercent } from '@/features/analysis/evalBar'
import { QUICK_POSITIONS, isShowing } from '@/features/analysis/quickPositions'

// Was whiteShare with a ±6 clamp; the bar now clamps at ±10 pawns (ADR 0025), same cases.
describe('whitePercent (eval bar split)', () => {
    test('50/50 without an evaluation, proportional within ±10, a forced mate fills the bar', () => {
        expect(whitePercent(null)).toBe(50)
        expect(whitePercent({ score: 3, mate: null, best_move: 'e2e4' })).toBe(65)
        expect(whitePercent({ score: -1.5, mate: null, best_move: 'e2e4' })).toBe(42.5)
        expect(whitePercent({ score: 100, mate: 2, best_move: 'e2e4' })).toBe(100)
        expect(whitePercent({ score: -100, mate: -1, best_move: 'e2e4' })).toBe(0)
    })
})

describe('normalizeFen / isShowing', () => {
    test('normalizes an unusable en-passant square; null for an invalid FEN', () => {
        expect(normalizeFen('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2')).toBe(
            'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        )
        expect(normalizeFen('garbage')).toBeNull()
    })

    test('a preset is showing when the board FEN matches it after normalization', () => {
        const sicilian = QUICK_POSITIONS.find((q) => q.name === 'Sicilian Defense')!
        expect(isShowing(sicilian, 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')).toBe(true)
        expect(isShowing(sicilian, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(false)
        expect(QUICK_POSITIONS.every((q) => normalizeFen(q.fen) !== null)).toBe(true)
    })
})
