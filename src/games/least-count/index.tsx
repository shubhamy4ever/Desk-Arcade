import React, { useState } from 'react';
import { CardBack, CardFace, HandFan } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_LEAST_CONFIG,
  createInitialLeastCountState,
  projectLeastCount,
  reduceLeastCount,
  type LeastCountAction,
  type LeastCountConfig,
  type LeastCountPublicView,
  type LeastCountState,
} from './logic';

const LCSettings: React.FC<GameSettingsProps<LeastCountConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300">Hand Size</span>
      <div className="flex gap-1">
        {([5, 7] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, handSize: sz })}
            className={`rounded-lg border px-2.5 py-1 font-bold ${
              config.handSize === sz ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz}
          </button>
        ))}
      </div>
    </div>
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-slate-300">Require total ≤ 10 to SHOW</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={config.showCutoff}
        onChange={(e) => onChange({ ...config, showCutoff: e.target.checked })}
        className="accent-cyan-400"
      />
    </label>
  </div>
);

const LeastCountBoard: React.FC<GameBoardProps<LeastCountPublicView, LeastCountAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && view.phase !== 'finished';
  const canShow =
    isMyTurn && view.phase === 'discard' && (!view.config.showCutoff || view.myTotal <= 10);

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              p.id === view.currentTurnPlayerId ? 'border-cyan-400/70 bg-slate-800' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span>{p.emoji}</span>
            <span className="max-w-[70px] truncate">{p.nickname}</span>
            <span className="font-mono text-slate-400">{p.cardCount}c</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="text-xs font-bold" style={{ color: active?.color || '#22D3EE' }}>
          {isMyTurn
            ? view.phase === 'discard'
              ? 'YOUR TURN — Discard matching rank(s) or SHOW'
              : 'YOUR TURN — Draw from Deck or Discard'
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>

        <div className="flex items-center gap-6">
          <div className="flex flex-col items-center gap-1">
            <CardBack
              label={`${view.deckCount}`}
              onClick={
                isMyTurn && view.phase === 'draw'
                  ? () => dispatch({ type: 'DRAW', from: 'deck' })
                  : undefined
              }
            />
            <span className="text-[10px] text-slate-400">Deck</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            {view.topDiscard ? (
              <CardFace
                card={view.topDiscard}
                size="sm"
                onClick={
                  isMyTurn && view.phase === 'draw'
                    ? () => dispatch({ type: 'DRAW', from: 'discard' })
                    : undefined
                }
              />
            ) : (
              <div className="w-12 h-[70px] rounded-xl border border-dashed border-slate-700" />
            )}
            <span className="text-[10px] text-slate-400">Discard</span>
          </div>
        </div>

        {isMyTurn && view.phase === 'discard' && (
          <div className="flex gap-2 w-full">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => {
                dispatch({ type: 'DISCARD', cardIds: selectedIds });
                setSelectedIds([]);
              }}
              className="flex-1 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:cursor-not-allowed"
            >
              Discard ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={!canShow}
              onClick={() => dispatch({ type: 'SHOW' })}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:cursor-not-allowed"
            >
              SHOW ({view.myTotal})
            </button>
          </div>
        )}
      </div>

      <div className="w-full space-y-1">
        <div className="flex justify-between text-[11px] text-slate-400 px-1">
          <span>Your Hand ({view.myHand.length})</span>
          <span className="font-mono font-bold text-cyan-300">Total: {view.myTotal}</span>
        </div>
        <HandFan
          cards={view.myHand}
          selectedIds={selectedIds}
          onCardClick={isMyTurn && view.phase === 'discard' ? (c) => toggle(c.id) : undefined}
        />
      </div>
    </div>
  );
};

export const leastCountPlugin: GamePlugin<
  LeastCountState,
  LeastCountPublicView,
  LeastCountAction,
  LeastCountConfig
> = {
  id: 'least-count',
  name: 'Least Count',
  tagline: 'Drop matching ranks, lower your sum, call SHOW before rivals',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'A=1, 2–10=face value, J/Q/K=10.',
    'Each turn: discard 1+ cards of the same rank, then draw from Deck or top Discard.',
    'Call SHOW when you have the lowest total (optional ≤10 cutoff). Tied/beaten = +25 penalty!',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🧮',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_LEAST_CONFIG,
  createInitialState: createInitialLeastCountState,
  reduce: (s, a, id) => reduceLeastCount(s, a, id),
  projectForPlayer: projectLeastCount,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'draw') return { type: 'DRAW', from: 'deck' };
    if (p.hand.length === 0) return null;
    const highest = [...p.hand].sort((a, b) => b.rank.localeCompare(a.rank))[0];
    return { type: 'DISCARD', cardIds: [highest.id] };
  },
  getAutoMove: (s, id) => leastCountPlugin.getBotMove!(s, id),
  renderBoard: LeastCountBoard,
  renderSettings: LCSettings,
};

