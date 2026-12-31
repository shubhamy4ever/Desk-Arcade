import React, { useMemo } from 'react';
import { HandFan, SuitBadge, TrickZone } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_CALL_BREAK_CONFIG,
  createInitialCallBreakState,
  getLegalCallBreakCards,
  projectCallBreak,
  reduceCallBreak,
  type CallBreakAction,
  type CallBreakConfig,
  type CallBreakPublicView,
  type CallBreakState,
} from './logic';

const CallBreakSettings: React.FC<GameSettingsProps<CallBreakConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300 font-semibold">Rounds</span>
    <div className="flex gap-1">
      {([3, 5] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ rounds: r })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.rounds === r
              ? 'border-slate-300 bg-slate-600/30 text-white'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {r} Rounds
        </button>
      ))}
    </div>
  </div>
);

const CallBreakBoard: React.FC<GameBoardProps<CallBreakPublicView, CallBreakAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players]);
  const active = view.currentTurnPlayerId ? playerMap.get(view.currentTurnPlayerId) : null;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && view.phase !== 'finished';

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs ${
              p.id === view.currentTurnPlayerId ? 'border-cyan-400/70 bg-slate-800' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span className="font-bold">{p.emoji} {p.nickname}</span>
            <span className="ml-1.5 font-mono text-[11px] text-cyan-300">
              {p.tricksWon}/{p.bid ?? '—'} · {p.score}pt
            </span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="flex items-center justify-between w-full text-xs">
          <span className="text-slate-400">Round {view.round}/{view.maxRounds}</span>
          <SuitBadge suit="S" label="Trump" />
        </div>

        <div className="text-xs font-bold" style={{ color: active?.color || '#22D3EE' }}>
          {isMyTurn
            ? view.phase === 'bidding'
              ? 'YOUR TURN — Pick your trick bid'
              : 'YOUR TURN — Play a card'
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>

        {view.phase === 'bidding' && isMyTurn ? (
          <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5 w-full">
            {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => dispatch({ type: 'BID', amount: n })}
                className="h-9 rounded-xl bg-slate-800 hover:bg-cyan-400 hover:text-slate-950 font-black text-xs transition cursor-pointer"
              >
                {n}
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

export const callBreakPlugin: GamePlugin<
  CallBreakState,
  CallBreakPublicView,
  CallBreakAction,
  CallBreakConfig
> = {
  id: 'call-break',
  name: 'Call Break',
  tagline: '4-player Spades trick-taking with custom rounds & precision scoring',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    '13 cards each; Spades are always trump.',
    'Bid 1–13 tricks before play. Follow suit and beat the highest card when able.',
    'Meet your bid for bid + 0.1×extra; miss it for −bid. Highest after 3 or 5 rounds wins.',
  ],
  minPlayers: 4,
  maxPlayers: 4,
  icon: '♠️',
  accentColor: '#94A3B8',
  defaultConfig: DEFAULT_CALL_BREAK_CONFIG,
  createInitialState: (players, config) => createInitialCallBreakState(players, config),
  reduce: (s, a, id) => reduceCallBreak(s, a, id),
  projectForPlayer: projectCallBreak,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'bidding') {
      const spades = p.hand.filter((c) => c.suit === 'S').length;
      return { type: 'BID', amount: Math.max(1, Math.min(8, spades)) };
    }
    const legal = getLegalCallBreakCards(s, p);
    return legal.length > 0 ? { type: 'PLAY', cardId: legal[0].id } : null;
  },
  getAutoMove: (s, id) => callBreakPlugin.getBotMove!(s, id),
  renderBoard: CallBreakBoard,
  renderSettings: CallBreakSettings,
};

