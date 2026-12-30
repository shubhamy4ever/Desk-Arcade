import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_LUDO_CONFIG,
  createInitialLudoState,
  getMovableTokens,
  reduceLudo,
  type LudoAction,
  type LudoConfig,
  type LudoState,
} from './logic';

const LudoSettings: React.FC<GameSettingsProps<LudoConfig>> = ({ config, onChange, disabled }) => (
  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
    <span className="text-slate-200">Quick Mode (1 unlocked, 2 home to win)</span>
    <input
      type="checkbox"
      disabled={disabled}
      checked={config.quickMode}
      onChange={(e) => onChange({ quickMode: e.target.checked })}
      className="accent-cyan-400"
    />
  </label>
);

const LudoBoard: React.FC<GameBoardProps<LudoState, LudoAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && view.phase !== 'finished';
  const movable = isMyTurn && view.phase === 'move' && view.dice ? new Set(getMovableTokens(active, view.dice)) : new Set<number>();

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-3 w-full text-center space-y-1">
        <div className="text-xs font-bold" style={{ color: active?.color || '#22D3EE' }}>
          {view.lastBanner}
        </div>
        {view.dice !== null && (
          <div className="text-3xl font-black text-white">🎲 {view.dice}</div>
        )}
      </div>

      {/* Player Track Lanes */}
      <div className="w-full space-y-2">
        {view.players.map((p) => {
          const isMe = p.id === myPlayerId;
          return (
            <div
              key={p.id}
              className={`glass-panel rounded-2xl p-3 space-y-2 border ${
                p.id === active?.id ? 'border-white/40' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold" style={{ color: p.color }}>
                  {p.emoji} {p.nickname}
                </span>
                <span className="font-mono text-slate-400">
                  Home: {p.tokens.filter((t) => t === 57).length}/{view.config.quickMode ? 2 : 4}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {p.tokens.map((prog, ti) => {
                  const canMove = isMe && movable.has(ti);
                  return (
                    <button
                      key={ti}
                      type="button"
                      disabled={!canMove}
                      onClick={() => dispatch({ type: 'MOVE_TOKEN', tokenIndex: ti })}
                      className={`rounded-xl border py-2 text-center transition ${
                        prog === 57
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                          : canMove
                            ? 'border-cyan-400 bg-cyan-500/25 text-white ring-2 ring-cyan-400/40 cursor-pointer animate-pulse'
                            : 'border-slate-800 bg-slate-900/70 text-slate-300'
                      }`}
                    >
                      <div className="text-[10px] font-bold">T{ti + 1}</div>
                      <div className="text-xs font-mono font-black">
                        {prog === -1 ? 'Base' : prog === 57 ? 'HOME' : `${prog}/57`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {isMyTurn && view.phase === 'roll' && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'ROLL' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-base font-black text-slate-950 cursor-pointer shadow-lg"
        >
          🎲 Roll Die
        </button>
      )}
    </div>
  );
};

export const ludoPlugin: GamePlugin<LudoState, LudoState, LudoAction, LudoConfig> = {
  id: 'ludo',
  name: 'Ludo',
  tagline: 'Classic 4-token race with safe stars & Quick Mode for fast desk rounds',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Roll 6 to unlock a token from Base (+extra roll; 3 sixes forfeit turn).',
    'Landing on an enemy outside safe stars sends them back to Base (+extra roll).',
    'Quick Mode: 1 token starts unlocked, first to bring 2 tokens HOME wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🎲',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_LUDO_CONFIG,
  createInitialState: createInitialLudoState,
  reduce: (s, a, id) => reduceLudo(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'roll') return { type: 'ROLL' };
    const movable = s.dice ? getMovableTokens(p, s.dice) : [];
    return movable.length > 0 ? { type: 'MOVE_TOKEN', tokenIndex: movable[0] } : null;
  },
  getAutoMove: (s, id) => ludoPlugin.getBotMove!(s, id),
  renderBoard: LudoBoard,
  renderSettings: LudoSettings,
};
