import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialUltimateTTTState,
  reduceUltimateTTT,
  type UltimateTTTAction,
  type UltimateTTTState,
} from './logic';

const UltimateTTTBoard: React.FC<GameBoardProps<UltimateTTTState, UltimateTTTAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="w-full rounded-2xl border px-3.5 py-2 text-xs font-bold text-center"
        style={{
          borderColor: `${active?.color || '#22D3EE'}66`,
          backgroundColor: `${active?.color || '#22D3EE'}14`,
          color: active?.color || '#22D3EE',
        }}
      >
        {isMyTurn
          ? view.activeBoard !== null
            ? `YOUR TURN — Play in highlighted board #${view.activeBoard + 1}`
            : 'YOUR TURN — Play in any open board!'
          : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
      </div>

      <div className="glass-panel rounded-2xl p-2 w-full grid grid-cols-3 gap-2">
        {view.boards.map((mini, bIdx) => {
          const decided = view.macro[bIdx];
          const winner = decided && decided !== 'DRAW' ? playerMap.get(decided) : null;
          const isTarget =
            isMyTurn && decided === null && (view.activeBoard === null || view.activeBoard === bIdx);
          return (
            <div
              key={bIdx}
              className={`relative rounded-xl p-1 border grid grid-cols-3 gap-1 transition ${
                isTarget
                  ? 'border-cyan-400/80 bg-cyan-500/10 shadow-[0_0_14px_rgba(34,211,238,0.18)]'
                  : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              {mini.map((cellOwner, cIdx) => {
                const owner = cellOwner ? playerMap.get(cellOwner) : null;
                const open = isTarget && cellOwner === null;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    disabled={!open}
                    onClick={() => dispatch({ type: 'MARK', board: bIdx, cell: cIdx })}
                    className={`aspect-square rounded-md border border-slate-800/70 bg-slate-900/70 flex items-center justify-center text-xs font-black transition ${
                      open ? 'hover:bg-slate-800 cursor-pointer active:scale-90' : 'cursor-default'
                    }`}
                    style={owner ? { color: owner.color } : undefined}
                  >
                    {owner?.mark ?? ''}
                  </button>
                );
              })}
              {decided && (
                <div
                  className="absolute inset-0 rounded-xl flex items-center justify-center text-3xl font-black backdrop-blur-[1px]"
                  style={{
                    backgroundColor: winner ? `${winner.color}33` : 'rgba(15,23,42,0.7)',
                    color: winner?.color || '#64748B',
                  }}
                >
                  {winner ? winner.mark : '—'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ultimateTTTPlugin: GamePlugin<
  UltimateTTTState,
  UltimateTTTState,
  UltimateTTTAction,
  Record<string, never>
> = {
  id: 'ultimate-ttt',
  name: 'Ultimate Tic-Tac-Toe',
  tagline: '9 nested boards — every cell dictates your rival’s next arena',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Play X or O inside the highlighted mini-board.',
    'The sub-cell you pick sends your opponent to the matching outer mini-board.',
    'If sent to a won/full board, they get free choice anywhere.',
    'Win 3 mini-boards in a row (or most if full) to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '❌',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialUltimateTTTState(players),
  reduce: (s, a, id) => reduceUltimateTTT(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const moves: UltimateTTTAction[] = [];
    for (let b = 0; b < 9; b++) {
      if (s.macro[b] !== null) continue;
      if (s.activeBoard !== null && s.activeBoard !== b) continue;
      for (let c = 0; c < 9; c++) {
        if (s.boards[b][c] === null) moves.push({ type: 'MARK', board: b, cell: c });
      }
    }
    return moves.length > 0 ? moves[Math.floor(Math.random() * moves.length)] : null;
  },
  getAutoMove: (s, id) => ultimateTTTPlugin.getBotMove!(s, id),
  renderBoard: UltimateTTTBoard,
};
