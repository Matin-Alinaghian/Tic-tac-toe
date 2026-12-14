/**
 * Ludo (Mensch ärgere dich nicht) rules. Pure functions only.
 *
 * The board is the standard 15×15 cross. The shared track has 52 cells; each
 * colour has its own start cell and a 6-cell home lane. A piece has a
 * `progress` value:
 *   -1        in base
 *   0..51     on the shared track
 *   52..57    on its own home lane
 *   58        home (finished)
 */

export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export interface LudoColourInfo {
  name: string;
  hex: string;
  dark: string;
  light: string;
  start: number;
  lane: Array<[number, number]>;
  base: { row: number; col: number };
  slots: Array<[number, number]>;
}

export const HOME_PROGRESS = 58;

/** Shared 52-cell track, clockwise from the left arm. */
export const LUDO_TRACK: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0],
];

export const LUDO_COLOURS: Record<LudoColor, LudoColourInfo> = {
  red: {
    name: 'Red',
    hex: '#e2413f',
    dark: '#a02220',
    light: '#ff8b86',
    start: 0,
    lane: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
    base: { row: 1, col: 1 },
    slots: [[1, 1], [1, 4], [4, 1], [4, 4]],
  },
  green: {
    name: 'Green',
    hex: '#2f9e57',
    dark: '#1b6a38',
    light: '#7bd79a',
    start: 13,
    lane: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
    base: { row: 1, col: 9 },
    slots: [[1, 9], [1, 12], [4, 9], [4, 12]],
  },
  yellow: {
    name: 'Yellow',
    hex: '#e0a91b',
    dark: '#a2760a',
    light: '#ffd76a',
    start: 26,
    lane: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
    base: { row: 9, col: 9 },
    slots: [[9, 9], [9, 12], [12, 9], [12, 12]],
  },
  blue: {
    name: 'Blue',
    hex: '#2f6fd0',
    dark: '#1c4a94',
    light: '#7fb2ff',
    start: 39,
    lane: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
    base: { row: 9, col: 1 },
    slots: [[9, 1], [9, 4], [12, 1], [12, 4]],
  },
};

export const PLAYER_COLOURS: Record<number, LudoColor[]> = {
  2: ['red', 'yellow'],
  3: ['red', 'green', 'yellow'],
  4: ['red', 'green', 'yellow', 'blue'],
};

export interface LudoPlayer {
  color: LudoColor;
  /** Human seat or AI. */
  ai: boolean;
  /** progress of each of the four pieces. */
  pieces: number[];
}

export interface LudoState {
  players: LudoPlayer[];
  turn: number;
  dice: number | null;
  sixStreak: number;
  finished: LudoColor[];
  message: string | null;
  /** Piece moves made in this match, for history and XP. */
  moves: number;
}

export function createLudo(players: number, aiFrom = 0): LudoState {
  const colours = PLAYER_COLOURS[players] ?? PLAYER_COLOURS[4];
  return {
    players: colours.map((color, index) => ({
      color,
      ai: index >= aiFrom,
      pieces: [-1, -1, -1, -1],
    })),
    turn: 0,
    dice: null,
    sixStreak: 0,
    finished: [],
    message: null,
    moves: 0,
  };
}

export function rollDie(random: () => number = Math.random): number {
  return Math.floor(random() * 6) + 1;
}

/** Absolute track cell of a piece, or null when in base/home. */
export function pieceCell(color: LudoColor, progress: number): [number, number] | null {
  if (progress < 0 || progress >= HOME_PROGRESS) return null;
  if (progress <= 51) {
    const info = LUDO_COLOURS[color];
    return LUDO_TRACK[(info.start + progress) % LUDO_TRACK.length];
  }
  return LUDO_COLOURS[color].lane[progress - 52];
}

export function pieceTrackIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 51) return null;
  return (LUDO_COLOURS[color].start + progress) % LUDO_TRACK.length;
}

/** True when a piece of any colour stands on this colour's start square. */
export function startOccupied(state: LudoState, color: LudoColor): boolean {
  const start = LUDO_COLOURS[color].start;
  return state.players.some((player) =>
    player.pieces.some((progress) => pieceTrackIndex(player.color, progress) === start),
  );
}

export function canMovePiece(state: LudoState, playerIndex: number, piece: number): boolean {
  const player = state.players[playerIndex];
  const progress = player.pieces[piece];
  const dice = state.dice;
  if (dice === null) return false;
  if (progress === HOME_PROGRESS) return false;
  // A start square holds one piece. While it is taken, a six cannot bring
  // another piece out of the base.
  if (progress === -1) return dice === 6 && !startOccupied(state, player.color);
  return progress + dice <= HOME_PROGRESS;
}

export function legalPieces(state: LudoState, playerIndex = state.turn): number[] {
  const player = state.players[playerIndex];
  if (!player) return [];
  return player.pieces
    .map((_, piece) => piece)
    .filter((piece) => canMovePiece(state, playerIndex, piece));
}

/** Safe cells: the four coloured start squares. */
export function isSafeTrack(trackIndex: number): boolean {
  return Object.values(LUDO_COLOURS).some((info) => info.start === trackIndex);
}

/** Roll for the player on turn. Three sixes in a row end the turn. */
export function rollForTurn(
  state: LudoState,
  roll: number,
): { state: LudoState; autoPass: boolean } {
  if (state.dice !== null && state.dice !== undefined) return { state, autoPass: false };
  const sixStreak = roll === 6 ? state.sixStreak + 1 : 0;

  if (sixStreak >= 3) {
    const next = nextTurn({
      ...state,
      dice: null,
      sixStreak: 0,
      message: 'Three sixes — the turn passes.',
    });
    return { state: next, autoPass: true };
  }

  const rolled: LudoState = { ...state, dice: roll, sixStreak, message: null };
  return { state: rolled, autoPass: legalPieces(rolled).length === 0 };
}

/** Move one piece with the rolled dice. Returns the new state. */
export function movePiece(state: LudoState, piece: number): LudoState {
  const dice = state.dice;
  if (dice === null) return state;
  const playerIndex = state.turn;
  const player = state.players[playerIndex];
  if (!player || !canMovePiece(state, playerIndex, piece)) return state;

  const players = state.players.map((entry) => ({ ...entry, pieces: entry.pieces.slice() }));
  const current = players[playerIndex];
  let progress = current.pieces[piece];
  progress = progress === -1 ? 0 : progress + dice;
  current.pieces[piece] = progress;

  let captured = false;
  if (progress <= 51) {
    const targetIndex = pieceTrackIndex(player.color, progress);
    if (targetIndex !== null && !isSafeTrack(targetIndex)) {
      players.forEach((entry, index) => {
        if (index === playerIndex) return;
        entry.pieces = entry.pieces.map((other) => {
          const otherIndex = pieceTrackIndex(entry.color, other);
          if (otherIndex === targetIndex) {
            captured = true;
            return -1;
          }
          return other;
        });
      });
    }
  }

  const finishedPiece = progress === HOME_PROGRESS;
  let next: LudoState = {
    ...state,
    players,
    dice: null,
    moves: state.moves + 1,
    message: captured
      ? 'Captured! Roll again.'
      : finishedPiece
        ? 'Piece home! Roll again.'
        : null,
  };

  // Finish order.
  if (finishedPiece && !next.finished.includes(player.color)) {
    next = { ...next, finished: [...next.finished, player.color] };
  }

  // End when only one player still has pieces to bring home.
  const remaining = next.players.filter(
    (entry) => !next.finished.includes(entry.color),
  ).length;
  if (remaining <= 1) {
    const last = next.players.find((entry) => !next.finished.includes(entry.color));
    return {
      ...next,
      finished: last ? [...next.finished, last.color] : next.finished,
      dice: null,
      message: 'Match finished.',
    };
  }

  if (dice === 6 || captured || finishedPiece) {
    return {
      ...next,
      turn: playerIndex,
      sixStreak: dice === 6 ? state.sixStreak : 0,
      message: next.message,
    };
  }
  return nextTurn({ ...next, sixStreak: 0 });
}

export function nextTurn(state: LudoState): LudoState {
  const count = state.players.length;
  for (let step = 1; step <= count; step += 1) {
    const candidate = (state.turn + step) % count;
    if (!state.finished.includes(state.players[candidate].color)) {
      return { ...state, turn: candidate, dice: null, sixStreak: 0 };
    }
  }
  return { ...state, dice: null, sixStreak: 0 };
}

export function isFinished(state: LudoState): boolean {
  return state.finished.length >= state.players.length;
}

export function winnerOf(state: LudoState): LudoColor | null {
  return state.finished[0] ?? null;
}

/* ------------------------------------------------------------------- AI */

/** Pick a piece for the AI: finish, capture, leave base, then go furthest. */
export function chooseLudoPiece(state: LudoState, playerIndex = state.turn): number | null {
  const player = state.players[playerIndex];
  if (!player) return null;
  const options = legalPieces(state, playerIndex);
  if (options.length === 0) return null;

  let best = options[0];
  let bestScore = -Infinity;

  for (const piece of options) {
    const progress = player.pieces[piece];
    let score = progress;

    if (progress === -1) score = 8;
    const target = progress === -1 ? 0 : progress + (state.dice ?? 0);
    if (target === HOME_PROGRESS) score += 1_000;

    if (target <= 51) {
      const targetIndex = pieceTrackIndex(player.color, target);
      if (targetIndex !== null && !isSafeTrack(targetIndex)) {
        for (const [index, rival] of state.players.entries()) {
          if (index === playerIndex) continue;
          for (const other of rival.pieces) {
            if (pieceTrackIndex(rival.color, other) === targetIndex) score += 500;
          }
        }
      }
      if (targetIndex !== null && isSafeTrack(targetIndex)) score += 20;
    }
    if (score > bestScore) {
      bestScore = score;
      best = piece;
    }
  }

  return best;
}
