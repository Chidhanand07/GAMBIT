/**
 * @jest-environment node
 */
import type { ReactElement } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { appFiles, FRONTEND_ROOT, isClientModule, importsOf, serverGraph } from '../helpers/serverGraph';

// Server Components may render client components but never call into a client module (F-170).
// The landing returned HTTP 500 in production because HeroBoard (server) rendered Piece, which
// called the client hook usePieceSet(): "Attempted to call usePieceSet() from the server".

describe('every server-rendered module under app/', () => {
    test('calls no React hook and no export of a client module', () => {
        expect(serverGraph(appFiles()).violations).toEqual([]);
    });

    test('the walk sees the landing tree (the check is not vacuous)', () => {
        const { serverModules } = serverGraph([path.join(FRONTEND_ROOT, 'app/page.tsx')]);
        expect(serverModules).toEqual(
            expect.arrayContaining([
                'app/page.tsx',
                'features/landing/components/HeroBoard.tsx',
                'components/chess/pieceArt.tsx',
            ]),
        );
        expect(serverModules).not.toContain('components/chess/pieceSets.tsx');
    });
});

/**
 * What a client module's exports are on the server: references React can render as elements but
 * that throw when called, as Next's Flight client references do.
 */
function clientReferences(file: string): Record<string, unknown> {
    const actual = jest.requireActual(file) as Record<string, unknown>;
    // The registry's React (after resetModules), the same copy react-dom/server renders with.
    const { memo } = jest.requireActual('react') as typeof import('react');
    const refs: Record<string, unknown> = { __esModule: true };
    for (const key of Object.keys(actual)) {
        refs[key] = memo(function ClientReference() {
            return null;
        });
    }
    return refs;
}

/** Mock, as client references, every client module the server side of `entry` imports. */
function mockClientBoundary(entry: string) {
    const { serverModules } = serverGraph([entry]);
    for (const rel of serverModules) {
        for (const edge of importsOf(path.join(FRONTEND_ROOT, rel))) {
            if (isClientModule(fs.readFileSync(edge.file, 'utf8')))
                jest.doMock(edge.file, () => clientReferences(edge.file));
        }
    }
}

describe('the home route "/" rendered as a Server Component', () => {
    const getViewer = jest.fn();

    beforeEach(() => {
        jest.resetModules();
        getViewer.mockReset();
        mockClientBoundary(path.join(FRONTEND_ROOT, 'app/page.tsx'));
        jest.doMock('@/lib/server/viewer', () => ({ getViewer: () => getViewer() }));
    });

    async function renderHome(): Promise<string> {
        const { renderToStaticMarkup } = await import('react-dom/server');
        const { default: Home } = (await import('@/app/page')) as { default: () => Promise<ReactElement> };
        return renderToStaticMarkup(await Home());
    }

    test.each([
        ['a guest', { status: 'guest' }],
        [
            'a signed-in viewer',
            {
                status: 'signed-in',
                profile: { id: 'u1', username: 'alice', display_name: null, avatar_url: null, rating_rapid: 1500 },
            },
        ],
        ['an unknown viewer (profile read failed)', { status: 'unknown' }],
    ])('renders the hero and the board for %s', async (_label, viewer) => {
        getViewer.mockResolvedValue(viewer);
        const html = await renderHome();
        expect(html).toContain('Chess,');
        expect(html).toContain('data-piece-set="gambit"');
        expect(html.match(/data-square=/g)).toHaveLength(64);
    });
});

describe('"/" renders when each landing dependency fails (F-173)', () => {
    beforeEach(() => {
        jest.resetModules();
        mockClientBoundary(path.join(FRONTEND_ROOT, 'app/page.tsx'));
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => jest.restoreAllMocks());

    async function renderHome(): Promise<string> {
        const { renderToStaticMarkup } = await import('react-dom/server');
        const { default: Home } = (await import('@/app/page')) as { default: () => Promise<ReactElement> };
        return renderToStaticMarkup(await Home());
    }

    const failures: [string, () => void][] = [
        [
            'the session check rejects (Supabase Auth / JWKS down)',
            () => {
                jest.doMock('@/lib/server/identity', () => ({
                    getVerifiedUserId: () => Promise.reject(new Error('fetch failed')),
                }));
            },
        ],
        [
            'the Supabase client cannot be created (env missing)',
            () => {
                jest.doMock('@/lib/server/identity', () => ({ getVerifiedUserId: async () => 'u1' }));
                jest.doMock('@/lib/server/supabase', () => ({
                    createUserClient: () => Promise.reject(new Error('NEXT_PUBLIC_SUPABASE_URL is not set')),
                }));
            },
        ],
        [
            'the profile query errors (missing table / RLS)',
            () => {
                jest.doMock('@/lib/server/identity', () => ({ getVerifiedUserId: async () => 'u1' }));
                const query = {
                    select: () => query,
                    eq: () => query,
                    maybeSingle: async () => ({ data: null, error: { message: 'relation does not exist' } }),
                };
                jest.doMock('@/lib/server/supabase', () => ({ createUserClient: async () => ({ from: () => query }) }));
            },
        ],
    ];

    test.each(failures)('%s: the page still renders with the hero and board', async (_label, fail) => {
        fail();
        const html = await renderHome();
        expect(html).toContain('Chess,');
        expect(html.match(/data-square=/g)).toHaveLength(64);
    });
});
