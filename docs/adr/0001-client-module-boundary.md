# 0001. Plain data stays out of `'use client'` modules, and a lint rule guards the boundary

- Status: accepted
- Date: 2026-12-03
- PR: fix/landing-500 (#60)

## Context

Production had two 500s with one cause: server code read an export of a `'use client'` module.

- **`/`**: `HeroBoard` (a server component) rendered `Piece`, which called `usePieceSet()`. When
  the server graph imports a `'use client'` module, every export becomes a client reference. A
  client reference can be *rendered* as an element, but calling or reading it throws.
- **`/api/settings`**: `features/settings/model.ts` read `PIECE_SETS` and `DEFAULT_PIECE_SET`
  from `components/chess/pieceSets.tsx` (`'use client'`). In the server graph (reached through
  `lib/server/preferences`), they were client references, so `parseSettings` threw.

Jest ignores the directive, so unit tests passed.

## Decision

1. **Split data from the provider.** `components/chess/pieceSetData.ts` has no directive and holds
   the `PieceSet` type, `PIECE_SETS`, `PIECE_SET_LABELS` and `DEFAULT_PIECE_SET`.
   `pieceSets.tsx` keeps only the context, `PieceSetProvider` and `usePieceSet`. Server-reachable
   modules (`pieceArt.tsx`, `features/settings/model.ts`, `features/settings/rows.ts`) import the
   data file. `PieceArt` is a hook-free renderer that takes `set` as a prop; `Piece` is the client
   wrapper that reads the context.
2. **Lint guard.** `eslint-rules/no-client-module-import.cjs` (`gambit/no-client-module-import`):
   - In server-only files (`lib/server/**`, `app/api/**`, `proxy.ts`), any value import from a
     `'use client'` module is an error.
   - In server components (`app/**/*.tsx` without the directive, `renderOnly` mode), an import from
     a client module may only be used as a JSX element name. Calling it, reading it, or passing it
     as a value is an error.
   - Type-only imports are allowed.
3. **Test guard.** `__tests__/helpers/serverGraph.ts` walks the import graph from every server
   entry point, runs the same value-use check, and renders `/` with client exports replaced by
   non-callable references (as Flight does). `__tests__/lint/noClientModuleImport.test.ts`
   pins the rule with `RuleTester`.

## Alternatives rejected

- **`import 'server-only'` / `'client-only'` markers.** These fail the build when the wrong
  graph imports a module. They do not catch a server file reading a constant from a client
  module, which is the bug here.
- **dependency-cruiser.** The frontend does not run it, and it cannot see the `'use client'`
  directive or tell a JSX render from a call.

## Consequences

- Any new constant that server code needs belongs in a plain module. The rule says so at lint
  time, with the import named.
- The rule resolves only `@/` and relative imports. Package imports are not checked.
