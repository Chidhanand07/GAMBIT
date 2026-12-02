/**
 * features/auth/signOut.ts (ADR 0006): the browser signs out first, then the server clears its
 * cookies; neither failure stops the sign-out.
 */
import { SERVER_SIGN_OUT_PATH, clearServerSession, signOutEverywhere } from '@/features/auth/signOut'

test('browser sign-out, then the server route', async () => {
    const order: string[] = []
    const auth = { signOut: jest.fn(async () => { order.push('browser'); return { error: null } }) }
    const fetchFn = jest.fn(async () => { order.push('server'); return new Response(null, { status: 204 }) })
    await signOutEverywhere(auth as never, fetchFn as never)
    expect(order).toEqual(['browser', 'server'])
    expect(fetchFn).toHaveBeenCalledWith(SERVER_SIGN_OUT_PATH, { method: 'POST', credentials: 'same-origin' })
})

test('an unreachable server route never throws', async () => {
    await expect(clearServerSession(jest.fn(async () => { throw new TypeError('Failed to fetch') }) as never)).resolves.toBeUndefined()
})
