import React, { useMemo } from 'react';
import { SUITS } from '../../engines/cards/deck';
import { HandFan, SuitBadge, TrickZone } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialCourtPieceState,
  projectCourtPiece,
  reduceCourtPiece,
  type CourtPieceAction,
  type CourtPiecePublicView,
  type CourtPieceState,
} from './logic';

const CourtPieceBoard: React.FC<GameBoardProps<CourtPiecePublicView, CourtPieceAction>> = ({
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
          Team A: {view.tricksWon[0]}/7
        </div>
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-rose-200">
          Team B: {view.tricksWon[1]}/7
        </div>
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="flex items-center justify-between w-full text-xs">
          <span className="text-slate-400">First to 7 tricks wins</span>
          {view.trump && <SuitBadge suit={view.trump} label="Rang" />}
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

        <div className="text-xs font-bold" style={{ color: active?.color || '#A855F7' }}>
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

export const courtPiecePlugin: GamePlugin<
  CourtPieceState,
  CourtPiecePublicView,
  CourtPieceAction,
  Record<string, never>
> = {
  id: 'court-piece',
  name: 'Court Piece / Rang',
  tagline: '2v2 trump-picking sprint — first team to 7 tricks takes the court',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    '5-card initial deal lets seat 1 pick the trump suit (Rang), then 8 more cards each.',
    'Follow led suit when possible. First team to 7 tricks wins (7 straight = Sar!).',
  ],
  minPlayers: 4,
  maxPlayers: 4,
  icon: '👑',
  accentColor: '#A855F7',
  defaultConfig: {},
  createInitialState: (players) => createInitialCourtPieceState(players),
  reduce: (s, a, id) => reduceCourtPiece(s, a, id),
  projectForPlayer: projectCourtPiece,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'pick-trump') return { type: 'PICK_TRUMP', suit: 'H' };
    const match = s.ledSuit ? p.hand.filter((c) => c.suit === s.ledSuit) : p.hand;
    const pool = match.length > 0 ? match : p.hand;
    return pool.length > 0 ? { type: 'PLAY', cardId: pool[0].id } : null;
  },
  getAutoMove: (s, id) => courtPiecePlugin.getBotMove!(s, id),
  renderBoard: CourtPieceBoard,
};

