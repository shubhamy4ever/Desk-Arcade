import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialPigeonState,
  getPigeonBotAction,
  projectPigeon,
  reducePigeon,
  type PigeonAction,
  type PigeonState,
} from './logic';

const PigeonBoard: React.FC<GameBoardProps<PigeonState, PigeonAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(120, 10));
  const lastSeqRef = useRef(0);
  const smoothAnglesRef = useRef<{ pigeon: number; blocker: number } | null>(null);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'TICK_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    const ev = view.lastEvent;
    if (!ev || ev.seq === lastSeqRef.current) return;
    lastSeqRef.current = ev.seq;
    if (ev.kind === 'fed') {
      playSfx('score');
      particlesRef.current.burstSparks(150, 150, '#FACC15', 14, 150);
      particlesRef.current.spawnText(150, 120, '+1 FED!', '#FACC15', 1.05);
    } else if (ev.kind === 'blocked') {
      playSfx('bounce');
      particlesRef.current.burstDust(150, 150, '#CBD5E1', 6);
    } else {
      playSfx('hit');
    }
  }, [view.lastEvent]);

  const handleFire = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'FIRE' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleFire();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleFire]);

  const secsLeft = Math.max(0, Math.ceil((view.timeLimitMs - view.simTimeMs) / 1000));

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="w-full shrink-0 flex items-center justify-between gap-2 text-xs font-bold">
        <span className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-amber-200 font-mono">
          ⏱ {secsLeft}s · Goal {view.goalFeeds}
        </span>
        <div className="flex gap-1.5 overflow-x-auto">
          {view.players.map((p) => (
            <span key={p.id} className="text-[11px] font-mono font-bold" style={{ color: p.color }}>
              {p.emoji}{p.score}
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={300}
          logicalHeight={300}
          className="rounded-3xl border border-amber-500/35 bg-[#12161E]"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        onClick={handleFire}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          const cx = 150;
          const cy = 150;

          // Pedestal ring
          ctx.strokeStyle = 'rgba(251,191,36,0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 66, 0, Math.PI * 2);
          ctx.stroke();

          const k = Math.min(1, dt * 20);
          const sa = smoothAnglesRef.current ?? { pigeon: view.pigeonAngle, blocker: view.blockerAngle };
          const pigeonA = sa.pigeon + Math.atan2(Math.sin(view.pigeonAngle - sa.pigeon), Math.cos(view.pigeonAngle - sa.pigeon)) * k;
          const blockerA = sa.blocker + Math.atan2(Math.sin(view.blockerAngle - sa.blocker), Math.cos(view.blockerAngle - sa.blocker)) * k;
          smoothAnglesRef.current = { pigeon: pigeonA, blocker: blockerA };

          // Pigeon open-beak white aim arc
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, 34, pigeonA - 0.65, pigeonA + 0.65);
          ctx.stroke();

          // Center Pigeon
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.arc(cx, cy, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '32px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🐦', cx, cy);

          // Orbiting Blockers
          for (const off of [0, Math.PI]) {
            const bx = cx + Math.cos(blockerA + off) * 66;
            const by = cy + Math.sin(blockerA + off) * 66;
            ctx.fillStyle = '#78350F';
            ctx.beginPath();
            ctx.arc(bx, by, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Slingshots
          for (const p of view.players) {
            const sx = cx + Math.cos(p.laneAngle) * 118;
            const sy = cy + Math.sin(p.laneAngle) * 118;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(sx, sy, p.id === myPlayerId ? 16 : 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '14px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.emoji, sx, sy);
          }

          // Bread crumbs
          for (const c of view.crumbs) {
            ctx.fillStyle = c.color;
            ctx.beginPath();
            ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleFire}
        className="w-full shrink-0 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 cursor-pointer"
      >
        🥖 FIRE CRUMB <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const feedThePigeonPlugin: GamePlugin<
  PigeonState,
  PigeonState,
  PigeonAction,
  Record<string, never>
> = {
  id: 'feed-the-pigeon',
  name: 'Feed the Pigeon',
  tagline: 'Fire bread crumbs straight into the rotating pigeon’s beak!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap (or Space) to fire a bread crumb from your slingshot toward the center pigeon.',
    'Hit the white open-beak arc for +1! Orbiting blockers bounce crumbs away.',
    'First to 5 feeds (or highest in 40s) wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐦',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialPigeonState(players),
  reduce: (s, a, id) => reducePigeon(s, a, id),
  projectForPlayer: projectPigeon,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getPigeonBotAction,
  getBotMove: (s, id) => getPigeonBotAction(s, id, 'normal'),
  renderBoard: PigeonBoard,
};
