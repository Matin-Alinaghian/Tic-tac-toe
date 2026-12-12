import { AnimatePresence, motion } from 'framer-motion';
import { useMemo } from 'react';
import { clsx } from 'clsx';
import { Glyph, type PieceSetId } from './pieces';
import type { MatchMove, Session } from '../game/session';
import type { Player } from '../game/engine';

interface BoardProps {
  session: Session;
  myMark: Player;
  myPieces: PieceSetId;
  rivalPieces: PieceSetId;
  customMarks: { X: string; O: string };
  reduced: boolean;
  interactive: boolean;
  onPlay: (move: MatchMove) => void;
  canPlay: (move: MatchMove) => boolean;
  lastMove?: MatchMove | null;
}

function colorOf(mark: Player): string {
  return mark === 'X' ? 'var(--markX)' : 'var(--markO)';
}

function lineGeometry(line: number[], size: number) {
  const first = line[0];
  const last = line[line.length - 1];
  const centre = (index: number) => ({
    x: ((index % size) + 0.5) * (100 / size),
    y: (Math.floor(index / size) + 0.5) * (100 / size),
  });
  const a = centre(first);
  const b = centre(last);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

function MarkCell({
  mark,
  mine,
  set,
  custom,
  reduced,
  winning,
  last,
}: {
  mark: Player;
  mine: boolean;
  set: PieceSetId;
  custom: { X: string; O: string };
  reduced: boolean;
  winning: boolean;
  last: boolean;
}) {
  return (
    <motion.span
      initial={reduced ? false : { scale: 0.55, opacity: 0, rotate: mark === 'X' ? -12 : 12 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24, mass: 0.6 }}
      className="pointer-events-none relative grid h-full w-full place-items-center"
      style={{
        filter: winning
          ? `drop-shadow(0 0 12px ${colorOf(mark)})`
          : last
            ? `drop-shadow(0 0 7px color-mix(in srgb, ${colorOf(mark)} 45%, transparent))`
            : undefined,
      }}
      data-mine={mine}
    >
      <Glyph mark={mark} set={set} color={colorOf(mark)} custom={custom} size="100%" />
    </motion.span>
  );
}

export function Board({
  session,
  myMark,
  myPieces,
  rivalPieces,
  customMarks,
  reduced,
  interactive,
  onPlay,
  canPlay,
  lastMove,
}: BoardProps) {
  const size = session.kind === 'classic' ? Math.round(Math.sqrt(session.board.length)) : 3;
  const winLine = session.result.line;
  const winSet = useMemo(() => new Set(winLine ?? []), [winLine]);

  const pieceSetFor = (mark: Player) => (mark === myMark ? myPieces : rivalPieces);

  const cellClass =
    'relative grid place-items-center rounded-[calc(var(--radius)*0.75)] transition-colors duration-150';

  const cellStyle = (dimmed: boolean, active: boolean) => ({
    background: dimmed
      ? 'color-mix(in srgb, var(--cell) 55%, transparent)'
      : active
        ? 'var(--cellHover)'
        : 'var(--cell)',
    borderWidth: 1,
    borderStyle: 'solid' as const,
    borderColor: active
      ? 'color-mix(in srgb, var(--accent) 45%, var(--border))'
      : 'var(--border)',
  });

  if (session.kind === 'classic') {
    return (
      <div className="relative w-full">
        <div
          className="grid gap-2 sm:gap-2.5"
          style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
          role="grid"
          aria-label={`${size} by ${size} board`}
        >
          {session.board.map((cell, index) => {
            const move: MatchMove = { index };
            const allowed = interactive && canPlay(move);
            const isLast = lastMove?.index === index;
            const winning = winSet.has(index);
            return (
              <motion.button
                key={index}
                type="button"
                role="gridcell"
                aria-label={`Row ${Math.floor(index / size) + 1}, column ${(index % size) + 1}${
                  cell ? `, ${cell}` : ', empty'
                }`}
                aria-disabled={!allowed}
                disabled={!allowed && cell !== null}
                onClick={() => allowed && onPlay(move)}
                whileHover={allowed && !reduced ? { scale: 1.02 } : undefined}
                whileTap={allowed && !reduced ? { scale: 0.97 } : undefined}
                animate={
                  winning && !reduced
                    ? {
                        boxShadow: `0 0 0 2px ${colorOf(session.result.winner ?? 'X')}, 0 0 26px -4px ${colorOf(
                          session.result.winner ?? 'X',
                        )}`,
                      }
                    : { boxShadow: '0 0 0 0px transparent' }
                }
                className={clsx(cellClass, 'aspect-square p-[14%]', allowed && 'cursor-pointer')}
                style={cellStyle(session.result.status !== 'playing' && !winning, allowed)}
              >
                <AnimatePresence>
                  {cell && (
                    <MarkCell
                      key={`${index}-${cell}`}
                      mark={cell}
                      mine={cell === myMark}
                      set={pieceSetFor(cell)}
                      custom={customMarks}
                      reduced={reduced}
                      winning={winning}
                      last={Boolean(isLast)}
                    />
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>

        {winLine && winLine.length > 1 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
          >
            <line
              {...lineGeometry(winLine, size)}
              pathLength={1}
              fill="none"
              stroke={colorOf(session.result.winner ?? 'X')}
              strokeWidth={2.4}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              strokeDasharray={1}
              style={{
                strokeDashoffset: 0,
                filter: 'drop-shadow(0 0 6px currentColor)',
                animation: reduced ? undefined : 'tta-draw 0.6s ease forwards',
              }}
            />
          </svg>
        )}
      </div>
    );
  }

  // Ultimate: nine sub-boards.
  const activeBoards = new Set<number>();
  if (session.result.status === 'playing') {
    if (session.active !== null && session.subs[session.active] === 'playing') {
      activeBoards.add(session.active);
    } else {
      session.subs.forEach((sub, index) => {
        if (sub === 'playing') activeBoards.add(index);
      });
    }
  }

  return (
    <div className="grid w-full grid-cols-3 gap-1.5 sm:gap-2.5">
      {session.boards.map((subBoard, boardIndex) => {
        const finished = session.subs[boardIndex] !== 'playing';
        const isActive = activeBoards.has(boardIndex);
        const wonBy = session.subs[boardIndex];
        const inWinningTrio = session.result.boardsLine?.includes(boardIndex);

        return (
          <div
            key={boardIndex}
            className="relative rounded-[calc(var(--radius)*0.8)] p-1 transition-all duration-200"
            style={{
              background: finished ? 'color-mix(in srgb, var(--panel2) 70%, transparent)' : 'var(--panel)',
              border: `1px solid ${
                inWinningTrio
                  ? 'var(--win)'
                  : isActive
                    ? 'color-mix(in srgb, var(--accent) 60%, var(--border))'
                    : 'var(--border)'
              }`,
              boxShadow: isActive ? '0 0 22px -12px var(--accent)' : undefined,
            }}
          >
            <div className="grid grid-cols-3 gap-[3px]">
              {subBoard.map((cell, cellIndex) => {
                const move: MatchMove = { board: boardIndex, cell: cellIndex };
                const allowed = interactive && isActive && canPlay(move);
                return (
                  <motion.button
                    key={cellIndex}
                    type="button"
                    aria-label={`Board ${boardIndex + 1}, cell ${cellIndex + 1}${
                      cell ? `, ${cell}` : ', empty'
                    }`}
                    disabled={!allowed && cell !== null}
                    onClick={() => allowed && onPlay(move)}
                    whileTap={allowed && !reduced ? { scale: 0.92 } : undefined}
                    className="relative grid aspect-square place-items-center rounded-[4px] p-[16%]"
                    style={{
                      background: allowed ? 'var(--cellHover)' : 'var(--cell)',
                      opacity: finished ? 0.35 : 1,
                    }}
                  >
                    {cell && (
                      <Glyph
                        mark={cell}
                        set={pieceSetFor(cell)}
                        color={colorOf(cell)}
                        custom={customMarks}
                        size="100%"
                      />
                    )}
                  </motion.button>
                );
              })}
            </div>

            {finished && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                {wonBy === 'draw' ? (
                  <span
                    className="rounded px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-widest"
                    style={{ background: 'var(--panel2)', color: 'var(--textDim)' }}
                  >
                    draw
                  </span>
                ) : (
                  <span className="grid h-[58%] w-[58%] place-items-center opacity-85">
                    <Glyph
                      mark={wonBy as Player}
                      set={pieceSetFor(wonBy as Player)}
                      color={colorOf(wonBy as Player)}
                      custom={customMarks}
                      size="100%"
                    />
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
