# Offline AI

`apps/web/src/game/ai.ts`. Runs fully in the browser; no network, no model files.

## Levels

| Level | Strategy |
| --- | --- |
| Easy | Random legal move (35% chance to take an immediate win) |
| Medium | Win now → block now → positional heuristic (centre weight + open lines) |
| Hard | Full minimax with alpha-beta, depth = board size on 3×3 |
| Expert | Alpha-beta with move ordering; same perfect play, deeper search on bigger boards |

Hard and Expert never lose on 3×3: both search the whole game tree, and the
scoring prefers a win sooner and a loss later (`10000 + depth`).

## Search details

- `minimax(board, depth, turn, me, alpha, beta, budget)` mutates a scratch array
  and restores it after each branch — no allocation per node.
- Terminal scores: win `+10000 + depth`, loss `-10000 - depth`, draw `0`.
- On larger boards the evaluation falls back to `positionScore`:
  centre distance weights plus open-line pressure (±40 for a line at 3/4).
- Expert reorders moves (immediate win, immediate block, centre) so alpha-beta
  prunes earlier.
- Node budget on 4×4 and 5×5 (150k) keeps the move under ~100 ms on a laptop.

## Ultimate

- Takes a sub-board win if available, then blocks a rival's sub-board win.
- Hard/Expert run a depth-3/4 alpha-beta over legal moves with a heuristic that
  scores meta-lines (12 per own sub-board) and local material.
- Easy picks a random legal move; Medium picks the best heuristic move.

## Clock and responsiveness

The AI runs on the main thread after a 380–700 ms "thinking" delay. On 3×3 the
search is trivial; on 5×5 the node cap bounds it. A Web Worker is the next step
if larger boards appear (see `docs/ROADMAP.md`).

## Tests

`apps/web/src/game/ai.test.ts`:

- 60 games per strong level, alternating who starts, against an opponent that
  takes wins and blocks; the AI must never lose.
- Explicit win-taking and blocking checks.
- Legal-move checks on 4×4, 5×5 and Ultimate.
- No move on a finished board.

Run: `cd apps/web && bun test src/game`.
