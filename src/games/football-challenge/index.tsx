import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialFootballState,
  getFootballBotAction,
  projectFootball,
  reduceFootball,
  type FootballAction,
  type FootballState,
} from './logic';

const FootballBoard: React.FC<GameBoardProps<FootballState, FootballAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(130, 10));
  const lastGoalRef = useRef(view.lastGoalAt);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM' }), 140);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.lastGoalAt !== lastGoalRef.current && view.lastGoalAt > 0) {
      lastGoalRef.current = view.lastGoalAt;
      playSfx('score');
      particlesRef.current.burstConfetti(160, 110, 28);
      particlesRef.current.spawnText(160, 95, 'GOAL!', '#FACC15', 1.3);
    }
  }, [view.lastGoalAt]);

  const handleDash = useCallback(() => {
    if (view.winnerId) return;
    playSfx('hit');
    dispatch({ type: 'DASH' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleDash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDash]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-lg font-black font-mono">
        <span className="text-cyan-300">LEFT {view.scores[0]}</span>
        <span className="text-xs text-slate-400">FIRST TO {view.targetGoals}</span>
        <span className="text-rose-300">{view.scores[1]} RIGHT</span>
      </div>

      <div className="w-full rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3 py-1.5 text-center text-xs font-bold text-emerald-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={220}
        className="w-full rounded-3xl border-2 border-emerald-500/50 bg-[#072B1F]"
        style={{ aspectRatio: '320 / 220' }}
        onClick={handleDash}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = '#064E3B';
          ctx.fillRect(0, 0, width, height);
          // Pitch lines
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 2;
          ctx.strokeRect(8, 8, width - 16, height - 16);
          ctx.beginPath();
          ctx.moveTo(width / 2, 8);
          ctx.lineTo(width / 2, height - 8);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(width / 2, height / 2, 28, 0, Math.PI * 2);
          ctx.stroke();
          // Goals
          ctx.fillStyle = 'rgba(34,211,238,0.3)';
          ctx.fillRect(0, 64, 12, 92);
          ctx.fillStyle = 'rgba(244,63,94,0.3)';
          ctx.fillRect(width - 12, 64, 12, 92);

          // Players
          for (const p of view.players) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.font = '15px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.emoji, p.x, p.y);
          }

          // Ball
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(view.ball.x, view.ball.y, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0B0E14';
          ctx.lineWidth = 2;
          ctx.stroke();

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleDash}
        className="w-full rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 cursor-pointer"
      >
        ⚽ DASH-KICK! <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const footballChallengePlugin: GamePlugin<
  FootballState,
  FootballState,
  FootballAction,
  Record<string, never>
> = {
  id: 'football-challenge',
  name: 'One-Touch Football',
  tagline: 'Fast top-down neon pitch — dash-kick to smash goals (2p / 2v2)!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap DASH-KICK (or Space) to lunge toward the ball and strike it.',
    'First team to 3 goals wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚽',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialFootballState(players),
  reduce: (s, a, id) => reduceFootball(s, a, id),
  projectForPlayer: projectFootball,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getFootballBotAction,
  getBotMove: (s, id) => getFootballBotAction(s, id, 'normal'),
  renderBoard: FootballBoard,
};

