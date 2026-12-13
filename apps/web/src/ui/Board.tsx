import { AnimatePresence, motion } from 'framer-motion';
import { useMemo } from 'react';
import { clsx } from 'clsx';
import { Disc, Glyph, type PieceSetId } from './pieces';
import type { MatchMove, Session } from '../game/session';
import type { Player } from '../game/engine';
import { legalMoves } from '../game/othello';
import { CONNECT_COLS, dropRow } from '../game/connect4';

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
  /** Optional suggested move, highlighted for the player. */
  hintMove?: MatchMove | null;
}

function colorOf(mark: Player): string {
  return mark === 'X' ? 'var(--markX)' : 'var(--markO)';
}

/** Othello keeps its own standard colours: black and white discs on a wooden
 * brown board, whatever theme the page uses. */
const OTHELLO_DISC: Record<Player, string> = { X: '#15120f', O: '#f6f0e2' };
const OTHELLO_CELL = '#7a5333';
const OTHELLO_CELL_ACTIVE = '#93663f';
const OTHELLO_MARK = '#f0d59a';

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
  hintMove,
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

  if (session.kind === 'connect4') {
    const winSet = new Set(session.result.line ?? []);
    const hintColumn = hintMove?.index;
    const hintRow = hintColumn === undefined ? -1 : dropRow(session.board, hintColumn);

    return (
      <div className="relative w-full">
        <div
          className="grid grid-cols-7 gap-1 rounded-[calc(var(--radius)*0.75)] p-1.5 sm:gap-1.5 sm:p-2.5"
          style={{
            background: 'linear-gradient(180deg, #1f58aa, #143c78)',
            border: '1px solid #0d2a55',
            boxShadow: 'inset 0 0 30px rgba(0, 0, 0, 0.4)',
          }}
          role="grid"
          aria-label="Connect Four 7 by 6 board"
        >
          {session.board.map((cell, index) => {
            const row = Math.floor(index / CONNECT_COLS);
            const column = index % CONNECT_COLS;
            const allowed = interactive && cell === null && canPlay({ index: column });
            const hinted = column === hintColumn && row === hintRow;
            const isLast = lastMove?.index === index;
            const winning = winSet.has(index);
            const name = cell === 'X' ? 'red' : cell === 'O' ? 'yellow' : 'empty';
            return (
              <motion.button
                key={index}
                type="button"
                role="gridcell"
                aria-label={`Row ${row + 1}, column ${column + 1}, ${name}`}
                aria-disabled={!allowed}
                disabled={!allowed && cell !== null}
                onClick={() => allowed && onPlay({ index: column })}
                whileTap={allowed && !reduced ? { scale: 0.94 } : undefined}
                className="relative grid aspect-square place-items-center rounded-full"
                style={{ cursor: allowed ? 'pointer' : undefined }}
              >
                <span
                  className="pointer-events-none absolute inset-[5%] rounded-full"
                  style={{
                    background: cell ? 'transparent' : 'rgba(7, 26, 54, 0.55)',
                    boxShadow: cell
                      ? 'inset 0 2px 5px rgba(0, 0, 0, 0.45)'
                      : 'inset 0 4px 8px rgba(0, 0, 0, 0.65)',
                    border: allowed ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid transparent',
                  }}
                />
                {cell && (
                  <motion.span
                    key={`${index}-${cell}`}
                    initial={reduced ? false : { y: -180, opacity: 0.6, scale: 0.92 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 430, damping: 28, mass: 0.8 }}
                    className="pointer-events-none relative block h-[84%] w-[84%]"
                  >
                    <Disc
                      mark={cell}
                      set={pieceSetFor(cell)}
                      color={cell === 'X' ? '#e2413f' : '#f4c430'}
                      custom={customMarks}
                    />
                  </motion.span>
                )}
                {hinted && (
                  <span
                    className="pointer-events-none absolute inset-[8%] rounded-full"
                    style={{ boxShadow: '0 0 0 3px #ffd166, 0 0 16px -2px #ffd166' }}
                  />
                )}
                {winning && (
                  <span
                    className="pointer-events-none absolute inset-[4%] rounded-full"
                    style={{ boxShadow: '0 0 0 3px #ffffff, 0 0 20px 2px #ffd166' }}
                  />
                )}
                {isLast && !winning && (
                  <span
                    className="pointer-events-none absolute inset-[7%] rounded-full"
                    style={{ boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.45)' }}
                  />
                )}
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  }

  if (session.kind === 'othello') {
    const legal = new Set<number>();
    if (interactive && session.result.status === 'playing') {
      for (const index of legalMoves(session.board, session.turn)) {
        if (canPlay({ index })) legal.add(index);
      }
    }

    return (
      <div className="relative w-full">
        <div
          className="grid grid-cols-8 gap-[2px] rounded-[calc(var(--radius)*0.75)] p-1 sm:gap-[3px] sm:p-2"
          style={{
            background: 'linear-gradient(145deg, #4b2f18, #2e1c0d)',
            border: '1px solid #2a190b',
            boxShadow: 'inset 0 0 26px rgba(0, 0, 0, 0.55)',
          }}
          role="grid"
          aria-label="Othello 8 by 8 board"
        >
          {session.board.map((cell, index) => {
            const allowed = legal.has(index);
            const isLast = lastMove?.index === index;
            const hinted = hintMove?.index === index;
            const name = cell === 'X' ? 'black' : cell === 'O' ? 'white' : 'empty';
            return (
              <motion.button
                key={index}
                type="button"
                role="gridcell"
                aria-label={`Row ${Math.floor(index / 8) + 1}, column ${(index % 8) + 1}, ${name}${
                  allowed ? ', legal move' : ''
                }`}
                aria-disabled={!allowed}
                disabled={!allowed && cell !== null}
                onClick={() => allowed && onPlay({ index })}
                whileHover={allowed && !reduced ? { scale: 1.04 } : undefined}
                whileTap={allowed && !reduced ? { scale: 0.95 } : undefined}
                className="relative grid aspect-square place-items-center rounded-[3px]"
                style={{
                  background: allowed ? OTHELLO_CELL_ACTIVE : OTHELLO_CELL,
                  border: '1px solid #5b3a21',
                  cursor: allowed ? 'pointer' : undefined,
                  boxShadow: hinted
                    ? '0 0 0 3px #ffd166, inset 0 0 14px -4px #ffd166'
                    : isLast
                      ? `inset 0 0 0 2px ${OTHELLO_MARK}`
                      : undefined,
                }}
              >
                {cell ? (
                  <motion.span
                    key={`${index}-${cell}`}
                    initial={reduced ? false : { rotateY: 90, scale: 0.8, opacity: 0.4 }}
                    animate={{ rotateY: 0, scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 26, mass: 0.7 }}
                    className="pointer-events-none absolute inset-[6%]"
                  >
                    <Disc
                      mark={cell}
                      set={pieceSetFor(cell)}
                      color={OTHELLO_DISC[cell]}
                      custom={customMarks}
                    />
                  </motion.span>
                ) : allowed ? (
                  <span
                    className="pointer-events-none block h-[24%] w-[24%] rounded-full"
                    style={{ background: OTHELLO_MARK, opacity: 0.8 }}
                  />
                ) : null}
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  }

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
            const hinted = hintMove?.index === index;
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
                style={
                  hinted
                    ? {
                        ...cellStyle(session.result.status !== 'playing' && !winning, allowed),
                        borderColor: 'var(--accent)',
                        boxShadow: '0 0 0 2px var(--accent)',
                      }
                    : cellStyle(session.result.status !== 'playing' && !winning, allowed)
                }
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
                const hinted = hintMove?.board === boardIndex && hintMove?.cell === cellIndex;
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
                      boxShadow: hinted ? '0 0 0 2px var(--accent)' : undefined,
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
