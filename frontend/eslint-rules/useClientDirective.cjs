// Does a module start with the 'use client' directive (after blank lines and comments)?
// Shared by eslint-rules/no-client-module-import.cjs and __tests__/helpers/serverGraph.ts (ADR 0001).
//
// A linear scan rather than a regex: the previous pattern
// /^(?:\s*(?:\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/))*\s*['"]use client['"]/ could backtrack
// exponentially on input like '/*' + '*//*' repeated (CodeQL js/redos).
'use strict';

const DIRECTIVE = /^['"]use client['"]/;

/** @param {string} source */
function hasUseClientDirective(source) {
    let i = 0;
    while (i < source.length) {
        if (/\s/.test(source[i])) {
            i += 1;
        } else if (source.startsWith('//', i)) {
            const end = source.indexOf('\n', i);
            if (end === -1) return false;
            i = end + 1;
        } else if (source.startsWith('/*', i)) {
            const end = source.indexOf('*/', i + 2);
            if (end === -1) return false;
            i = end + 2;
        } else {
            return DIRECTIVE.test(source.slice(i, i + 12));
        }
    }
    return false;
}

module.exports = { hasUseClientDirective };
