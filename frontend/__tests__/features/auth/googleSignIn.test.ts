// features/auth/googleSignIn.ts (ADR F-174): the one Google OAuth call, used by /login and /signup.
const signInWithOAuth = jest.fn();
jest.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { signInWithOAuth } }) }));

import { GOOGLE_SIGN_IN_FAILED, startGoogleSignIn } from '@/features/auth/googleSignIn';

beforeEach(() => signInWithOAuth.mockReset());

test('asks Google for the account chooser and keeps the /auth/callback redirect', async () => {
    signInWithOAuth.mockResolvedValue({ error: null });
    const onError = jest.fn();
    await startGoogleSignIn(onError);
    expect(signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: { prompt: 'select_account' },
        },
    });
    expect(onError).not.toHaveBeenCalled();
});

test('an error or a throw reports the shared message', async () => {
    const onError = jest.fn();
    signInWithOAuth.mockResolvedValueOnce({ error: { message: 'no' } });
    await startGoogleSignIn(onError);
    signInWithOAuth.mockRejectedValueOnce(new Error('boom'));
    await startGoogleSignIn(onError);
    expect(onError.mock.calls).toEqual([[GOOGLE_SIGN_IN_FAILED], [GOOGLE_SIGN_IN_FAILED]]);
});
