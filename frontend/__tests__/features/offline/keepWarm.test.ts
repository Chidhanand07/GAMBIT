/** The keep-warm timer of a MAVERICK game (ADR 0018): pings while visible, stops when hidden or stopped. */
import { KEEP_WARM_INTERVAL_MS, startKeepWarm, type VisibilitySource } from '@/features/offline/keepWarm'

class FakeDocument implements VisibilitySource {
    visibilityState: DocumentVisibilityState = 'visible'
    listeners = new Set<() => void>()
    addEventListener(_type: 'visibilitychange', listener: () => void) { this.listeners.add(listener) }
    removeEventListener(_type: 'visibilitychange', listener: () => void) { this.listeners.delete(listener) }
    set(state: DocumentVisibilityState) {
        this.visibilityState = state
        this.listeners.forEach((l) => l())
    }
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

test('pings every five minutes while the tab is visible', () => {
    const ping = jest.fn()
    const stop = startKeepWarm(ping, new FakeDocument())
    expect(KEEP_WARM_INTERVAL_MS).toBe(300_000)
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS - 1)
    expect(ping).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(ping).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS * 2)
    expect(ping).toHaveBeenCalledTimes(3)
    stop()
})

test('a hidden tab does not ping; visible again pings at once and resumes', () => {
    const ping = jest.fn()
    const doc = new FakeDocument()
    const stop = startKeepWarm(ping, doc)
    doc.set('hidden')
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS * 4)
    expect(ping).not.toHaveBeenCalled()
    doc.set('visible')
    expect(ping).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS)
    expect(ping).toHaveBeenCalledTimes(2)
    stop()
})

test('starting on a hidden tab waits for it to become visible', () => {
    const ping = jest.fn()
    const doc = new FakeDocument()
    doc.visibilityState = 'hidden'
    const stop = startKeepWarm(ping, doc)
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS * 2)
    expect(ping).not.toHaveBeenCalled()
    stop()
})

test('stop (game over, page left) ends the pings and the listener for good', () => {
    const ping = jest.fn()
    const doc = new FakeDocument()
    const stop = startKeepWarm(ping, doc)
    stop()
    expect(doc.listeners.size).toBe(0)
    doc.set('visible')
    jest.advanceTimersByTime(KEEP_WARM_INTERVAL_MS * 3)
    expect(ping).not.toHaveBeenCalled()
})
