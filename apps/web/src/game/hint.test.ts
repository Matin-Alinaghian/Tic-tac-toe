import { describe, expect, test } from 'bun:test';
import { bestMove } from './hint';
import { applyOthelloMove, legalMoves } from './othello';
import { createSession, playMove, type BoardType, type Session } from './session';

function assertLegal(session: Session, move: { index?: number; board?: number; cell?: number }) {
  const played = playMove(session, move);
  expect(played.ok).toBe(true);
}

describe('best move hints', () => {
  test('an Othello hint is a legal capturing move', () => {
    const session = createSession('othello');
    const hint = bestMove(session);
    expect(hint).not.toBeNull();
    const index = hint?.index as number;
    expect(legalMoves(session.board, 'X')).toContain(index);
    expect(applyOthelloMove(session.board, index, 'X')).not.toBeNull();
    assertLegal(session, hint!);
  });

  test('a hint follows the turn after a move', () => {
    const session = createSession('othello');
    const first = bestMove(session)!;
    const played = playMove(session, first);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const hint = bestMove(played.session);
    expect(hint).not.toBeNull();
    assertLegal(played.session, hint!);
  });

  test('a Connect Four hint is a valid column', () => {
    const session = createSession('connect4');
    const hint = bestMove(session);
    expect(hint).not.toBeNull();
    expect(hint?.index).toBeGreaterThanOrEqual(0);
    expect(hint?.index).toBeLessThan(7);
    assertLegal(session, hint!);
  });

  test('classic boards get a legal hint at every size', () => {
    for (const boardType of ['classic3', 'classic4', 'classic5'] as BoardType[]) {
      const hint = bestMove(createSession(boardType));
      expect(hint).not.toBeNull();
      expect(playMove(createSession(boardType), hint!).ok).toBe(true);
    }
  });

  test('Ultimate hints follow the active sub-board', () => {
    const session = createSession('ultimate');
    const first = bestMove(session)!;
    expect(first).not.toBeNull();
    const played = playMove(session, first);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const second = bestMove(played.session);
    expect(second).not.toBeNull();
    assertLegal(played.session, second!);
  });

  test('no hint after the game ends', () => {
    let session = createSession('classic3');
    const moves = [0, 3, 1, 4, 2];
    for (const index of moves) {
      const played = playMove(session, { index });
      expect(played.ok).toBe(true);
      if (played.ok) session = played.session;
    }
    expect(session.result.status).toBe('won');
    expect(bestMove(session)).toBeNull();
  });
});
