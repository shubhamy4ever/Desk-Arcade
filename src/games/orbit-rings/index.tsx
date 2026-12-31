import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialOrbitState,
  getOrbitBotAction,
  projectOrbit,
  reduceOrbit,
  type OrbitAction,
  type OrbitState,
} from './logic';

const OrbitBoard: React.FC<GameBoardProps<OrbitState, OrbitAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const angleRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem(120, 12));
  const lastSeqRef = useRef(view.seq);
  const me = view.players.find((p) => p.id === myPlayerId) || view.players[0];

  useEffect(() => {
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastHit) {
        playSfx('score');
        particlesRef.current.spawnShockwave(160, 135, me?.color || '#22D3EE', 100);
        particlesRef.current.spawnText(160, 125, 'HIT!', '#22D3EE', 1.15);
      } else {
        playSfx('error');
        particlesRef.current.spawnText(160, 125, 'MISS', '#FB7185', 1.0);
      }
    }
  }, [view.seq, view.lastHit, me?.color]);

  const handleStrike = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'STRIKE', orbAngle: angleRef.current });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleStrike();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStrike]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2 py-1.5 text-center bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">
              {p.score}/{view.targetScore} (×{p.streak})
            </div>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-center text-xs font-bold text-cyan-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={270}
        className="w-full rounded-3xl border border-slate-700/80 bg-[#0F141D]"
        style={{ aspectRatio: '320 / 270' }}
        onClick={handleStrike}
        onFrame={({ ctx, width, height, dt }) => {
          const speed = (2.2 + ((me?.streak ?? 1) - 1) * 0.55) * (me?.dir ?? 1);
          angleRef.current = (angleRef.current + speed * dt) % (Math.PI * 2);

          ctx.clearRect(0, 0, width, height);
          const cx = width / 2;
          const cy = height / 2;
          const r = 88;

          // Base Ring
          ctx.strokeStyle = 'rgba(71,85,105,0.45)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();

          // Target Arc
          if (me) {
            ctx.strokeStyle = me.color;
            ctx.lineWidth = 16;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx, cy, r, me.targetAngle - me.arcSpan / 2, me.targetAngle + me.arcSpan / 2);
            ctx.stroke();

            // Center Streak Counter
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 32px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`×${me.streak}`, cx, cy - 8);
            ctx.fillStyle = '#94A3B8';
            ctx.font = '700 12px ui-sans-serif, system-ui';
            ctx.fillText(`${me.score}/${view.targetScore}`, cx, cy + 20);
          }

          // Orbiting White Orb
          const ox = cx + Math.cos(angleRef.current) * r;
          const oy = cy + Math.sin(angleRef.current) * r;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ox, oy, 11, 0, Math.PI * 2);
          ctx.fill();

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleStrike}
        className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] cursor-pointer"
      >
        💫 STRIKE <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const orbitRingsPlugin: GamePlugin<
  OrbitState,
  OrbitState,
  OrbitAction,
  Record<string, never>
> = {
  id: 'orbit-rings',
  name: 'Orbit Rings',
  tagline: 'Hit the glowing arc on beat to build escalating ×5 streaks!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap STRIKE (or Space) when the spinning white orb enters the glowing target arc.',
    'Each hit boosts your streak (×1 → ×5), speeds up the orb, shrinks the arc, and flips direction!',
    'First to 18 points wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '💫',
  accentColor: '#22D3EE',
  defaultConfig: {},
  createInitialState: (players) => createInitialOrbitState(players),
  reduce: (s, a, id) => reduceOrbit(s, a, id),
  projectForPlayer: projectOrbit,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getOrbitBotAction,
  getBotMove: (s, id) => getOrbitBotAction(s, id, 'normal'),
  renderBoard: OrbitBoard,
};

