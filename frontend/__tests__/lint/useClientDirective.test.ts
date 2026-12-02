/** @jest-environment node */
/**
 * The 'use client' directive check shared by the lint rule and the server-graph test (ADR 0001).
 * A linear scan, not a regex: the old pattern backtracked exponentially on comment-heavy input
 * (CodeQL js/redos).
 */
const { hasUseClientDirective } = require('../../eslint-rules/useClientDirective.cjs');

test.each([
    ["'use client'\nexport const a = 1", true],
    ['"use client";', true],
    ["\n\n  'use client'", true],
    ["// a comment\n'use client'", true],
    ["/* block\n comment */\n'use client'", true],
    ["/** doc */ // line\n/* again */ 'use client'", true],
])('directive found: %j', (source, expected) => {
    expect(hasUseClientDirective(source)).toBe(expected);
});

test.each([
    ["// No 'use client' here\nexport const a = 1", false],
    ["/* 'use client' */ export const a = 1", false],
    ["import x from 'y'\n'use client'", false],
    ["'use server'", false],
    ['', false],
    ['// only a comment', false],
    ["/* never closed 'use client'", false],
])('directive not found: %j', (source, expected) => {
    expect(hasUseClientDirective(source)).toBe(expected);
});

test('runs in linear time on input that made the old regex backtrack', () => {
    const hostile = '/*' + '*//*'.repeat(50_000);
    const started = Date.now();
    expect(hasUseClientDirective(hostile)).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
});

test('the lint rule and the server-graph test use this check', () => {
    const rule = require('../../eslint-rules/no-client-module-import.cjs');
    const { isClientModule } = require('../helpers/serverGraph');
    expect(rule.isClientSource).toBe(hasUseClientDirective);
    expect(isClientModule).toBe(hasUseClientDirective);
});
