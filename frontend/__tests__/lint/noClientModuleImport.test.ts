/**
 * @jest-environment node
 */
// eslint-rules/no-client-module-import.cjs (ADR 0001): server code may only render a 'use client'
// module's exports. Runs against the real modules (pieceSets.tsx is 'use client', pieceSetData.ts
// is not), so a regression in either the rule or the split shows up here.
import path from 'node:path';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';

const ROOT = path.resolve(__dirname, '..', '..');
const rule = require('../../eslint-rules/no-client-module-import.cjs');

const tester = new RuleTester({
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});
const route = path.join(ROOT, 'app/api/settings/route.ts');
const page = path.join(ROOT, 'app/example/page.tsx');
const serverOnly = [{ root: ROOT }];
const renderOnly = [{ root: ROOT, renderOnly: true }];

tester.run('no-client-module-import', rule, {
    valid: [
        { filename: route, options: serverOnly, code: "import { PIECE_SETS } from '@/components/chess/pieceSetData'; PIECE_SETS.includes('x');" },
        { filename: route, options: serverOnly, code: "import type { PieceSet } from '@/components/chess/pieceSetData';" },
        { filename: route, options: serverOnly, code: "import { type PieceSetProvider } from '@/components/chess/pieceSets';" },
        { filename: page, options: renderOnly, code: "import { PieceSetProvider } from '@/components/chess/pieceSets'; export default () => <PieceSetProvider value='gambit'>x</PieceSetProvider>;" },
        {
            filename: page,
            options: renderOnly,
            code: "'use client';\nimport { usePieceSet } from '@/components/chess/pieceSets'; export default () => usePieceSet();",
        },
    ],
    invalid: [
        {
            // The /api/settings crash: server-only code reading a value from a client module.
            filename: route,
            options: serverOnly,
            code: "import { PieceSetProvider } from '@/components/chess/pieceSets'; console.log(PieceSetProvider);",
            errors: [{ messageId: 'serverOnly' }],
        },
        {
            // The landing crash: a Server Component calling a client hook.
            filename: page,
            options: renderOnly,
            code: "import { usePieceSet } from '@/components/chess/pieceSets'; export default () => <p>{usePieceSet()}</p>;",
            errors: [{ messageId: 'valueUse' }],
        },
        {
            filename: page,
            options: renderOnly,
            code: "import { PieceSetProvider } from '@/components/chess/pieceSets'; export const P = PieceSetProvider;",
            errors: [{ messageId: 'valueUse' }],
        },
    ],
});
