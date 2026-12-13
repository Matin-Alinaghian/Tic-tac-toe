import type { BoardType } from './session';

export interface GameInfo {
  id: string;
  title: string;
  body: string;
  icon: string;
  tag: string;
  /** Arena board id, when the game runs on the shared board page. */
  board?: BoardType;
  /** Ludo has its own page and setup. */
  special?: 'ludo';
  online: boolean;
}

export const GAME_CATALOG: GameInfo[] = [
  {
    id: 'classic3',
    title: 'Classic 3×3',
    body: 'Three in a row on the small board. The quick match.',
    icon: 'grid',
    tag: '3×3',
    board: 'classic3',
    online: true,
  },
  {
    id: 'classic4',
    title: 'Arena 4×4',
    body: 'Four in a row. More space, more traps.',
    icon: 'grid',
    tag: '4×4',
    board: 'classic4',
    online: true,
  },
  {
    id: 'classic5',
    title: 'Arena 5×5',
    body: 'Four in a row on a wide board. Long plans win.',
    icon: 'grid',
    tag: '5×5',
    board: 'classic5',
    online: true,
  },
  {
    id: 'ultimate',
    title: 'Ultimate',
    body: 'Nine small boards. Win them to win the big one.',
    icon: 'layers',
    tag: '9 boards',
    board: 'ultimate',
    online: true,
  },
  {
    id: 'othello',
    title: 'Othello',
    body: 'Trap discs and flip them. Most discs at the end wins.',
    icon: 'star',
    tag: '8×8',
    board: 'othello',
    online: true,
  },
  {
    id: 'connect4',
    title: 'Connect Four',
    body: 'Drop a disc and line up four. The centre is gold.',
    icon: 'bolt',
    tag: '7×6',
    board: 'connect4',
    online: true,
  },
  {
    id: 'ludo',
    title: 'Ludo',
    body: 'Roll the dice and race four pieces home. Send rivals back to base.',
    icon: 'dice',
    tag: '2–4',
    special: 'ludo',
    online: false,
  },
];

export function gameHref(game: GameInfo): string {
  return `/games/${game.id}`;
}

/** Catalog in the player's saved order, with games they turned off removed. */
export function orderedGames(order: string[], hidden: string[]): GameInfo[] {
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? order.length + GAME_CATALOG.findIndex((game) => game.id === id) : index;
  };
  return GAME_CATALOG.filter((game) => !hidden.includes(game.id)).sort(
    (a, b) => rank(a.id) - rank(b.id),
  );
}

/** Every game in display order, including the hidden ones (for Manage). */
export function allGamesInOrder(order: string[]): GameInfo[] {
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? order.length + GAME_CATALOG.findIndex((game) => game.id === id) : index;
  };
  return [...GAME_CATALOG].sort((a, b) => rank(a.id) - rank(b.id));
}
