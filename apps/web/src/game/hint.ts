/**
 * One "best move" helper for every offline board. It reuses the same search
 * the AI plays with, so a hint can never suggest an illegal move.
 */
import { chooseMove, chooseUltimateMove, type Difficulty } from './ai';
import { chooseOthelloMove } from './othello';
import { chooseConnect4Move } from './connect4';
import { rulesFor, type MatchMove, type Session } from './session';

export function bestMove(session: Session, difficulty: Difficulty = 'hard'): MatchMove | null {
  if (session.result.status !== 'playing') return null;

  if (session.kind === 'connect4') {
    const column = chooseConnect4Move(session.board, session.turn, difficulty);
    return column === null ? null : { index: column };
  }

  if (session.kind === 'othello') {
    const move = chooseOthelloMove(session.board, session.turn, difficulty);
    return move === null ? null : { index: move };
  }

  if (session.kind === 'classic') {
    const move = chooseMove(session.board, session.turn, rulesFor(session.boardType), {
      difficulty,
    });
    return move === null ? null : { index: move };
  }

  const move = chooseUltimateMove(
    {
      boards: session.boards,
      subResults: session.subs,
      activeBoard: session.active,
      turn: session.turn,
      moveCount: session.moves,
    },
    { difficulty },
  );
  return move ? { board: move.board, cell: move.cell } : null;
}
