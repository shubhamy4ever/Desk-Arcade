import React, { useMemo } from 'react';
import { HandFan, SuitBadge, TrickZone } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialBhabhiState,
  formatBhabhiLog,
  projectBhabhi,
  reduceBhabhi,
  type BhabhiAction,
  type BhabhiPublicView,
  type BhabhiState,
} from './logic';

const BhabhiBoard: React.FC<GameBoardProps<BhabhiPublicView, BhabhiAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players]);
  const active = view.currentTurnPlayerId ? playerMap.get(view.currentTurnPlayerId) : null;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.loserId;

  const playableIds = useMemo(() => {
    if (!isMyTurn) return new Set<string>();
    if (view.mustPlayId) return new Set([view.mustPlayId]);
    if (view.ledSuit && view.myHand.some((c) => c.suit === view.ledSuit)) {
      return new Set(view.myHand.filter((c) => c.suit === view.ledSuit).map((c) => c.id));
    }
    return new Set(view.myHand.map((c) => c.id));
  }, [isMyTurn, view.ledSuit, view.mustPlayId, view.myHand]);

  const isRecentThulla = Date.now() - view.lastThullaAt < 1800 && view.lastThullaAt > 0;

  return (
    <div className={`flex flex-1 flex-col gap-3 w-full max-w-xl mx-auto px-3 pb-4 ${isRecentThulla ? 'animate-orb-wobble' : ''}`}>
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.filter((p) => p.id !== myPlayerId).map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex items-center gap-1.5 ${
              p.id === view.currentTurnPlayerId ? 'bg-slate-800 border-amber-400/70' : 'bg-slate-900/60 border-slate-800'
            } ${p.finished ? 'opacity-45' : ''}`}
          >
            <span>{p.emoji}</span>
            <span className="max-w-[70px] truncate">{p.nickname}</span>
            <span className="font-mono font-bold text-slate-200">{p.finished ? 'SAFE' : p.cardCount}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 flex flex-col items-center gap-2.5">
        <div className="flex items-center justify-between w-full text-xs">
          <span className="text-slate-400">Trick #{view.trickNumber} · Waste: {view.wasteCount}</span>
          {view.ledSuit && <SuitBadge suit={view.ledSuit} label="Led" />}
        </div>

        {view.lastBanner && (
          <div
            className={`rounded-full px-3 py-1 text-xs font-bold border ${
              view.lastBanner.includes('THULLA')
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                : 'bg-slate-800/80 border-slate-700 text-slate-200'
            }`}
          >
            {view.lastBanner}
          </div>
        )}

        <TrickZone
          trick={view.trick.map((t) => ({
            playerId: t.playerId,
            nickname: playerMap.get(t.playerId)?.nickname ?? 'Player',
            color: playerMap.get(t.playerId)?.color ?? '#fff',
            card: t.card,
          }))}
        />

        <div className="text-xs font-bold" style={{ color: active?.color || '#F59E0B' }}>
          {isMyTurn
            ? view.mustPlayId
              ? 'YOUR TURN — Lead with A♠'
              : 'YOUR TURN — Tap a highlighted card'
            : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>
      </div>

      <div className="space-y-1">
        <div className="text-[11px] text-slate-400 px-1">Your Hand ({view.myHand.length})</div>
        <HandFan
          cards={view.myHand}
          playableIds={isMyTurn ? playableIds : undefined}
          onCardClick={isMyTurn ? (card) => dispatch({ type: 'PLAY_CARD', cardId: card.id }) : undefined}
        />
      </div>
    </div>
  );
};

export const bhabhiPlugin: GamePlugin<BhabhiState, BhabhiPublicView, BhabhiAction, Record<string, never>> = {
  id: 'bhabhi',
  name: 'Bhabhi / Thulla',
  tagline: 'Follow suit or drop a THULLA to dump the trick on a rival',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'A♠ leads Trick 1 (always discarded to waste).',
    'You must follow the led suit if you hold it.',
    'Playing an off-suit card (THULLA!) stops the trick and dumps it on whoever played the highest card of the led suit.',
    'Empty your hand to escape — last player holding cards is the Bhabhi.',
  ],
  minPlayers: 3,
  maxPlayers: 8,
  icon: '💥',
  accentColor: '#F43F5E',
  defaultConfig: {},
  createInitialState: (players) => createInitialBhabhiState(players),
  reduce: (s, a, id) => reduceBhabhi(s, a, id),
  projectForPlayer: projectBhabhi,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.loserId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.loserId) return null;
    if (s.trickNumber === 1 && s.trick.length === 0) {
      const a = p.hand.find((c) => c.rank === 'A' && c.suit === 'S');
      if (a) return { type: 'PLAY_CARD', cardId: a.id };
    }
    const suitMatch = s.ledSuit ? p.hand.filter((c) => c.suit === s.ledSuit) : [];
    const pool = suitMatch.length > 0 ? suitMatch : p.hand;
    return pool.length > 0 ? { type: 'PLAY_CARD', cardId: pool[0].id } : null;
  },
  getAutoMove: (s, id) => bhabhiPlugin.getBotMove!(s, id),
  formatLog: formatBhabhiLog,
  renderBoard: BhabhiBoard,
};

