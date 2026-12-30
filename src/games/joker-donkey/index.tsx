import React from 'react';
import { CardBack, HandFan } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  DEFAULT_JOKER_CONFIG,
  createInitialJokerState,
  projectJoker,
  reduceJoker,
  type JokerAction,
  type JokerDonkeyConfig,
  type JokerDonkeyState,
  type JokerPublicView,
} from './logic';

const JokerBoard: React.FC<GameBoardProps<JokerPublicView, JokerAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const target = view.players.find((p) => p.id === view.targetPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.loserId;

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              p.id === view.currentTurnPlayerId ? 'border-amber-400/70 bg-slate-800' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span>{p.emoji}</span>
            <span className="max-w-[70px] truncate">{p.nickname}</span>
            <span className="font-mono font-bold text-white">{p.cardCount}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="text-xs font-bold" style={{ color: active?.color || '#FBBF24' }}>
          {isMyTurn && target
            ? `YOUR TURN — Pick 1 hidden card from ${target.nickname}`
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''} is picking from ${target?.nickname ?? '...'}`}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {Array.from({ length: view.targetCardCount }, (_, i) => (
            <CardBack
              key={i}
              label={isMyTurn ? '?' : '◆'}
              onClick={isMyTurn ? () => dispatch({ type: 'PICK_INDEX', index: i }) : undefined}
            />
          ))}
        </div>
      </div>

      <div className="w-full space-y-1">
        <div className="text-[11px] text-slate-400 px-1">
          Your Hand ({view.myHand.length}) — pairs auto-discard!
        </div>
        <HandFan cards={view.myHand} />
      </div>
    </div>
  );
};

export const jokerDonkeyPlugin: GamePlugin<
  JokerDonkeyState,
  JokerPublicView,
  JokerAction,
  JokerDonkeyConfig
> = {
  id: 'joker-donkey',
  name: 'Joker / Donkey',
  tagline: 'Blindly draw from rivals — pairs vanish, don’t get stuck with the Joker',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    '52 cards + 1 lone Joker are dealt; all matching rank pairs are removed automatically.',
    'On your turn, blindly pick 1 face-down card from the next active player.',
    'Last player stuck holding the Joker loses!',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🃏',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_JOKER_CONFIG,
  createInitialState: createInitialJokerState,
  reduce: (s, a, id) => reduceJoker(s, a, id),
  projectForPlayer: projectJoker,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.loserId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.loserId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const pub = projectJoker(s, botId);
    if (pub.targetCardCount <= 0) return null;
    return { type: 'PICK_INDEX', index: Math.floor(Math.random() * pub.targetCardCount) };
  },
  getAutoMove: (s, id) => jokerDonkeyPlugin.getBotMove!(s, id),
  renderBoard: JokerBoard,
};

