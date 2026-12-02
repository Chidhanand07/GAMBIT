// features/auth/signOut.ts (ADR F-174): sign out everywhere, and always clear this browser.
import { signOutCompletely } from '@/features/auth/signOut';

const authWith = (...results: unknown[]) => {
    const signOut = jest.fn();
    for (const r of results) {
        if (r instanceof Error) signOut.mockRejectedValueOnce(r);
        else signOut.mockResolvedValueOnce(r);
    }
    return { signOut };
};

test('a successful global sign-out is the only call (every device, this one included)', async () => {
    const auth = authWith({ error: null });
    await signOutCompletely(auth);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(auth.signOut).toHaveBeenCalledWith();
});

test('global sign-out returns an error (offline): the local session is cleared anyway', async () => {
    const auth = authWith({ error: { message: 'Failed to fetch' } }, { error: null });
    await signOutCompletely(auth);
    expect(auth.signOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
});

test('global sign-out throws: the local session is cleared, and nothing is thrown', async () => {
    const auth = authWith(new Error('network'), new Error('storage blocked'));
    await expect(signOutCompletely(auth)).resolves.toBeUndefined();
    expect(auth.signOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
});
