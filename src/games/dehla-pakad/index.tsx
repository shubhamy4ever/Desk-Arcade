import React, { useMemo } from 'react';
import { SUITS } from '../../engines/cards/deck';
import { HandFan, SuitBadge, TrickZone } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_DEHLA_CONFIG,
  createInitialDehlaState,
  projectDehla,
  reduceDehla,
  type DehlaAction,
  type DehlaConfig,
  type DehlaPublicView,
  type DehlaState,
} from './logic';

const DehlaSettings: React.FC<GameSettingsProps<DehlaConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Trump Rule</span>
    <div className="flex gap-1">
      {(['first-void', 'announced'] as const).map((m) => (
        <button
          key={m}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ trumpMode: m })}
          className={`rounded-lg border px-2 py-1 font-bold ${
            config.trumpMode === m ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {m === 'first-void' ? 'First Void' : 'Announced'}
        </button>
      ))}
    </div>
  </div>
);

const DehlaBoard: React.FC<GameBoardProps<DehlaPublicView, DehlaAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players]);
  const active = view.currentTurnPlayerId ? playerMap.get(view.currentTurnPlayerId) : null;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && view.phase !== 'finished';

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex gap-3 text-xs font-bold">
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-cyan-200">
          Team A: {view.capturedTens[0]}×10 ({view.capturedTricks[0]}T)
        </div>
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-rose-200">
          Team B: {view.capturedTens[1]}×10 ({view.capturedTricks[1]}T)
        </div>
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="flex items-center justify-between w-full text-xs">
          <span className="text-slate-400">Center Pile: {view.centerPileCount}</span>
          {view.trump ? <SuitBadge suit={view.trump} label="Trump" /> : <span className="text-amber-300">Trump unset</span>}
        </div>

        {view.phase === 'pick-trump' && isMyTurn ? (
          <div className="flex gap-2">
            {SUITS.map((suit) => (
              <button
                key={suit}
                type="button"
                onClick={() => dispatch({ type: 'PICK_TRUMP', suit })}
                className="cursor-pointer hover:scale-105 transition"
              >
                <SuitBadge suit={suit} label="Pick" />
              </button>
            ))}
          </div>
        ) : (
          <TrickZone
            trick={view.trick.map((t) => ({
              playerId: t.playerId,
              nickname: playerMap.get(t.playerId)?.nickname ?? 'P',
              color: playerMap.get(t.playerId)?.color ?? '#fff',
              card: t.card,
            }))}
          />
        )}

        <div className="text-xs font-bold" style={{ color: active?.color || '#F59E0B' }}>
          {isMyTurn ? 'YOUR TURN' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>
      </div>

      <HandFan
        cards={view.myHand}
        onCardClick={
          isMyTurn && view.phase === 'playing'
            ? (c) => dispatch({ type: 'PLAY', cardId: c.id })
            : undefined
        }
      />
    </div>
  );
};

export const dehlaPakadPlugin: GamePlugin<
  DehlaState,
  DehlaPublicView,
  DehlaAction,
  DehlaConfig
> = {
  id: 'dehla-pakad',
  name: 'Dehla Pakad',
  tagline: '2v2 Mendikot — capture consecutive tricks to steal the 10s!',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    '4 players in 2v2 teams. Deal 5 cards first, then batches of 4.',
    'Same player winning 2 consecutive tricks captures the entire center pile.',
    'Team with the most 10s (Dehlas) wins; tie breaks on total tricks.',
  ],
  minPlayers: 4,
  maxPlayers: 4,
  icon: '🔟',
  accentColor: '#F59E0B',
  defaultConfig: DEFAULT_DEHLA_CONFIG,
  createInitialState: createInitialDehlaState,
  reduce: (s, a, id) => reduceDehla(s, a, id),
  projectForPlayer: projectDehla,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'pick-trump') return { type: 'PICK_TRUMP', suit: 'S' };
    const match = s.ledSuit ? p.hand.filter((c) => c.suit === s.ledSuit) : p.hand;
    const pool = match.length > 0 ? match : p.hand;
    return pool.length > 0 ? { type: 'PLAY', cardId: pool[0].id } : null;
  },
  getAutoMove: (s, id) => dehlaPakadPlugin.getBotMove!(s, id),
  renderBoard: DehlaBoard,
  renderSettings: DehlaSettings,
};

