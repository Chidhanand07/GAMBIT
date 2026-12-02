// gambit/no-client-module-import (ADR 0001, NX-03): server code must not use a 'use client' module
// as anything but a component to render.
//
// On the server, every export of a 'use client' module is a client reference: React can render it
// as an element, but calling it or reading it gives a placeholder. Production broke twice on this:
// HeroBoard (server) rendered Piece, which called usePieceSet(); /api/settings read PIECE_SETS
// ("t.includes is not a function"). Two modes:
//   - server-only files (route handlers, lib/server, proxy): no value import of a client module;
//   - `renderOnly` (server components under app/): a client import may appear only as <Name>.
// Modules that are server code only because a server file imports them are checked by the
// import-graph test (__tests__/app/serverComponents.test.tsx); lint sees one file at a time.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const EXTENSIONS = ['', '.tsx', '.ts', '/index.tsx', '/index.ts'];
// A // comment runs to the end of its line: otherwise backtracking could stop inside a comment
// that merely mentions the directive ("No 'use client' here") and match it.
const DIRECTIVE = /^(?:\s*(?:\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/))*\s*['"]use client['"]/;
const clientFiles = new Map();

const isClientSource = (text) => DIRECTIVE.test(text);

function resolve(spec, fromFile, root) {
    let base;
    if (spec.startsWith('@/')) base = path.join(root, spec.slice(2));
    else if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
    else return null;
    for (const ext of EXTENSIONS) {
        const file = base + ext;
        if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
    return null;
}

function isClientFile(file) {
    if (!clientFiles.has(file)) clientFiles.set(file, isClientSource(fs.readFileSync(file, 'utf8')));
    return clientFiles.get(file);
}

const isRender = (identifier) => {
    const parent = identifier.parent;
    return (parent?.type === 'JSXOpeningElement' || parent?.type === 'JSXClosingElement') && parent.name === identifier;
};

module.exports = {
    meta: {
        type: 'problem',
        docs: { description: "Server code may only render a 'use client' module's exports (ADR 0001)" },
        schema: [
            {
                type: 'object',
                properties: { root: { type: 'string' }, renderOnly: { type: 'boolean' } },
                additionalProperties: false,
            },
        ],
        messages: {
            serverOnly:
                "'{{source}}' is a 'use client' module: server-only code gets client references from it, not values. Move the values to a plain module (ADR 0001).",
            valueUse:
                "'{{name}}' comes from the 'use client' module '{{source}}': a Server Component may only render it as <{{name}}>. Move non-component values to a plain module (ADR 0001).",
        },
    },
    create(context) {
        const { root = context.cwd, renderOnly = false } = context.options[0] ?? {};
        if (isClientSource(context.sourceCode.text)) return {};
        return {
            ImportDeclaration(node) {
                if (node.importKind === 'type') return;
                const source = node.source.value;
                const target = resolve(source, context.filename, root);
                if (!target || !isClientFile(target)) return;
                const values = node.specifiers.filter((s) => s.importKind !== 'type');
                if (!renderOnly) {
                    if (values.length > 0) context.report({ node, messageId: 'serverOnly', data: { source } });
                    return;
                }
                for (const specifier of values) {
                    for (const variable of context.sourceCode.getDeclaredVariables(specifier)) {
                        for (const ref of variable.references) {
                            if (isRender(ref.identifier)) continue;
                            context.report({ node: ref.identifier, messageId: 'valueUse', data: { name: variable.name, source } });
                        }
                    }
                }
            },
        };
    },
};

module.exports.isClientSource = isClientSource;
