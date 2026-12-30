import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  BIZ_BOARD,
  DEFAULT_BIZ_CONFIG,
  createInitialBizState,
  netWorth,
  reduceBiz,
  type BizAction,
  type BizConfig,
  type BizState,
} from './logic';

const BizSettings: React.FC<GameSettingsProps<BizConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex flex-wrap gap-2 text-xs">
    {(['turbo', 'classic'] as const).map((mode) => (
      <button
        key={mode}
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, mode })}
        className={`rounded-xl border px-3 py-1.5 font-bold ${
          config.mode === mode ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
        }`}
      >
        {mode === 'turbo' ? 'Turbo Blitz (20/30 rounds)' : 'Classic Elimination'}
      </button>
    ))}
    {config.mode === 'turbo' &&
      ([20, 30] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, rounds: r })}
          className={`rounded-xl border px-2.5 py-1.5 font-bold ${
            config.rounds === r ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {r}R
        </button>
      ))}
  </div>
);

const BizBoard: React.FC<GameBoardProps<BizState, BizAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && view.phase !== 'finished';
  const curTile = BIZ_BOARD[active?.pos ?? 0];
  const playerMap = new Map(view.players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-xl mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl p-3 flex items-center justify-between text-xs">
        <span className="font-bold text-amber-200 truncate">{view.lastBanner}</span>
        <span className="font-mono text-slate-400 shrink-0 ml-2">
          R{view.round}{view.config.mode === 'turbo' ? `/${view.config.rounds}` : ''}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 justify-center">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs">
            <span style={{ color: p.color }} className="font-bold">{p.emoji} {p.nickname}</span>
            <span className="ml-1.5 font-mono text-emerald-300">₹{p.cash}</span>
            <span className="ml-1 font-mono text-[10px] text-slate-400">NW:₹{netWorth(view, p.id)}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
        {BIZ_BOARD.map((tile, idx) => {
          const owner = view.owners[idx] ? playerMap.get(view.owners[idx]) : null;
          const here = view.players.filter((p) => p.pos === idx);
          return (
            <div
              key={idx}
              className="rounded-xl border p-1.5 text-[10px] bg-slate-900/75 min-h-[54px] flex flex-col justify-between"
              style={{ borderColor: owner ? `${owner.color}aa` : '#1E293B' }}
            >
              <div className="font-bold text-slate-200 leading-tight truncate">{tile.name}</div>
              {tile.price > 0 && (
                <div className="text-[9px] font-mono text-slate-400">
                  ₹{tile.price} {owner ? `· ${owner.emoji}` : ''}
                </div>
              )}
              {here.length > 0 && (
                <div className="text-xs leading-none">{here.map((p) => p.emoji).join(' ')}</div>
              )}
            </div>
          );
        })}
      </div>

      {isMyTurn && (
        <div className="flex gap-2">
          {view.phase === 'roll' ? (
            <button
              type="button"
              onClick={() => dispatch({ type: 'ROLL' })}
              className="flex-1 rounded-2xl bg-amber-400 hover:bg-amber-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              🎲 Roll Dice
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => dispatch({ type: 'BUY' })}
                className="flex-1 rounded-2xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
              >
                Buy {curTile.name} (₹{curTile.price})
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SKIP_BUY' })}
                className="rounded-2xl border border-slate-600 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-200 cursor-pointer"
              >
                Skip
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const businessIndiaPlugin: GamePlugin<BizState, BizState, BizAction, BizConfig> = {
  id: 'business-india',
  name: 'Business India Turbo',
  tagline: 'Buy Mumbai, Delhi, Bengaluru & utilities — highest Net Worth wins!',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Turbo Blitz starts everyone with 2 random properties & ₹1200 cash.',
    'Buy cities & utilities, collect rent, pass START for +₹200, sell anytime for 80%.',
    'Highest Net Worth after 20/30 rounds wins (or last standing in Classic mode).',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🏙️',
  accentColor: '#F59E0B',
  defaultConfig: DEFAULT_BIZ_CONFIG,
  createInitialState: createInitialBizState,
  reduce: (s, a, id) => reduceBiz(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'roll') return { type: 'ROLL' };
    return p.cash >= BIZ_BOARD[p.pos].price ? { type: 'BUY' } : { type: 'SKIP_BUY' };
  },
  getAutoMove: (s) => (s.phase === 'decide' ? { type: 'SKIP_BUY' } : { type: 'ROLL' }),
  renderBoard: BizBoard,
  renderSettings: BizSettings,
};
