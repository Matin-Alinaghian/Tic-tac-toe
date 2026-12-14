/**
 * Per-game look. A game may keep its own theme and piece sets; anything it does
 * not set follows the main settings.
 */
import { useSettings } from '../store/settings';
import type { PieceSetId } from './pieces';
import type { ThemeId } from './themes';

export interface ResolvedLook {
  theme: ThemeId;
  pieceSet: PieceSetId;
  opponentPieceSet: PieceSetId;
  /** True when this game has at least one look of its own. */
  custom: boolean;
}

/** The game a URL belongs to; null on pages that are not a game. */
export function gameIdFromPath(pathname: string, search: string): string | null {
  if (pathname === '/ludo') return 'ludo';
  if (pathname.startsWith('/play') || pathname.startsWith('/online')) {
    return new URLSearchParams(search).get('board');
  }
  if (pathname.startsWith('/games/')) {
    const id = pathname.split('/')[2];
    return id && id !== 'manage' ? id : null;
  }
  if (pathname === '/daily') return 'classic3';
  return null;
}

export function useGameLook(gameId?: string | null): ResolvedLook {
  const look = useSettings((s) => (gameId ? s.gameLooks[gameId] : undefined));
  const theme = useSettings((s) => s.theme);
  const pieceSet = useSettings((s) => s.pieceSet);
  const opponentPieceSet = useSettings((s) => s.opponentPieceSet);
  return {
    theme: look?.theme ?? theme,
    pieceSet: look?.pieceSet ?? pieceSet,
    opponentPieceSet: look?.opponentPieceSet ?? opponentPieceSet,
    custom: Boolean(look?.theme || look?.pieceSet || look?.opponentPieceSet),
  };
}
