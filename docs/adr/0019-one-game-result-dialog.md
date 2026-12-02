# 0019. One result dialog for bot and online games, shown once per game end

- Status: accepted
- Date: 2026-12-03

## Context

When a game ended, only the status line in the controls card changed ("Timeout. You win!"). That
is easy to miss, and nothing showed the rating change or offered to analyze the game. Bot games
(`/offline`) and online games (`/game/[id]`) had no shared end-of-game UI.

## Decision

- **Model.** `features/game/utils/resultSummary.ts` is pure: it normalises the server's reason
  text (`adjudication.js` REASON) and chess.js endings into one `EndReason`, and builds the
  headline ("You won" / "<opponent> wins" / "Draw"), the reason, the rating change (rated games
  only) and the material lead.
- **One component.** `GameResultDialog` is built on the shared `components/ui/Dialog`, which now
  names itself with `aria-labelledby` and `aria-describedby` and rises in, except under
  `prefers-reduced-motion`. The focus trap, Esc to close and focus return were already there.
  Two thin adapters feed it: `LiveResultDialog` (socket `game_end` and `rating_updated`) and
  `OfflineResultDialog` (chess.js).
- **Once.** `useResultDialogOnce` records each game key in `localStorage`
  (`gambit:result-dialog-seen`, last 50 games). A refresh of a finished game shows the result in
  the controls card but does not reopen the dialog.
- **Who sees it.** Players only; spectators keep the status line.
- **Analyze game.** Online games open `/analysis?game=<id>`. Bot games are not stored, so they
  open the empty analysis board.

## Consequences

- The controls card keeps its Rematch / New game, so closing the dialog loses nothing.
- Tests that use those panel buttons after a game ends first close the dialog with Esc, as a
  player would.
- Bot-game analysis with the game loaded needs the analysis page to accept a PGN; not done here.
