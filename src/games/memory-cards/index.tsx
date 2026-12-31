import React, { useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_MEMORY_CONFIG,
  createInitialMemoryState,
  getMemoryBotAction,
  projectMemoryCards,
  reduceMemoryCards,
  type MemoryCardsAction,
  type MemoryCardsConfig,
  type MemoryCardsState,
} from './logic';

const MemorySettings: React.FC<GameSettingsProps<MemoryCardsConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
    <div className="flex gap-1">
      {(['4x4', '6x4'] as const).map((sz) => (
        <button
          key={sz}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, gridSize: sz })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.gridSize === sz
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {sz}
        </button>
      ))}
    </div>
    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
      <input
        type="checkbox"
        disabled={disabled}
        checked={config.teams2v2}
        onChange={(e) => onChange({ ...config, teams2v2: e.target.checked })}
        className="accent-cyan-400"
      />
      2v2 Teams
    </label>
  </div>
);

const MemoryBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectMemoryCards>, MemoryCardsAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  const turnPlayer = view.players[view.turnIndex];
  const isMyTurn = turnPlayer?.id === myPlayerId && !view.winnerId;
  const cols = view.config.gridSize === '6x4' ? 6 : 4;

  // Auto-flip mismatched pair back down after 950ms reveal window
  useEffect(() => {
    if (!isHost || view.revealed.length !== 2) return;
    const t = setTimeout(() => dispatch({ type: 'HIDE_MISMATCH' }), 950);
    return () => clearTimeout(t);
  }, [isHost, view.revealed.length, view.mismatchLockUntilMs, dispatch]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
              idx === view.turnIndex && !view.winnerId ? 'bg-slate-800 scale-105' : 'bg-slate-900/70'
            }`}
            style={{ borderColor: idx === view.turnIndex ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-center text-xs font-bold text-cyan-100">
        {view.lastBanner}
      </div>

      <div className="grid gap-2 w-full" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {view.cards.map((c, idx) => {
          const showing = c.icon !== null;
          const owner = c.matchedBy ? view.players.find((p) => p.id === c.matchedBy) : null;
          return (
            <button
              key={idx}
              type="button"
              disabled={!isMyTurn || c.matched || view.revealed.length === 2 || view.revealed.includes(idx)}
              onClick={() => {
                playSfx('cardFlip');
                dispatch({ type: 'FLIP', index: idx });
              }}
              className={`aspect-square rounded-2xl border-2 text-2xl sm:text-3xl font-black flex items-center justify-center transition-transform duration-150 ${
                c.matched
                  ? 'opacity-90'
                  : showing
                    ? 'border-cyan-400 bg-slate-800 scale-105'
                    : isMyTurn
                      ? 'border-slate-700 bg-slate-900 hover:border-cyan-400/70 cursor-pointer'
                      : 'border-slate-800 bg-slate-900/60'
              }`}
              style={
                c.matched && owner
                  ? { borderColor: owner.color, backgroundColor: `${owner.color}22` }
                  : undefined
              }
            >
              {showing ? c.icon : '◆'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const memoryCardsPlugin: GamePlugin<
  MemoryCardsState,
  ReturnType<typeof projectMemoryCards>,
  MemoryCardsAction,
  MemoryCardsConfig
> = {
  id: 'memory-cards',
  name: 'Memory Cards',
  tagline: '4×4 or 6×4 pair matching — 950ms mismatch reveal & 2v2 teams!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Flip 2 cards on your turn. Matches stay lit in your colour, score +1 & grant another turn.',
    'Mismatches pause for 950ms so everyone can memorize before flipping back.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🃏',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_MEMORY_CONFIG,
  createInitialState: createInitialMemoryState,
  reduce: (s, a, id) => reduceMemoryCards(s, a, id),
  projectForPlayer: projectMemoryCards,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId || s.revealed.length === 2 ? null : s.players[s.turnIndex]?.id ?? null,
  getBotAction: getMemoryBotAction,
  getBotMove: (s, id) => getMemoryBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getMemoryBotAction(s, id, 'normal'),
  renderBoard: MemoryBoard,
  renderSettings: MemorySettings,
};
