import fs from 'node:fs';
import path from 'node:path';
// The same check the lint rule uses (a linear scan, ADR 0001).
const { hasUseClientDirective } = require('../../eslint-rules/useClientDirective.cjs');

// The Server Component side of the module graph (F-170). Next renders every module reached from an
// app/ file without crossing a 'use client' file on the server; a 'use client' module is a boundary
// whose exports are client references there: they can be rendered as elements, never called. Jest
// ignores the directive, so a server module calling a client hook (the landing's `usePieceSet()`
// 500) passes every ordinary render test. This walks the graph the way Next does.

export const FRONTEND_ROOT = path.resolve(__dirname, '..', '..');

const EXTENSIONS = ['.tsx', '.ts', '/index.tsx', '/index.ts'];
const IMPORT =
    /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

/** True when the file starts (after comments and blank lines) with the 'use client' directive. */
export const isClientModule: (source: string) => boolean = hasUseClientDirective;

/** `spec` imported from `from`, as an absolute file path, or null for packages. */
export function resolveImport(spec: string, from: string): string | null {
    let base: string;
    if (spec.startsWith('@/')) base = path.join(FRONTEND_ROOT, spec.slice(2));
    else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
    else return null;
    if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
    const hit = EXTENSIONS.map((ext) => base + ext).find((file) => fs.existsSync(file));
    return hit ?? null;
}

export interface ImportEdge {
    file: string;
    /** Local names bound by the import (`{ a as b }` gives b); empty for side-effect imports. */
    names: string[];
    typeOnly: boolean;
}

function boundNames(clause: string): string[] {
    const names: string[] = [];
    const braces = clause.match(/\{([^}]*)\}/);
    if (braces) {
        for (const part of braces[1].split(',')) {
            const item = part.trim().replace(/^type\s+/, '');
            if (!item || part.trim().startsWith('type ')) continue;
            names.push(
                item
                    .split(/\s+as\s+/)
                    .pop()!
                    .trim(),
            );
        }
    }
    const lead = clause
        .replace(/\{[^}]*\}/, '')
        .replace(/,/g, ' ')
        .trim();
    const star = lead.match(/\*\s+as\s+(\w+)/);
    if (star) names.push(star[1]);
    else if (/^\w+$/.test(lead)) names.push(lead);
    return names;
}

export function importsOf(file: string): ImportEdge[] {
    const source = fs.readFileSync(file, 'utf8');
    const edges: ImportEdge[] = [];
    for (const m of source.matchAll(IMPORT)) {
        const spec = m[3] ?? m[4];
        const target = resolveImport(spec, file);
        if (!target) continue;
        edges.push({ file: target, names: m[2] !== undefined ? boundNames(m[2]) : [], typeOnly: Boolean(m[1]) });
    }
    return edges;
}

/** A server module that calls something it may only render, or a React hook. */
export interface BoundaryViolation {
    file: string;
    call: string;
    reason: string;
}

const REACT_HOOK_CALL =
    /\b(use(?:State|Effect|LayoutEffect|Context|Reducer|Ref|Memo|Callback|Transition|Optimistic|ActionState|SyncExternalStore|Id|DeferredValue|ImperativeHandle|InsertionEffect))\s*\(/g;

function stripComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const IMPORT_STATEMENT = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*['"][^'"]+['"];?/g;
/** `name` as a literal inside a RegExp: every metacharacter (and the backslash) escaped. */
const escape = (name: string) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

/**
 * The client module's exports that `code` (a server module) uses as values. On the server a
 * client export is a reference: it may only be rendered (`<Name …>`). Calling it, reading it
 * (`PIECE_SETS.includes`) or passing it on as data gets the placeholder, not the value (ADR 0001).
 */
function clientValueUses(code: string, rel: string, edge: ImportEdge): BoundaryViolation[] {
    const client = path.relative(FRONTEND_ROOT, edge.file);
    const body = code.replace(IMPORT_STATEMENT, '\n');
    return edge.names
        .filter((name) => {
            const uses = body.match(new RegExp(`(?<![\\w.$])${escape(name)}(?![\\w$])`, 'g'))?.length ?? 0;
            const renders = body.match(new RegExp(`</?${escape(name)}(?![\\w$])`, 'g'))?.length ?? 0;
            return uses > renders;
        })
        .map((call) => ({ file: rel, call, reason: `uses an export of client module ${client} as a value` }));
}

/** Every module rendered on the server from `entries`, and what each one calls across the boundary. */
export function serverGraph(entries: string[]): { serverModules: string[]; violations: BoundaryViolation[] } {
    const seen = new Set<string>();
    const violations: BoundaryViolation[] = [];
    const queue = entries.filter((file) => !isClientModule(fs.readFileSync(file, 'utf8')));
    while (queue.length) {
        const file = queue.shift()!;
        if (seen.has(file)) continue;
        seen.add(file);
        const code = stripComments(fs.readFileSync(file, 'utf8'));
        const rel = path.relative(FRONTEND_ROOT, file);
        for (const m of code.matchAll(REACT_HOOK_CALL)) {
            violations.push({ file: rel, call: m[1], reason: 'React hook in a Server Component' });
        }
        for (const edge of importsOf(file)) {
            if (edge.typeOnly) continue;
            if (!isClientModule(fs.readFileSync(edge.file, 'utf8'))) {
                queue.push(edge.file);
                continue;
            }
            violations.push(...clientValueUses(code, rel, edge));
        }
    }
    return { serverModules: [...seen].map((f) => path.relative(FRONTEND_ROOT, f)).sort(), violations };
}

/** Every file under app/ (pages, layouts, metadata images, route handlers). */
export function appFiles(dir = path.join(FRONTEND_ROOT, 'app')): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return appFiles(full);
        return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
}
