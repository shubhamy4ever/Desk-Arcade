import React, { useState } from 'react';
import { HandFan } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SEQUENCE_CONFIG,
  createInitialSequenceState,
  isOneEyedJack,
  isTwoEyedJack,
  projectSequence,
  reduceSequence,
  type SequenceAction,
  type SequenceConfig,
  type SequencePublicView,
  type SequenceState,
} from './logic';

const SequenceSettings: React.FC<GameSettingsProps<SequenceConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Sequences to Win</span>
    <div className="flex gap-1">
      {([1, 2] as const).map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ sequencesToWin: n })}
          className={`rounded-lg border px-2.5 py-1 font-bold ${
            config.sequencesToWin === n ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {n === 1 ? '1 (Quick)' : '2 (Classic)'}
        </button>
      ))}
    </div>
  </div>
);

const SequenceBoard: React.FC<GameBoardProps<SequencePublicView, SequenceAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;
  const selectedCard = view.myHand.find((c) => c.id === selectedCardId) || null;

  const isCellPlayable = (r: number, c: number): boolean => {
    if (!isMyTurn || !selectedCard) return false;
    const cell = view.board[r][c];
    if (cell.cardCode === 'WILD') return false;
    if (isOneEyedJack(selectedCard)) {
      const me = view.players.find((p) => p.id === myPlayerId);
      return Boolean(me && cell.ownerTeam !== null && cell.ownerTeam !== me.team && !cell.locked);
    }
    if (isTwoEyedJack(selectedCard)) return cell.ownerTeam === null;
    return cell.ownerTeam === null && cell.cardCode === `${selectedCard.rank}${selectedCard.suit}`;
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-xl mx-auto px-2 pb-4">
      <div className="flex items-center justify-between w-full text-xs px-1">
        <span className="text-cyan-300 font-bold">Team A: {view.sequencesWon[0]}/{view.config.sequencesToWin}</span>
        <span className="font-bold" style={{ color: active?.color || '#10B981' }}>
          {isMyTurn ? 'Select card & tap tile' : `${active?.nickname ?? ''}'s turn`}
        </span>
        <span className="text-rose-300 font-bold">Team B: {view.sequencesWon[1]}/{view.config.sequencesToWin}</span>
      </div>

      <div className="glass-panel rounded-2xl p-1 w-full">
        <div className="grid grid-cols-10 gap-[2px]">
          {view.board.map((row, r) =>
            row.map((cell, c) => {
              const playable = isCellPlayable(r, c);
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!playable}
                  onClick={() => {
                    if (!selectedCard) return;
                    dispatch({ type: 'PLAY', cardId: selectedCard.id, r, c });
                    setSelectedCardId(null);
                  }}
                  className={`aspect-square rounded-[4px] border flex items-center justify-center text-[8px] sm:text-[9px] font-bold transition ${
                    cell.cardCode === 'WILD'
                      ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                      : cell.ownerTeam === 0
                        ? 'bg-cyan-500/45 border-cyan-300 text-white'
                        : cell.ownerTeam === 1
                          ? 'bg-rose-500/45 border-rose-300 text-white'
                          : playable
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 ring-1 ring-emerald-400 cursor-pointer'
                            : 'bg-slate-900/75 border-slate-800 text-slate-400'
                  }`}
                >
                  {cell.cardCode === 'WILD' ? '★' : cell.cardCode}
                </button>
              );
            })
          )}
        </div>
      </div>

      <HandFan
        cards={view.myHand}
        size="sm"
        selectedIds={selectedCardId ? [selectedCardId] : []}
        onCardClick={isMyTurn ? (c) => setSelectedCardId(c.id) : undefined}
      />
    </div>
  );
};

export const sequencePlugin: GamePlugin<
  SequenceState,
  SequencePublicView,
  SequenceAction,
  SequenceConfig
> = {
  id: 'sequence',
  name: 'Sequence',
  tagline: '10×10 card-mapped board with Two-Eyed & One-Eyed Jacks',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Play a card to place your team chip on a matching tile. Corners (★) are wild for everyone.',
    'Two-Eyed Jack (♦/♣): place on any empty tile. One-Eyed Jack (♠/♥): remove an unlocked rival chip.',
    'Form 1 (Quick) or 2 (Classic) lines of 5 chips to win.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🎯',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_SEQUENCE_CONFIG,
  createInitialState: createInitialSequenceState,
  reduce: (s, a, id) => reduceSequence(s, a, id),
  projectForPlayer: projectSequence,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.winnerId) return null;
    for (const card of p.hand) {
      if (isOneEyedJack(card) || isTwoEyedJack(card)) continue;
      const code = `${card.rank}${card.suit}`;
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          if (s.board[r][c].cardCode === code && s.board[r][c].ownerTeam === null) {
            return { type: 'PLAY', cardId: card.id, r, c };
          }
        }
      }
    }
    return null;
  },
  getAutoMove: (s, id) => sequencePlugin.getBotMove!(s, id),
  renderBoard: SequenceBoard,
  renderSettings: SequenceSettings,
};

