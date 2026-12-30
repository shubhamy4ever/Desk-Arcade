import React, { useEffect, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  DEFAULT_MINES_CONFIG,
  createInitialMinesweeperState,
  formatMinesLog,
  projectMinesweeper,
  reduceMinesweeper,
  type MinesweeperAction,
  type MinesweeperConfig,
  type MinesweeperPublicView,
  type MinesweeperState,
} from './logic';

const MinesweeperBoard: React.FC<
  GameBoardProps<MinesweeperPublicView, MinesweeperAction>
> = ({ view, myPlayerId, dispatch }) => {
  const [now, setNow] = useState(() => Date.now());
  const me = view.players.find((p) => p.id === myPlayerId);
  const frozenSec = me && me.frozenUntil > now ? Math.ceil((me.frozenUntil - now) / 1000) : 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const playerMap = new Map(view.players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="w-full rounded-2xl border border-slate-700 bg-slate-900/70 px-3.5 py-2 flex items-center justify-between text-xs">
        <span className={frozenSec > 0 ? 'text-rose-300 font-black animate-pulse' : 'text-emerald-300 font-bold'}>
          {frozenSec > 0 ? `FROZEN (${frozenSec}s) — Hit a mine!` : 'Simultaneous — Tap safe tiles!'}
        </span>
        <span className="font-mono text-slate-400">
          {view.remainingSafe} safe · {view.totalMines}💣
        </span>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => {
          const isF = p.frozenUntil > now;
          return (
            <div
              key={p.id}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                isF ? 'border-rose-500/60 bg-rose-500/15' : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
              <span className="max-w-[72px] truncate text-slate-200">{p.nickname}</span>
              <span className="font-mono font-black text-white">{p.score}</span>
            </div>
          );
        })}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full">
        <div
          className="grid gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))` }}
        >
          {view.grid.map((row, r) =>
            row.map((cell, c) => {
              const owner = cell.ownerId ? playerMap.get(cell.ownerId) : null;
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={cell.revealed || frozenSec > 0 || Boolean(view.winnerId)}
                  onClick={() => dispatch({ type: 'REVEAL', r, c })}
                  className={`aspect-square rounded-md border flex items-center justify-center text-xs font-black transition ${
                    cell.isMine
                      ? 'bg-rose-500/30 border-rose-500 text-rose-200'
                      : cell.revealed
                        ? 'border-slate-700/50 text-white'
                        : 'bg-slate-800/80 border-slate-700/70 hover:bg-slate-700/80 cursor-pointer active:scale-95'
                  }`}
                  style={
                    cell.revealed && !cell.isMine && owner
                      ? { backgroundColor: `${owner.color}28`, borderColor: `${owner.color}55` }
                      : undefined
                  }
                >
                  {cell.isMine ? '💣' : cell.revealed && cell.adjacent > 0 ? cell.adjacent : ''}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const minesweeperBattlePlugin: GamePlugin<
  MinesweeperState,
  MinesweeperPublicView,
  MinesweeperAction,
  MinesweeperConfig
> = {
  id: 'minesweeper-battle',
  name: 'Minesweeper Battle',
  tagline: 'Real-time shared minefield race — claim safe flood-fills!',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'All players race simultaneously on one shared minefield.',
    'Safe cells score +1 each (zeros flood-fill for big bursts) in your colour.',
    'Hitting a mine costs −2 pts and freezes only you for 5 seconds.',
    'Highest score when all safe cells are revealed wins.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '💣',
  accentColor: '#F43F5E',
  defaultConfig: DEFAULT_MINES_CONFIG,
  createInitialState: createInitialMinesweeperState,
  reduce: (s, a, id) => reduceMinesweeper(s, a, id),
  projectForPlayer: (s) => projectMinesweeper(s),
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const bot = s.players.find((p) => p.id === botId);
    if (!bot || bot.frozenUntil > Date.now()) return null;
    const safeCells: Array<{ r: number; c: number }> = [];
    const hiddenCells: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        if (!s.revealed[r][c]) {
          hiddenCells.push({ r, c });
          if (!s.mines[r][c]) safeCells.push({ r, c });
        }
      }
    }
    // Bot plays fairly: mostly avoids mines but has a small realistic chance to slip
    const useSafe = safeCells.length > 0 && Math.random() < 0.85;
    const pool = useSafe ? safeCells : hiddenCells;
    if (pool.length === 0) return null;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return { type: 'REVEAL', r: pick.r, c: pick.c };
  },
  getWinnerId: (s) => s.winnerId,
  formatLog: formatMinesLog,
  renderBoard: MinesweeperBoard,
};
