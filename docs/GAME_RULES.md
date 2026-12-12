# Game rules

Two implementations must stay identical:
`apps/web/src/game/engine.ts` (+ `ultimate.ts`) and
`backend/app/games/engine.py` (+ `ultimate.py`).

## Classic 3×3

- 9 cells, marks `X` and `O`, `X` starts (configurable starter).
- Players alternate; a cell can hold one mark.
- 3 marks in a row (horizontal, vertical, diagonal) win.
- A full board with no line is a draw.
- No move is legal after the game ends.

## 4×4 and 5×5

Same rules with a bigger board:

| Board | Size | Win length | Winning lines |
| --- | --- | --- | --- |
| classic3 | 3×3 | 3 | 8 |
| classic4 | 4×4 | 4 | 10 |
| classic5 | 5×5 | 4 | 28 |

Win length is part of the rule set, so the AI searches the same lines the
server validates.

## Ultimate Tic-Tac-Toe

- Nine 3×3 sub-boards arranged in a 3×3 grid.
- The first move is free (any sub-board).
- Your move's **cell index** sends the rival to the sub-board with that index
  (cell 4 → centre board).
- If that sub-board is already won or drawn, the rival may play in any open
  sub-board.
- Winning a sub-board claims it for its winner; a full sub-board with no line is
  a draw and is closed.
- Taking three sub-boards in a line wins the match.
- The match is a draw when all nine sub-boards are closed without a meta line.

Implementation notes: `activeBoard` is the last played cell index; it is stored
on the server and recomputed on every move. Illegal routing is rejected with
`wrong_board` before the board changes.

## Turn clock

Optional per-match setting: 25 seconds per move. When the clock reaches zero,
the player to move forfeits. In AI mode the clock pauses while the AI thinks, so
the human is never punished for a slow opponent.

## Forfeit

- Online: leaving a live room, or staying disconnected past the grace window,
  awards the match to the rival (`result.forfeit = true`).
- Local: the clock is the only forfeit path.

## Not implemented

Series scoring, tournament brackets, daily puzzles. These are listed in
`docs/ROADMAP.md` and are not exposed in the UI.
