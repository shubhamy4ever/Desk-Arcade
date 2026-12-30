import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialChowkaState,
  reduceChowka,
  type ChowkaAction,
  type ChowkaState,
} from './logic';

const ChowkaBoard: React.FC<GameBoardProps<ChowkaState, ChowkaAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && view.phase !== 'finished';

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-3 w-full text-center space-y-1.5">
        <div className="text-xs font-bold" style={{ color: active?.color || '#F97316' }}>
          {view.lastBanner}
        </div>
        {view.cowries && (
          <div className="flex justify-center gap-2 text-lg">
            {view.cowries.map((up, i) => (
              <span key={i}>{up ? '🐚' : '⚫'}</span>
            ))}
            <span className="font-mono font-black text-white">= {view.rollValue}</span>
          </div>
        )}
      </div>

      <div className="w-full space-y-2">
        {view.players.map((p) => {
          const isMe = p.id === myPlayerId;
          return (
            <div key={p.id} className="glass-panel rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold" style={{ color: p.color }}>
                  {p.emoji} {p.nickname}
                </span>
                <span className={p.hasCaptured ? 'text-emerald-300 text-[10px] font-bold' : 'text-slate-500 text-[10px]'}>
                  {p.hasCaptured ? 'Inner Ring Unlocked' : 'Capture to enter inner'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {p.tokens.map((pos, ti) => {
                  const canMove =
                    isMe &&
                    isMyTurn &&
                    view.phase === 'move' &&
                    view.rollValue !== null &&
                    pos + view.rollValue <= 24 &&
                    (pos + view.rollValue < 16 || p.hasCaptured);
                  return (
                    <button
                      key={ti}
                      type="button"
                      disabled={!canMove}
                      onClick={() => dispatch({ type: 'MOVE', tokenIndex: ti })}
                      className={`rounded-xl border py-2 text-xs font-mono font-bold ${
                        canMove
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100 cursor-pointer'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300'
                      }`}
                    >
                      Token {ti + 1}: {pos === 24 ? 'CENTER ★' : `${pos}/24`}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {isMyTurn && view.phase === 'roll' && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'ROLL' })}
          className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
        >
          🐚 Toss Cowrie Shells
        </button>
      )}
    </div>
  );
};

export const chowkaBaraPlugin: GamePlugin<
  ChowkaState,
  ChowkaState,
  ChowkaAction,
  Record<string, never>
> = {
  id: 'chowka-bara',
  name: 'Ashta Chamma',
  tagline: 'Traditional 4-cowrie spiral race (Chowka Bara)',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Toss 4 cowrie shells: 1–4 up moves 1–4, 0 up = 8 (Ashta). 4 & 8 grant bonus rolls!',
    'Capture a rival token to unlock the inner ring and reach exact center (24).',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐚',
  accentColor: '#FB923C',
  defaultConfig: {},
  createInitialState: (players) => createInitialChowkaState(players),
  reduce: (s, a, id) => reduceChowka(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'roll') return { type: 'ROLL' };
    const idx = p.tokens.findIndex(
      (t) => s.rollValue !== null && t + s.rollValue <= 24 && (t + s.rollValue < 16 || p.hasCaptured)
    );
    return idx !== -1 ? { type: 'MOVE', tokenIndex: idx } : null;
  },
  getAutoMove: (s, id) => chowkaBaraPlugin.getBotMove!(s, id),
  renderBoard: ChowkaBoard,
};
