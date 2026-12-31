import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_GRAB_FISH_CONFIG,
  createInitialGrabFishState,
  getGrabFishBotAction,
  projectGrabFish,
  reduceGrabFish,
  type GrabFishAction,
  type GrabFishConfig,
  type GrabFishState,
} from './logic';

const GrabFishSettings: React.FC<GameSettingsProps<GrabFishConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Goal Goldfish</span>
    <div className="flex gap-1">
      {([3, 5] as const).map((g) => (
        <button
          key={g}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ goalFish: g })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.goalFish === g
              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          First to {g}
        </button>
      ))}
    </div>
  </div>
);

const GrabFishBoard: React.FC<GameBoardProps<GrabFishState, GrabFishAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(130, 12));
  const lastSeqRef = useRef(0);
  const smoothFishRef = useRef<Record<number, number>>({});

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
    if (ev.kind === 'goldfish') {
      playSfx('score');
      particlesRef.current.spawnRipple(160, 150, '#FACC15', 75);
      particlesRef.current.spawnText(160, 130, '+1 FISH!', '#FACC15', 1.1);
    } else if (ev.kind === 'puffer') {
      playSfx('buzzer');
      particlesRef.current.spawnShockwave(160, 150, '#A855F7', 80);
      particlesRef.current.spawnText(160, 130, 'PUFFER! −1', '#F43F5E', 1.0);
    } else {
      playSfx('tap');
    }
  }, [view.lastEvent]);

  const handlePaw = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'SHOOT_PAW' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handlePaw();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePaw]);

  const me = view.players.find((p) => p.id === myPlayerId);
  const stunned = Boolean(me && view.simTimeMs < me.stunnedUntilMs);

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2 py-1 text-center bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">
              {'🐟'.repeat(p.score) || `${p.score}/${view.config.goalFish}`}
            </div>
          </div>
        ))}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={300}
        className="w-full max-w-[330px] rounded-3xl border-4 border-amber-900 bg-[#082032]"
        style={{ aspectRatio: '320 / 300' }}
        onClick={handlePaw}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          const cx = width / 2;
          const cy = height / 2;
          const pondR = 114;
          const trackR = 72;

          // Pond water
          const grad = ctx.createRadialGradient(cx, cy, 14, cx, cy, pondR);
          grad.addColorStop(0, '#0EA5E9');
          grad.addColorStop(1, '#075985');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, pondR, 0, Math.PI * 2);
          ctx.fill();

          // Swim track guide
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.arc(cx, cy, trackR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Swimming Fish
          const k = Math.min(1, dt * 20);
          for (const f of view.fish) {
            const prev = smoothFishRef.current[f.id] ?? f.angle;
            const da = Math.atan2(Math.sin(f.angle - prev), Math.cos(f.angle - prev));
            const sa = prev + da * k;
            smoothFishRef.current[f.id] = sa;
            const fx = cx + Math.cos(sa) * trackR;
            const fy = cy + Math.sin(sa) * trackR;
            ctx.font = '26px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(f.kind === 'goldfish' ? '🐟' : '🐡', fx, fy);
          }

          // Cat Paws around the rim
          for (const p of view.players) {
            let ext = 0;
            if (p.pawTimerMs > 0) {
              if (p.pawTimerMs <= 140) ext = p.pawTimerMs / 140;
              else if (p.pawTimerMs <= 200) ext = 1;
              else ext = Math.max(0, 1 - (p.pawTimerMs - 200) / 180);
            }
            const rimR = pondR + 12;
            const reachR = rimR - ext * (rimR - trackR);
            const sx = cx + Math.cos(p.laneAngle) * rimR;
            const sy = cy + Math.sin(p.laneAngle) * rimR;
            const ex = cx + Math.cos(p.laneAngle) * reachR;
            const ey = cy + Math.sin(p.laneAngle) * reachR;

            ctx.strokeStyle = p.color;
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(ex, ey);
            ctx.stroke();

            ctx.fillStyle = view.simTimeMs < p.stunnedUntilMs ? '#A855F7' : '#FFFFFF';
            ctx.beginPath();
            ctx.arc(ex, ey, 11, 0, Math.PI * 2);
            ctx.fill();
            if (p.pawGrabbed) {
              ctx.font = '18px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(p.pawGrabbed === 'goldfish' ? '🐟' : '🐡', ex, ey);
            }
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId) || stunned}
        onClick={handlePaw}
        className={`w-full rounded-2xl py-4 text-base font-black transition active:scale-[0.98] cursor-pointer ${
          stunned
            ? 'bg-purple-950 border-2 border-purple-500 text-purple-200'
            : 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.3)]'
        }`}
      >
        {stunned ? '😵 STUNNED BY PUFFERFISH!' : '🐾 SHOOT PAW!'}
      </button>
    </div>
  );
};

export const grabTheFishPlugin: GamePlugin<
  GrabFishState,
  GrabFishState,
  GrabFishAction,
  GrabFishConfig
> = {
  id: 'grab-the-fish',
  name: 'Grab the Fish',
  tagline: 'Shoot your cat paw inward to snag Goldfish — dodge Pufferfish!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap (or Space) to shoot your cat paw into the swimming track.',
    'Snag Goldfish (+1). Hitting spiky Pufferfish stuns you for 1.8s & costs −1 fish.',
    'First to 3 (or 5) Goldfish wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐟',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_GRAB_FISH_CONFIG,
  createInitialState: createInitialGrabFishState,
  reduce: (s, a, id) => reduceGrabFish(s, a, id),
  projectForPlayer: projectGrabFish,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getGrabFishBotAction,
  getBotMove: (s, id) => getGrabFishBotAction(s, id, 'normal'),
  renderBoard: GrabFishBoard,
  renderSettings: GrabFishSettings,
};
