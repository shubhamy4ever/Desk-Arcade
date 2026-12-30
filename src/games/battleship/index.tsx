import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  BS_SIZE,
  createInitialBattleshipState,
  projectBattleship,
  reduceBattleship,
  type BattleshipAction,
  type BattleshipState,
} from './logic';

const BattleshipBoard: React.FC<GameBoardProps<ReturnType<typeof projectBattleship>, BattleshipAction>> = ({ view, myPlayerId, dispatch }) => {
  const isMyTurn = view.phase === 'battle' && view.currentTurnPlayerId === myPlayerId;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 text-xs font-bold text-center text-cyan-200">
        {view.lastBanner}
      </div>

      {view.phase === 'setup' ? (
        <>
          <div className="glass-panel rounded-2xl p-2">
            <div className="grid grid-cols-10 gap-[2px]">
              {view.myShips.map((row, r) =>
                row.map((hasShip, c) => (
                  <div key={`${r},${c}`} className={`aspect-square rounded-[3px] ${hasShip ? 'bg-cyan-400/75' : 'bg-slate-900 border border-slate-800'}`} />
                ))
              )}
            </div>
          </div>
          {!view.myReady && (
            <div className="flex gap-2">
              <button type="button" onClick={() => dispatch({ type: 'RANDOMIZE_FLEET' })} className="flex-1 rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-white cursor-pointer">Shuffle Fleet</button>
              <button type="button" onClick={() => dispatch({ type: 'READY' })} className="flex-1 rounded-xl bg-emerald-400 py-2.5 text-xs font-black text-slate-950 cursor-pointer">Ready</button>
            </div>
          )}
        </>
      ) : (
        <div className="glass-panel rounded-2xl p-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1 text-center">Enemy Waters</div>
          <div className="grid grid-cols-10 gap-[2px]">
            {Array.from({ length: BS_SIZE }, (_, r) =>
              Array.from({ length: BS_SIZE }, (_, c) => {
                const res = view.enemyShots[r][c];
                return (
                  <button
                    key={`${r},${c}`}
                    type="button"
                    disabled={!isMyTurn || res !== null}
                    onClick={() => dispatch({ type: 'FIRE', r, c })}
                    className={`aspect-square rounded-[3px] text-[10px] flex items-center justify-center border ${
                      res === 'hit'
                        ? 'bg-rose-500/40 border-rose-400'
                        : res === 'miss'
                          ? 'bg-slate-700/60 border-slate-600'
                          : isMyTurn
                            ? 'bg-slate-900 border-slate-800 hover:border-cyan-400 cursor-pointer'
                            : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    {res === 'hit' ? '🔥' : res === 'miss' ? '•' : ''}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const battleshipPlugin: GamePlugin<BattleshipState, ReturnType<typeof projectBattleship>, BattleshipAction, Record<string, never>> = {
  id: 'battleship',
  name: 'Battleship',
  tagline: '10×10 naval duel — opponent ship coordinates strictly hidden',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Place your fleet (5,4,3,3,2) via Shuffle Fleet, then tap Ready.',
    'Take turns firing at Enemy Waters. Hits grant an extra shot!',
    'Sink all 17 enemy ship segments to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🚢',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialBattleshipState(players),
  reduce: (s, a, id) => reduceBattleship(s, a, id),
  projectForPlayer: projectBattleship,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'battle' ? s.players[s.currentTurnIndex]?.id ?? null : null,
  getBotMove: (s, botId) => {
    if (s.phase === 'setup') {
      const me = s.players.find((p) => p.id === botId);
      if (me && !me.ready) return { type: 'READY' };
      return null;
    }
    if (s.phase !== 'battle') return null;
    if (s.players[s.currentTurnIndex]?.id !== botId) return null;
    const opp = s.players.find((p) => p.id !== botId);
    if (!opp) return null;
    const options: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < BS_SIZE; r++) {
      for (let c = 0; c < BS_SIZE; c++) {
        if (opp.shotsReceived[r][c] === null) options.push({ r, c });
      }
    }
    if (options.length === 0) return null;
    const pick = options[Math.floor(Math.random() * options.length)];
    return { type: 'FIRE', r: pick.r, c: pick.c };
  },
  renderBoard: BattleshipBoard,
};

