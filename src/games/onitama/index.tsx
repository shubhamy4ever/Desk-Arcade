import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialOnitamaState,
  getOnitamaMovesForCard,
  reduceOnitama,
  type OnitamaAction,
  type OnitamaCard,
  type OnitamaState,
} from './logic';

const MiniCard: React.FC<{
  card: OnitamaCard;
  selected?: boolean;
  onClick?: () => void;
  label?: string;
}> = ({ card, selected, onClick, label }) => {
  const moveSet = new Set(card.moves.map(([dr, dc]) => `${2 + dr},${2 + dc}`));
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`rounded-xl border p-2 text-center transition min-w-[78px] ${
        selected
          ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_16px_rgba(251,191,36,0.25)]'
          : 'border-slate-700/80 bg-slate-900/70'
      } ${onClick ? 'cursor-pointer hover:border-slate-500' : 'opacity-80 cursor-default'}`}
    >
      <div className="text-[10px] font-black text-slate-100 truncate">
        {label ? `${label} · ` : ''}
        {card.name}
      </div>
      <div className="grid grid-cols-5 gap-[2px] mt-1.5 mx-auto w-[46px]">
        {Array.from({ length: 5 }, (_, r) =>
          Array.from({ length: 5 }, (_, c) => {
            const center = r === 2 && c === 2;
            const target = moveSet.has(`${r},${c}`);
            return (
              <span
                key={`${r},${c}`}
                className={`h-2 w-2 rounded-[2px] ${
                  center ? 'bg-slate-200' : target ? 'bg-amber-400' : 'bg-slate-800'
                }`}
              />
            );
          })
        )}
      </div>
    </button>
  );
};

const OnitamaBoard: React.FC<GameBoardProps<OnitamaState, OnitamaAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [selectedCard, setSelectedCard] = useState<number>(0);
  const [selectedPiece, setSelectedPiece] = useState<{ r: number; c: number } | null>(null);

  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const opp = view.players.find((p) => p.id !== myPlayerId);
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const myHand = view.hands[myPlayerId] ?? [];
  const oppHand = opp ? view.hands[opp.id] ?? [] : [];
  const card = myHand[selectedCard];

  const legalTargets =
    isMyTurn && selectedPiece && card
      ? getOnitamaMovesForCard(view, myPlayerId, card, selectedPiece.r, selectedPiece.c)
      : [];
  const targetSet = new Set(legalTargets.map((m) => `${m.r},${m.c}`));

  const handleCellClick = (r: number, c: number) => {
    if (!isMyTurn) return;
    if (selectedPiece && targetSet.has(`${r},${c}`)) {
      dispatch({
        type: 'MOVE',
        cardIndex: selectedCard,
        fromR: selectedPiece.r,
        fromC: selectedPiece.c,
        toR: r,
        toC: c,
      });
      setSelectedPiece(null);
      return;
    }
    const piece = view.board[r][c];
    if (piece?.ownerId === myPlayerId) {
      setSelectedPiece({ r, c });
    } else {
      setSelectedPiece(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex items-center justify-center gap-2 w-full">
        {oppHand.map((c, i) => (
          <MiniCard key={`opp_${i}`} card={c} />
        ))}
        <MiniCard card={view.neutralCard} label="Next" />
      </div>

      <div
        className="w-full rounded-2xl border px-3 py-1.5 text-xs font-bold text-center"
        style={{
          borderColor: `${active?.color || '#F59E0B'}66`,
          backgroundColor: `${active?.color || '#F59E0B'}14`,
          color: active?.color || '#F59E0B',
        }}
      >
        {isMyTurn ? 'Pick a card, then your piece & target' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
      </div>

      <div className="glass-panel rounded-2xl p-2 w-full">
        <div className="grid grid-cols-5 gap-1.5">
          {view.board.map((row, r) =>
            row.map((piece, c) => {
              const owner = piece ? playerMap.get(piece.ownerId) : null;
              const isSel = selectedPiece?.r === r && selectedPiece?.c === c;
              const isTarget = targetSet.has(`${r},${c}`);
              const isThrone = (r === 0 && c === 2) || (r === 4 && c === 2);
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  className={`aspect-square rounded-xl border flex items-center justify-center text-xl font-black transition cursor-pointer ${
                    isSel
                      ? 'border-cyan-400 bg-cyan-500/25 ring-2 ring-cyan-400/50'
                      : isTarget
                        ? 'border-amber-400 bg-amber-500/20'
                        : isThrone
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  {owner ? (
                    <span
                      className="h-9 w-9 rounded-full flex items-center justify-center border-2 text-sm shadow"
                      style={{
                        backgroundColor: `${owner.color}33`,
                        borderColor: owner.color,
                        color: '#fff',
                      }}
                    >
                      {piece!.isMaster ? '👑' : '●'}
                    </span>
                  ) : isThrone ? (
                    <span className="text-[10px] text-amber-400/60">⛩</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 w-full">
        {myHand.map((c, i) => (
          <MiniCard
            key={`me_${i}`}
            card={c}
            selected={selectedCard === i}
            onClick={isMyTurn ? () => setSelectedCard(i) : undefined}
          />
        ))}
      </div>
    </div>
  );
};

export const onitamaPlugin: GamePlugin<
  OnitamaState,
  OnitamaState,
  OnitamaAction,
  Record<string, never>
> = {
  id: 'onitama',
  name: '5×5 Card Chess',
  tagline: 'Onitama-style tactical duel with 5 rotating movement cards',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Each player holds 2 movement cards; playing one swaps it with the neutral card.',
    'Capture the enemy Master (👑) OR move your Master onto the opponent’s throne (⛩) to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🥋',
  accentColor: '#FB923C',
  defaultConfig: {},
  createInitialState: (players) => createInitialOnitamaState(players),
  reduce: (s, a, id) => reduceOnitama(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const hand = s.hands[botId] || [];
    const actions: OnitamaAction[] = [];
    for (let ci = 0; ci < hand.length; ci++) {
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          if (s.board[r][c]?.ownerId !== botId) continue;
          const targets = getOnitamaMovesForCard(s, botId, hand[ci], r, c);
          for (const t of targets) {
            actions.push({ type: 'MOVE', cardIndex: ci, fromR: r, fromC: c, toR: t.r, toC: t.c });
          }
        }
      }
    }
    return actions.length > 0 ? actions[Math.floor(Math.random() * actions.length)] : null;
  },
  getAutoMove: (s, id) => onitamaPlugin.getBotMove!(s, id),
  renderBoard: OnitamaBoard,
};
