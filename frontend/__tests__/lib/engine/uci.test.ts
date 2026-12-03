/** Reading Stockfish's UCI output (ADR 0025): White's side always, mates as M#. */
import { parseInfo, whiteToMove } from '@/lib/engine/uci'
import { uciEngine } from '@/lib/engine/stockfishEngine'

const W = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const B = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('parseInfo', () => {
    test('a centipawn score, depth and line, from White to move', () => {
        expect(parseInfo('info depth 14 seldepth 20 multipv 1 score cp 34 nodes 9 nps 1 pv e2e4 e7e5 g1f3', W)).toEqual({
            score: 0.34, mate: null, best_move: 'e2e4', pv: 'e2e4 e7e5 g1f3', depth: 14,
        })
    })

    test('Black to move: the score is flipped to White\'s side', () => {
        expect(parseInfo('info depth 10 score cp 50 pv e7e5', B)).toMatchObject({ score: -0.5, mate: null })
        expect(whiteToMove(B)).toBe(false)
    })

    test('mates: signed from White\'s side, filling the bar', () => {
        expect(parseInfo('info depth 5 score mate 3 pv d1h5', W)).toMatchObject({ mate: 3, score: 100 })
        expect(parseInfo('info depth 5 score mate 2 pv d8h4', B)).toMatchObject({ mate: -2, score: -100 })
        expect(parseInfo('info depth 5 score mate -1 pv f2f3', W)).toMatchObject({ mate: -1, score: -100 })
        // "mate 0": the side to move is already mated.
        expect(parseInfo('info depth 0 score mate 0 pv a1a1', B)).toMatchObject({ score: 100 })
    })

    test('lines that are not a usable evaluation', () => {
        expect(parseInfo('info string NNUE evaluation using nn-9067e33176e8.nnue', W)).toBeNull()
        expect(parseInfo('info depth 3 currmove e2e4 currmovenumber 1', W)).toBeNull()
        expect(parseInfo('info depth 9 score cp 20 lowerbound pv e2e4', W)).toBeNull()
        expect(parseInfo('bestmove e2e4 ponder e7e5', W)).toBeNull()
    })
})

describe('uciEngine (the worker conversation)', () => {
    function fake() {
        const sent: string[] = []
        const worker = {
            postMessage: (c: string) => { sent.push(c) },
            terminate: jest.fn(),
            onmessage: null as null | ((e: { data: string }) => void),
            onerror: null as null | (() => void),
        }
        const say = (line: string) => worker.onmessage?.({ data: line })
        return { sent, worker, say }
    }

    test('handshake, then position + go; results reach the caller', () => {
        const { sent, worker, say } = fake()
        const engine = uciEngine(worker as never, jest.fn(), 12)
        const onUpdate = jest.fn()
        engine.analyze(W, onUpdate)
        expect(sent).toEqual(['uci', 'isready', `position fen ${W}`, 'go depth 12'])
        say('info depth 12 score cp 20 pv e2e4')
        expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ score: 0.2, best_move: 'e2e4' }))
    })

    test('a new position stops the search; the old search\'s output is never reported', () => {
        const { sent, worker, say } = fake()
        const engine = uciEngine(worker as never, jest.fn())
        const first = jest.fn()
        const second = jest.fn()
        engine.analyze(W, first)
        engine.analyze(B, second)
        expect(sent.slice(4)).toEqual(['stop', `position fen ${B}`, 'go depth 18'])
        say('info depth 18 score cp 30 pv d2d4')
        say('bestmove d2d4')
        expect(first).not.toHaveBeenCalled()
        expect(second).not.toHaveBeenCalled()
        say('info depth 8 score cp 10 pv c7c5')
        expect(second).toHaveBeenCalledWith(expect.objectContaining({ score: -0.1 }))
    })

    test('a worker error is reported; terminate ends the worker', () => {
        const { worker } = fake()
        const onError = jest.fn()
        const engine = uciEngine(worker as never, onError)
        ;(worker.onerror as unknown as () => void)()
        expect(onError).toHaveBeenCalled()
        engine.terminate()
        expect(worker.terminate).toHaveBeenCalled()
    })
})
