import { describe, expect, it } from 'bun:test';
import {
  chooseLudoPiece,
  createLudo,
  HOME_PROGRESS,
  legalPieces,
  LUDO_COLOURS,
  LUDO_TRACK,
  movePiece,
  pieceCell,
  pieceTrackIndex,
  PLAYER_COLOURS,
  rollForTurn,
  winnerOf,
} from './ludo';

function stateWith(progress: number[][], players = progress.length, turn = 0) {
  const state = createLudo(players, 0);
  const colours = PLAYER_COLOURS[players];
  state.players = colours.map((color, index) => ({
    color,
    ai: false,
    pieces: progress[index] ?? [-1, -1, -1, -1],
  }));
  state.turn = turn;
  return state;
}

describe('ludo setup', () => {
  it('uses the standard colours for each player count', () => {
    expect(createLudo(2).players.map((p) => p.color)).toEqual(['red', 'yellow']);
    expect(createLudo(3).players.map((p) => p.color)).toEqual(['red', 'green', 'yellow']);
    expect(createLudo(4).players.map((p) => p.color)).toEqual([
      'red',
      'green',
      'yellow',
      'blue',
    ]);
    expect(createLudo(4).players.every((p) => p.pieces.length === 4)).toBe(true);
  });

  it('has a 52 cell track and six lane cells per colour', () => {
    expect(LUDO_TRACK).toHaveLength(52);
    expect(pieceCell('red', 52)).toEqual([7, 1]);
    expect(pieceCell('red', 57)).toEqual([7, 6]);
    expect(pieceCell('green', 52)).toEqual([1, 7]);
    expect(pieceCell('blue', 57)).toEqual([8, 7]);
    expect(pieceCell('red', -1)).toBeNull();
    expect(pieceCell('red', HOME_PROGRESS)).toBeNull();
  });
});

describe('ludo moves', () => {
  it('needs a six to leave the base', () => {
    const state = stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]]);
    expect(legalPieces({ ...state, dice: 5 })).toEqual([]);
    expect(legalPieces({ ...state, dice: 6 })).toEqual([0, 1, 2, 3]);
  });

  it('enters the board on the start square', () => {
    const state = { ...stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]]), dice: 6 };
    const next = movePiece(state, 0);
    expect(next.players[0].pieces[0]).toBe(0);
    expect(pieceTrackIndex('red', 0)).toBe(0);
    expect(next.turn).toBe(0);
    expect(next.sixStreak).toBe(0);
  });

  it('keeps one piece on a start square', () => {
    // A green piece (track 39) stands on red's start square (track 0).
    const blocked = stateWith(
      [[-1, -1, -1, -1], [39, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]],
      4,
    );
    blocked.dice = 6;
    expect(legalPieces(blocked)).toEqual([]);

    // Our own piece on the start square blocks it too; that piece can still
    // move forward with the six.
    const own = stateWith([[0, -1, -1, -1], [-1, -1, -1, -1]], 2);
    own.dice = 6;
    expect(legalPieces(own)).toEqual([0]);

    // A free start square lets a six bring a piece out.
    const free = stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]], 2);
    free.dice = 6;
    expect(legalPieces(free)).toEqual([0, 1, 2, 3]);
  });

  it('needs the exact roll to reach home', () => {
    const state = { ...stateWith([[57, -1, -1, -1], [-1, -1, -1, -1]]), dice: 2 };
    expect(legalPieces(state)).toEqual([]);
    const one = { ...state, dice: 1 };
    expect(legalPieces(one)).toEqual([0]);
    expect(movePiece(one, 0).players[0].pieces[0]).toBe(HOME_PROGRESS);
  });

  it('captures a rival on a normal track square', () => {
    const trackIndex = 5;
    const redProgress = (trackIndex - 0 + 52) % 52;
    const greenProgress = (trackIndex - LUDO_COLOURS.green.start + 52) % 52;
    const state = stateWith(
      [
        [redProgress, -1, -1, -1],
        [greenProgress, -1, -1, -1],
        [-1, -1, -1, -1],
        [-1, -1, -1, -1],
      ],
      4,
    );
    // Move red one step is not enough; place red one behind the target.
    state.players[0].pieces[0] = redProgress - 1;
    state.dice = 1;
    const next = movePiece(state, 0);
    expect(next.players[0].pieces[0]).toBe(redProgress);
    expect(next.players[1].pieces[0]).toBe(-1);
    expect(next.turn).toBe(0);
    expect(next.message).toContain('Captured');
  });

  it('does not capture on a start square', () => {
    const start = LUDO_COLOURS.green.start;
    const redProgress = start;
    const state = stateWith(
      [
        [redProgress - 1, -1, -1, -1],
        [0, -1, -1, -1],
        [-1, -1, -1, -1],
        [-1, -1, -1, -1],
      ],
      4,
    );
    state.dice = 1;
    const next = movePiece(state, 0);
    expect(next.players[1].pieces[0]).toBe(0);
  });

  it('passes the turn after a non six', () => {
    const state = { ...stateWith([[0, -1, -1, -1], [0, -1, -1, -1]]), dice: 3 };
    const next = movePiece(state, 0);
    expect(next.turn).toBe(1);
    expect(next.dice).toBeNull();
  });

  it('counts piece moves for the match history', () => {
    const state = { ...stateWith([[0, -1, -1, -1], [0, -1, -1, -1]]), dice: 3 };
    expect(state.moves).toBe(0);
    expect(movePiece(state, 0).moves).toBe(1);
  });

  it('gives another roll after a six', () => {
    const state = stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]]);
    const rolled = rollForTurn(state, 6);
    expect(rolled.state.dice).toBe(6);
    expect(rolled.autoPass).toBe(false);
    const moved = movePiece(rolled.state, 0);
    expect(moved.turn).toBe(0);
    expect(moved.sixStreak).toBe(1);
  });

  it('ends the turn after three sixes', () => {
    const state = stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]]);
    state.sixStreak = 2;
    const result = rollForTurn(state, 6);
    expect(result.autoPass).toBe(true);
    expect(result.state.dice).toBeNull();
    expect(result.state.turn).toBe(1);
    expect(result.state.message).toContain('Three sixes');
  });

  it('reports no move when every piece is blocked', () => {
    const state = stateWith([[HOME_PROGRESS, HOME_PROGRESS, HOME_PROGRESS, 57], [-1, -1, -1, -1]]);
    const rolled = rollForTurn(state, 5);
    expect(rolled.autoPass).toBe(true);
    expect(rolled.state.dice).toBe(5);
  });

  it('finishes the match and keeps the ranking', () => {
    const state = stateWith(
      [
        [HOME_PROGRESS, HOME_PROGRESS, HOME_PROGRESS, 57],
        [-1, -1, -1, -1],
      ],
      2,
    );
    state.dice = 1;
    const next = movePiece(state, 3);
    expect(next.finished).toEqual(['red', 'yellow']);
    expect(winnerOf(next)).toBe('red');
  });
});

describe('ludo AI', () => {
  it('prefers the piece that reaches home', () => {
    const state = stateWith([[10, 57, -1, -1], [-1, -1, -1, -1]]);
    state.dice = 1;
    expect(chooseLudoPiece(state)).toBe(1);
  });

  it('prefers a capture over a plain move', () => {
    const target = 20;
    const red = target;
    const green = (target - LUDO_COLOURS.green.start + 52) % 52;
    const state = stateWith(
      [
        [red - 1, 4, -1, -1],
        [green, -1, -1, -1],
        [-1, -1, -1, -1],
        [-1, -1, -1, -1],
      ],
      4,
    );
    state.dice = 1;
    expect(chooseLudoPiece(state)).toBe(0);
  });

  it('leaves the base when nothing better exists', () => {
    const state = stateWith([[-1, -1, -1, -1], [-1, -1, -1, -1]]);
    state.dice = 6;
    expect(chooseLudoPiece(state)).toBe(0);
  });
});
