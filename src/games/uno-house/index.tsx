import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_UNO_CONFIG,
  createInitialUnoState,
  projectUno,
  reduceUno,
  type UnoAction,
  type UnoCard,
  type UnoColor,
  type UnoConfig,
  type UnoPublicView,
  type UnoState,
} from './logic';

const UNO_BG: Record<UnoColor, string> = {
  red: 'bg-rose-600 border-rose-300/60',
  blue: 'bg-blue-600 border-blue-300/60',
  green: 'bg-emerald-600 border-emerald-300/60',
  yellow: 'bg-amber-400 border-amber-100 text-slate-950',
  wild: 'bg-gradient-to-br from-rose-500 via-amber-400 to-blue-600 border-white/60',
};

const UnoSettings: React.FC<GameSettingsProps<UnoConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-1.5 text-xs">
    {(
      [
        ['stacking', '+2 / +4 Stacking'],
        ['sevenZeroSwap', '7-0 Hand Swap'],
        ['jumpIn', 'Jump-In (exact match out of turn)'],
      ] as const
    ).map(([key, label]) => (
      <label key={key} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 cursor-pointer">
        <span className="text-slate-200">{label}</span>
        <input
          type="checkbox"
          disabled={disabled}
          checked={config[key]}
          onChange={(e) => onChange({ ...config, [key]: e.target.checked })}
          className="accent-rose-500"
        />
      </label>
    ))}
  </div>
);

const UnoBoard: React.FC<GameBoardProps<UnoPublicView, UnoAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [wildCardId, setWildCardId] = useState<string | null>(null);
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;

  const canPlay = (card: UnoCard) => {
    if (view.pendingDraw > 0) {
      if (!view.config.stacking) return false;
      return card.value === '+2' || card.value === '+4';
    }
    if (card.color === 'wild') return true;
    return card.color === view.activeColor || card.value === view.topCard.value;
  };

  const handleCardTap = (card: UnoCard) => {
    if (card.color === 'wild') {
      setWildCardId(card.id);
    } else {
      dispatch({ type: 'PLAY', cardId: card.id });
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              p.cardCount === 1
                ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                : p.id === view.currentTurnPlayerId
                  ? 'border-cyan-400/70 bg-slate-800'
                  : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span>{p.emoji}</span>
            <span className="max-w-[70px] truncate">{p.nickname}</span>
            <span className="font-mono font-bold">{p.cardCount === 1 ? 'UNO!' : p.cardCount}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="text-sm font-black uppercase tracking-wide" style={{ color: active?.color || '#22D3EE' }}>
          {isMyTurn ? 'YOUR TURN' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
          {view.pendingDraw > 0 && (
            <span className="ml-2 rounded-full bg-rose-500/25 border border-rose-400 px-2 py-0.5 text-rose-200">
              +{view.pendingDraw} STACKED!
            </span>
          )}
        </div>

        <div className="flex items-center gap-6">
          <button
            type="button"
            disabled={!isMyTurn}
            onClick={() => dispatch({ type: 'DRAW' })}
            className="w-20 h-28 rounded-2xl border-2 border-slate-600 bg-slate-900 hover:border-cyan-400 disabled:opacity-45 font-black text-xs text-slate-200 cursor-pointer disabled:cursor-default transition"
          >
            {view.pendingDraw > 0 ? `Draw ${view.pendingDraw}` : `Draw (${view.deckCount})`}
          </button>

          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`w-24 h-32 rounded-2xl border-4 flex flex-col items-center justify-center font-black text-4xl shadow-2xl ${UNO_BG[view.topCard.color]}`}
            >
              <span className="uppercase leading-none">{view.topCard.value}</span>
              {view.topCard.color === 'wild' && (
                <span className="text-xs uppercase mt-1.5 px-2 py-0.5 rounded-full bg-black/50 text-white tracking-wider">
                  {view.activeColor}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Color: <strong className="text-white">{view.activeColor}</strong>
            </span>
          </div>
        </div>

        {wildCardId && (
          <div className="flex items-center gap-2 pt-1">
            {(['red', 'blue', 'green', 'yellow'] as const).map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => {
                  dispatch({ type: 'PLAY', cardId: wildCardId, chosenColor: col });
                  setWildCardId(null);
                }}
                className={`h-9 px-3 rounded-xl border-2 font-bold text-xs uppercase cursor-pointer ${UNO_BG[col]}`}
              >
                {col}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto w-full pt-2 pb-2 px-1">
        {view.myHand.map((card) => {
          const playable =
            (isMyTurn && canPlay(card)) ||
            (view.config.jumpIn &&
              card.color !== 'wild' &&
              card.color === view.topCard.color &&
              card.value === view.topCard.value);
          return (
            <button
              key={card.id}
              type="button"
              disabled={!playable}
              onClick={() => handleCardTap(card)}
              className={`shrink-0 w-14 h-20 rounded-xl border-2 flex items-center justify-center font-black text-sm uppercase transition ${UNO_BG[card.color]} ${
                playable
                  ? 'cursor-pointer hover:-translate-y-2 shadow-lg'
                  : 'opacity-40 cursor-default'
              }`}
            >
              {card.value}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const unoHousePlugin: GamePlugin<UnoState, UnoPublicView, UnoAction, UnoConfig> = {
  id: 'uno-house',
  name: 'UNO House Rules',
  tagline: 'Geometric colour cards with Stacking, 7-0 Swap & Jump-In toggles',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Match colour, number/symbol, or play a Wild card.',
    'Toggle +2/+4 Stacking, 7-0 Hand Swap, and Jump-In in Lobby.',
    'First player to empty their hand wins.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🌈',
  accentColor: '#EF4444',
  defaultConfig: DEFAULT_UNO_CONFIG,
  createInitialState: createInitialUnoState,
  reduce: (s, a, id) => reduceUno(s, a, id),
  projectForPlayer: projectUno,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.winnerId) return null;
    const pub = projectUno(s, botId);
    const match = p.hand.find((c) => {
      if (s.pendingDraw > 0) return s.config.stacking && (c.value === '+2' || c.value === '+4');
      return c.color === 'wild' || c.color === s.activeColor || c.value === pub.topCard.value;
    });
    if (match) return { type: 'PLAY', cardId: match.id, chosenColor: 'blue' };
    return { type: 'DRAW' };
  },
  getAutoMove: () => ({ type: 'DRAW' }),
  getRankings: (s) =>
    [...s.players].sort((a, b) => a.hand.length - b.hand.length).map((p) => p.id),
  describeAction: (prev, action, next) => {
    if (action.type === 'PLAY') {
      const top = next.discard[next.discard.length - 1];
      if (!top) return { verb: 'played a card', tone: 'neutral' };
      const col = top.color === 'wild' ? next.activeColor : top.color;
      const isSpecial = top.value === '+2' || top.value === '+4' || top.value === 'skip' || top.value === 'reverse';
      return {
        verb: `played ${top.value.toUpperCase()} ${col}`,
        tone: top.value === '+4' || top.value === '+2' ? 'danger' : isSpecial ? 'special' : 'neutral',
      };
    }
    if (action.type === 'DRAW') {
      const count = prev.pendingDraw > 0 ? prev.pendingDraw : 1;
      return { verb: `drew ${count} card${count === 1 ? '' : 's'}`, tone: count > 1 ? 'danger' : 'neutral' };
    }
    if (action.type === 'CALL_UNO') {
      return { verb: 'shouted UNO!', tone: 'special' };
    }
    return null;
  },
  renderBoard: UnoBoard,
  renderSettings: UnoSettings,
};

