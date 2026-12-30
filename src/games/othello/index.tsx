import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialOthelloState,
  getOthelloLegalMoves,
  reduceOthello,
  type OthelloAction,
  type OthelloState,
} from './logic';

const OthelloBoard: React.FC<GameBoardProps<OthelloState, OthelloAction>> = ({ view, myPlayerId, dispatch }) => {
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const legal = isMyTurn ? new Set(getOthelloLegalMoves(view.board, myPlayerId).map(([r, c]) => `${r},${c}`)) : new Set<string>();

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex gap-2">
        {view.players.map((p) => (
          <div key={p.id} className={`rounded-full border px-3 py-1 text-xs font-bold ${p.id === active?.id ? 'border-emerald-400 bg-slate-800' : 'border-slate-800 bg-slate-900/70'}`}>
            <span style={{ color: p.color }}>{p.emoji} {p.nickname}</span>: {p.count}
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full bg-emerald-950/30 border-emerald-500/30">
        <div className="grid grid-cols-8 gap-1">
          {view.board.map((row, r) =>
            row.map((ownerId, c) => {
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const isLegal = legal.has(`${r},${c}`);
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!isLegal}
                  onClick={() => dispatch({ type: 'PLACE', r, c })}
                  className={`aspect-square rounded-lg border flex items-center justify-center transition ${
                    isLegal ? 'border-emerald-400/70 bg-emerald-500/15 cursor-pointer' : 'border-slate-800/80 bg-slate-900/70'
                  }`}
                >
                  {owner ? (
                    <span className="h-[72%] w-[72%] rounded-full shadow" style={{ backgroundColor: owner.color }} />
                  ) : isLegal ? (
                    <span className="h-2 w-2 rounded-full bg-emerald-300/80" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const othelloPlugin: GamePlugin<OthelloState, OthelloState, OthelloAction, Record<string, never>> = {
  id: 'othello',
  name: 'Othello / Reversi',
  tagline: '8×8 disc-flipping classic with legal move dots & auto-pass',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Sandwich opponent discs horizontally, vertically, or diagonally to flip them.',
    'Turns auto-pass if you have no legal moves. Most discs wins!',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '⚫',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialOthelloState(players),
  reduce: (s, a, id) => reduceOthello(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const moves = getOthelloLegalMoves(s.board, botId);
    if (moves.length === 0) return null;
    const [r, c] = moves[Math.floor(Math.random() * moves.length)];
    return { type: 'PLACE', r, c };
  },
  getAutoMove: (s, id) => othelloPlugin.getBotMove!(s, id),
  renderBoard: OthelloBoard,
};

