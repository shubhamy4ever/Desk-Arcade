import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  CHAOS_TILES,
  DEFAULT_SNAKES_CONFIG,
  LADDERS,
  SNAKES,
  createInitialSnakesState,
  reduceSnakes,
  type SnakesAction,
  type SnakesConfig,
  type SnakesState,
} from './logic';

const SnakesSettings: React.FC<GameSettingsProps<SnakesConfig>> = ({ config, onChange, disabled }) => (
  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
    <span className="text-slate-200">Chaos Mode (Shield, Leader Swap, Double Roll)</span>
    <input
      type="checkbox"
      disabled={disabled}
      checked={config.chaosMode}
      onChange={(e) => onChange({ chaosMode: e.target.checked })}
      className="accent-emerald-400"
    />
  </label>
);

const SnakesBoard: React.FC<GameBoardProps<SnakesState, SnakesAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  const rows: number[][] = [];
  for (let r = 9; r >= 0; r--) {
    const row = Array.from({ length: 10 }, (_, c) => r * 10 + c + 1);
    if (r % 2 === 1) row.reverse();
    rows.push(row);
  }

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-2 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full flex items-center justify-between text-xs">
        <span className="font-bold truncate" style={{ color: active?.color || '#10B981' }}>
          {view.lastBanner}
        </span>
        {view.lastDice !== null && <span className="font-mono font-black text-white">🎲{view.lastDice}</span>}
      </div>

      <div className="glass-panel rounded-2xl p-1 w-full">
        <div className="grid grid-cols-10 gap-[2px]">
          {rows.flat().map((num) => {
            const ladder = LADDERS[num];
            const snake = SNAKES[num];
            const chaos = view.config.chaosMode ? CHAOS_TILES[num] : undefined;
            const here = view.players.filter((p) => p.pos === num);
            return (
              <div
                key={num}
                className={`aspect-square rounded-[4px] border flex flex-col items-center justify-between p-[1px] text-[8px] font-mono ${
                  ladder
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                    : snake
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                      : chaos
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                        : 'bg-slate-900/75 border-slate-800/80 text-slate-500'
                }`}
              >
                <span className="leading-none">{num}</span>
                {here.length > 0 ? (
                  <span className="text-[11px] leading-none">{here.map((p) => p.emoji).join('')}</span>
                ) : ladder ? (
                  <span className="text-[7px] leading-none">↑{ladder}</span>
                ) : snake ? (
                  <span className="text-[7px] leading-none">↓{snake}</span>
                ) : chaos ? (
                  <span className="text-[9px] leading-none">
                    {chaos === 'shield' ? '🛡' : chaos === 'double' ? '2×' : '⇄'}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {isMyTurn && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'ROLL' })}
          className="w-full rounded-2xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          🎲 Roll Die
        </button>
      )}
    </div>
  );
};

export const snakesLaddersPlugin: GamePlugin<
  SnakesState,
  SnakesState,
  SnakesAction,
  SnakesConfig
> = {
  id: 'snakes-ladders',
  name: 'Snakes & Ladders',
  tagline: '10×10 classic climb with optional Shield, Swap & Double Roll tiles',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Roll 1–6 to advance from 1 to exact square 100.',
    'Ladders climb up; Snakes slide down (blocked if holding a Shield).',
    'Chaos Mode adds Shield (🛡), Double Roll (2×), and Leader Swap (⇄) tiles.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🐍',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_SNAKES_CONFIG,
  createInitialState: createInitialSnakesState,
  reduce: (s, a, id) => reduceSnakes(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) =>
    !s.winnerId && s.players[s.currentTurnIndex]?.id === botId ? { type: 'ROLL' } : null,
  getAutoMove: () => ({ type: 'ROLL' }),
  renderBoard: SnakesBoard,
  renderSettings: SnakesSettings,
};
