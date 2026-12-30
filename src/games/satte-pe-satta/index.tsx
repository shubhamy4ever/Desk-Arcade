import React from 'react';
import { RANKS, SUIT_SYMBOL, isRedSuit } from '../../engines/cards/deck';
import { HandFan } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  ALL_SUITS,
  createInitialSatteState,
  isSatteCardPlayable,
  projectSatte,
  reduceSatte,
  type SatteAction,
  type SattePublicView,
  type SatteState,
} from './logic';

const SatteBoard: React.FC<GameBoardProps<SattePublicView, SatteAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;
  const playableSet = new Set(view.playableIds);

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              p.id === view.currentTurnPlayerId ? 'border-emerald-400/70 bg-slate-800' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span>{p.emoji}</span>
            <span className="max-w-[70px] truncate">{p.nickname}</span>
            <span className="font-mono font-bold text-white">{p.cardCount}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full space-y-2.5">
        <div className="text-xs font-bold text-center" style={{ color: active?.color || '#10B981' }}>
          {isMyTurn
            ? playableSet.size > 0
              ? 'YOUR TURN — Tap a highlighted card'
              : 'No playable card — tap Pass'
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>

        <div className="grid grid-cols-1 gap-2">
          {ALL_SUITS.map((suit) => {
            const p = view.piles[suit];
            const red = isRedSuit(suit);
            return (
              <div
                key={suit}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <span className={`text-lg font-black ${red ? 'text-rose-400' : 'text-slate-200'}`}>
                  {SUIT_SYMBOL[suit]}
                </span>
                {p.low === 0 ? (
                  <span className="text-slate-500">Closed (needs 7{SUIT_SYMBOL[suit]})</span>
                ) : (
                  <span className="font-mono font-bold text-slate-100">
                    {RANKS[p.low - 1]} … 7 … {RANKS[p.high - 1]}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {isMyTurn && playableSet.size === 0 && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'PASS' })}
            className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-bold text-slate-100 cursor-pointer"
          >
            Pass
          </button>
        )}
      </div>

      <HandFan
        cards={view.myHand}
        playableIds={isMyTurn ? playableSet : undefined}
        onCardClick={isMyTurn ? (c) => dispatch({ type: 'PLAY', cardId: c.id }) : undefined}
      />
    </div>
  );
};

export const sattePeSattaPlugin: GamePlugin<
  SatteState,
  SattePublicView,
  SatteAction,
  Record<string, never>
> = {
  id: 'satte-pe-satta',
  name: 'Satte Pe Satta',
  tagline: 'Build all 4 suits up & down from 7♥ — no passing if playable!',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    '7♥ starts the game. Open other suits with their 7.',
    'Build sequentially down to Ace and up to King.',
    'Passing is blocked if you hold a playable card. Empty your hand first to win.',
  ],
  minPlayers: 3,
  maxPlayers: 8,
  icon: '7️⃣',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialSatteState(players),
  reduce: (s, a, id) => reduceSatte(s, a, id),
  projectForPlayer: projectSatte,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.winnerId) return null;
    const play = p.hand.find((c) => isSatteCardPlayable(s.piles, c));
    return play ? { type: 'PLAY', cardId: play.id } : { type: 'PASS' };
  },
  getAutoMove: (s, id) => sattePeSattaPlugin.getBotMove!(s, id),
  renderBoard: SatteBoard,
};

