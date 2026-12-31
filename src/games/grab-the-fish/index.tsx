import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialGrabFishState,
  getGrabFishBotAction,
  projectGrabFish,
  reduceGrabFish,
  type GrabFishAction,
  type GrabFishState,
} from './logic';

const GrabFishBoard: React.FC<GameBoardProps<GrabFishState, GrabFishAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(120, 10));
  const lastSeqRef = useRef(view.seq);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'TICK_POND' }), 650);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastBanner.includes('Pufferfish')) {
        playSfx('hit');
        particlesRef.current.spawnRipple(160, 130, '#F43F5E', 65);
      } else if (view.lastBanner.includes('Koi') || view.lastBanner.includes('Goldfish')) {
        playSfx('score');
        particlesRef.current.spawnRipple(160, 130, '#38BDF8', 58);
      }
    }
  }, [view.seq, view.lastBanner]);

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
              {p.score}/{view.targetScore}
            </div>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-center text-xs font-bold text-sky-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={260}
        className="w-full rounded-3xl border border-sky-500/40 bg-[#082032]"
        style={{ aspectRatio: '320 / 260' }}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          ctx.clearRect(0, 0, width, height);
          const cx = width / 2;
          const cy = height / 2;
          // Pond gradient
          const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 118);
          grad.addColorStop(0, '#0EA5E9');
          grad.addColorStop(0.6, '#0369A1');
          grad.addColorStop(1, '#082F49');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, 112, 0, Math.PI * 2);
          ctx.fill();

          // Swimming fish
          for (const f of view.fish) {
            const ang = f.angle + elapsed * f.speed;
            const r = 64 + Math.sin(elapsed * 2 + f.id) * 14;
            const x = cx + Math.cos(ang) * r;
            const y = cy + Math.sin(ang) * r;
            ctx.font = '26px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(f.kind === 'goldfish' ? '🐟' : f.kind === 'koi' ? '🐠' : '🐡', x, y);
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      {/* Quick Tap Fish Buttons */}
      <div className="grid grid-cols-2 gap-2 w-full">
        {view.fish.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={Boolean(view.winnerId)}
            onClick={() => dispatch({ type: 'SNATCH', fishId: f.id })}
            className={`rounded-2xl border py-3 text-sm font-black transition active:scale-95 cursor-pointer ${
              f.kind === 'koi'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : f.kind === 'goldfish'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-rose-500/60 bg-rose-500/15 text-rose-200'
            }`}
          >
            {f.kind === 'koi' ? '🐠 Golden Koi (+2)' : f.kind === 'goldfish' ? '🐟 Goldfish (+1)' : '🐡 Puffer (−1)'}
          </button>
        ))}
      </div>
    </div>
  );
};

export const grabTheFishPlugin: GamePlugin<
  GrabFishState,
  GrabFishState,
  GrabFishAction,
  Record<string, never>
> = {
  id: 'grab-the-fish',
  name: 'Grab the Fish',
  tagline: 'Snatch Goldfish & Golden Koi from the pond — dodge Pufferfish!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap Goldfish (+1) and rare Golden Koi (+2) faster than rivals.',
    'Spiky Pufferfish cost −1 point and stun you briefly.',
    'First to 7 points wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐟',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialGrabFishState(players),
  reduce: (s, a, id) => reduceGrabFish(s, a, id),
  projectForPlayer: projectGrabFish,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getGrabFishBotAction,
  getBotMove: (s, id) => getGrabFishBotAction(s, id, 'normal'),
  renderBoard: GrabFishBoard,
};

