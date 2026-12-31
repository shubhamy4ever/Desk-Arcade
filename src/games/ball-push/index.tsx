import React, { useCallback, useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialBallPushState,
  getBallPushBotAction,
  projectBallPush,
  reduceBallPush,
  type BallPushAction,
  type BallPushState,
} from './logic';

const BallPushBoard: React.FC<GameBoardProps<BallPushState, BallPushAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const handlePush = useCallback(() => {
    if (view.winnerId) return;
    playSfx('hit');
    dispatch({ type: 'PUSH' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handlePush();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePush]);

  const pct = (view.ballPos + 100) / 2; // 0..100

  return (
    <div className="flex-1 flex flex-col items-center gap-4 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2.5 py-1 text-xs font-bold bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname} ({p.side > 0 ? '→' : '←'}) · {p.pushes}
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-center text-xs font-bold text-violet-100">
        {view.lastBanner}
      </div>

      {/* Energy Sphere Arena */}
      <div className="relative w-full h-24 rounded-full border-2 border-slate-700 bg-gradient-to-r from-rose-950 via-slate-900 to-cyan-950 overflow-hidden flex items-center">
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-16 w-16 rounded-full bg-gradient-to-br from-white via-cyan-300 to-violet-500 shadow-[0_0_32px_rgba(34,211,238,0.6)] transition-all duration-100 flex items-center justify-center text-2xl"
          style={{ left: `${Math.max(8, Math.min(92, pct))}%` }}
        >
          🔮
        </div>
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handlePush}
        className="w-full rounded-3xl bg-violet-500 hover:bg-violet-400 active:scale-[0.96] py-8 text-2xl font-black text-white shadow-[0_0_32px_rgba(139,92,246,0.35)] cursor-pointer"
      >
        💥 PUSH! <kbd className="hidden sm:inline ml-2 rounded bg-black/25 px-1.5 py-0.5 text-xs font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const ballPushPlugin: GamePlugin<
  BallPushState,
  BallPushState,
  BallPushAction,
  Record<string, never>
> = {
  id: 'ball-push',
  name: 'Ball Push',
  tagline: 'High-energy shove duel — push the glowing sphere past rivals!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 1,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap PUSH (or Space) rapidly to drive the energy sphere into the rival end.',
    'Supports 2p duels and 2v2 tug-of-war teams!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🔮',
  accentColor: '#A855F7',
  defaultConfig: {},
  createInitialState: (players) => createInitialBallPushState(players),
  reduce: (s, a, id) => reduceBallPush(s, a, id),
  projectForPlayer: projectBallPush,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getBallPushBotAction,
  getBotMove: (s, id) => getBallPushBotAction(s, id, 'normal'),
  renderBoard: BallPushBoard,
};

