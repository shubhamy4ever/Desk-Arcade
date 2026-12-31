import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_CONNECT4_CONFIG,
  createInitialConnect4State,
  reduceConnect4,
  type Connect4Action,
  type Connect4Config,
  type Connect4State,
} from './logic';

const Connect4Settings: React.FC<GameSettingsProps<Connect4Config>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Grid Size</span>
      <div className="flex gap-1">
        {([
          { cols: 7 as const, rows: 6 as const, label: '7×6' },
          { cols: 8 as const, rows: 7 as const, label: '8×7' },
          { cols: 9 as const, rows: 7 as const, label: '9×7' },
        ]).map((opt) => (
          <button
            key={opt.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, cols: opt.cols, rows: opt.rows })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.cols === opt.cols && config.rows === opt.rows
                ? 'border-blue-400 bg-blue-500/20 text-blue-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Connect Goal</span>
      <div className="flex gap-1">
        {([4, 5] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, target: t })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.target === t
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {t}-in-a-row
          </button>
        ))}
      </div>
    </div>
  </div>
);

const Connect4Board: React.FC<GameBoardProps<Connect4State, Connect4Action>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId && !view.isDraw;
  const winSet = new Set((view.winningLine || []).map((x) => `${x.r},${x.c}`));

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="w-full rounded-2xl border px-3.5 py-2 text-xs font-bold text-center"
        style={{
          borderColor: `${active?.color || '#3B82F6'}66`,
          backgroundColor: `${active?.color || '#3B82F6'}14`,
          color: active?.color || '#3B82F6',
        }}
      >
        {view.isDraw
          ? 'Draw! Board is full.'
          : isMyTurn
            ? 'YOUR TURN — Tap a column to drop!'
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
      </div>

      <div className="glass-panel rounded-3xl p-2.5 w-full bg-[#0F172A]/80 border-blue-500/30">
        {(() => {
          const cols = view.grid[0]?.length ?? 7;
          return (
            <>
              <div className="grid gap-1.5 mb-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {Array.from({ length: cols }, (_, col) => {
                  const full = view.grid[0][col] !== null;
                  return (
                    <button
                      key={col}
                      type="button"
                      disabled={!isMyTurn || full}
                      onClick={() => dispatch({ type: 'DROP', col })}
                      className="h-7 rounded-lg text-xs font-black bg-slate-800/70 hover:bg-slate-700 disabled:opacity-25 text-slate-300 cursor-pointer disabled:cursor-default transition"
                    >
                      ↓
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {view.grid.map((row, r) =>
            row.map((ownerId, c) => {
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const isWin = winSet.has(`${r},${c}`);
              const isLast = view.lastDrop?.r === r && view.lastDrop?.c === c;
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!isMyTurn || view.grid[0][c] !== null}
                  onClick={() => dispatch({ type: 'DROP', col: c })}
                  className={`aspect-square rounded-full border-2 flex items-center justify-center transition ${
                    isWin
                      ? 'ring-2 ring-white scale-105'
                      : isLast
                        ? 'ring-1 ring-white/60'
                        : ''
                  } ${isMyTurn && view.grid[0][c] === null ? 'cursor-pointer' : 'cursor-default'}`}
                  style={{
                    backgroundColor: owner ? owner.color : '#090D16',
                    borderColor: owner ? `${owner.color}dd` : '#1E293B',
                    boxShadow: owner ? `0 0 12px ${owner.color}66` : 'inset 0 2px 6px rgba(0,0,0,0.6)',
                  }}
                />
              );
            })
          )}
        </div>
            </>
          );
        })()}
      </div>
    </div>
  );
};

export const connect4Plugin: GamePlugin<
  Connect4State,
  Connect4State,
  Connect4Action,
  Connect4Config
> = {
  id: 'connect-4',
  name: 'Connect 4',
  tagline: 'Gravity drop duel with custom grid sizes & Connect 4 / 5 modes',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Tap any column to drop your disc to the lowest open slot.',
    'Connect 4 (or 5 in custom mode) horizontally, vertically, or diagonally to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🔴',
  accentColor: '#3B82F6',
  defaultConfig: DEFAULT_CONNECT4_CONFIG,
  createInitialState: (players, config) => createInitialConnect4State(players, config),
  reduce: (s, a, id) => reduceConnect4(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId || s.isDraw ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.isDraw || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const colsCount = s.grid[0]?.length ?? 7;
    const cols = Array.from({ length: colsCount }, (_, c) => c).filter((c) => s.grid[0][c] === null);
    for (const col of cols) {
      if (reduceConnect4(s, { type: 'DROP', col }, botId).state.winnerId === botId) {
        return { type: 'DROP', col };
      }
    }
    return cols.length > 0 ? { type: 'DROP', col: cols[Math.floor(Math.random() * cols.length)] } : null;
  },
  getAutoMove: (s, id) => connect4Plugin.getBotMove!(s, id),
  renderBoard: Connect4Board,
  renderSettings: Connect4Settings,
};
