import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem, ScreenShakeController } from '../../engines/fx';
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
    <span className="text-slate-300">Goal Score</span>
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
  const particlesRef = useRef(new ParticleSystem(150, 12));
  const shakeRef = useRef(new ScreenShakeController());
  const lastSeqRef = useRef(0);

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
    if (ev.kind === 'normal') {
      playSfx('score');
      particlesRef.current.spawnRipple(160, 150, '#FACC15', 85);
      particlesRef.current.burstSparks(160, 150, '#FACC15', 16, 150);
    } else if (ev.kind === 'bomb') {
      playSfx('explosion');
      shakeRef.current.kick(14);
      particlesRef.current.spawnShockwave(160, 150, '#EF4444', 100);
      particlesRef.current.burstSparks(160, 150, '#FB7185', 22, 190);
    } else if (ev.kind === 'miss') {
      playSfx('error');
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
  const isBomb = view.phase === 'active' && view.currentFish === 'bomb';
  const isNormal = view.phase === 'active' && view.currentFish === 'normal';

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
              {p.score}/{view.config.goalFish}
            </div>
          </div>
        ))}
      </div>

      {/* Clear Single-Fish Status Banner */}
      <div
        className={`w-full rounded-2xl border px-3 py-1.5 text-center text-xs font-black ${
          isBomb
            ? 'border-rose-400 bg-rose-500/20 text-rose-200 animate-pulse'
            : isNormal
              ? 'border-amber-400 bg-amber-500/20 text-amber-100'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-100'
        }`}
      >
        {view.phase === 'pause' && view.lastEvent
          ? view.lastEvent.text
          : isBomb
            ? '💣 BAD BOMB FISH — DO NOT GRAB (−2)!'
            : isNormal
              ? '🐟 FISH IN BOWL — GRAB FIRST (+1)!'
              : 'Wait for a fish to pop up…'}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={300}
        className="w-full max-w-[330px] rounded-3xl border-4 border-amber-900 bg-[#082032] cursor-pointer"
        style={{ aspectRatio: '320 / 300' }}
        onClick={handlePaw}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);
          const cx = width / 2;
          const cy = height / 2;
          const pondR = 112;

          // Pond water gradient
          const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, pondR);
          grad.addColorStop(0, isBomb ? '#7F1D1D' : '#0EA5E9');
          grad.addColorStop(1, isBomb ? '#3B0712' : '#075985');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, pondR, 0, Math.PI * 2);
          ctx.fill();

          // Gentle water ripples while waiting
          if (view.phase === 'waiting') {
            const rr = 22 + ((elapsed * 45) % 68);
            ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.35 - rr / 220)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Single Center Fish!
          if (view.phase === 'active' && view.currentFish) {
            const bob = Math.sin(elapsed * 8) * 5;
            if (view.currentFish === 'bomb') {
              // Bad Burned / Bomb Fish with red warning aura
              ctx.strokeStyle = '#EF4444';
              ctx.lineWidth = 5;
              ctx.beginPath();
              ctx.arc(cx, cy, 42 + Math.sin(elapsed * 16) * 4, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = 'rgba(24,24,27,0.88)';
              ctx.beginPath();
              ctx.arc(cx, cy, 34, 0, Math.PI * 2);
              ctx.fill();
              ctx.font = '44px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('🐡', cx, cy + bob * 0.4);
              ctx.font = '24px serif';
              ctx.fillText('💣', cx + 22, cy - 22);
              ctx.fillStyle = '#FCA5A5';
              ctx.font = '900 12px ui-sans-serif, system-ui';
              ctx.fillText('−2 BURN!', cx, cy + 46);
            } else {
              // Bright Normal Fish (+1)
              ctx.strokeStyle = '#FACC15';
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(cx, cy, 40, 0, Math.PI * 2);
              ctx.stroke();
              ctx.font = '50px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('🐟', cx, cy + bob);
              ctx.fillStyle = '#FEF08A';
              ctx.font = '900 12px ui-sans-serif, system-ui';
              ctx.fillText('+1 GRAB!', cx, cy + 46);
            }
          }

          // Cat Paws around the rim shooting directly to center!
          for (const p of view.players) {
            const ext = p.pawTimerMs > 0 ? Math.sin((p.pawTimerMs / 420) * Math.PI) : 0;
            const rimR = pondR + 12;
            const reachR = rimR - ext * (rimR - 18);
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

            ctx.fillStyle = view.simTimeMs < p.stunnedUntilMs ? '#EF4444' : '#FFFFFF';
            ctx.beginPath();
            ctx.arc(ex, ey, 11, 0, Math.PI * 2);
            ctx.fill();
            if (p.pawGrabbed) {
              ctx.font = '18px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(p.pawGrabbed === 'bomb' ? '💥' : '🐟', ex, ey);
            }
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          // Pause result banner between rounds
          if (view.phase === 'pause' && view.lastEvent) {
            ctx.fillStyle = 'rgba(11,14,20,0.68)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = view.lastEvent.kind === 'bomb' ? '#FB7185' : '#FACC15';
            ctx.font = '900 18px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              view.lastEvent.kind === 'bomb' ? '💥 BURNED! −2' : '🐟 +1 CAUGHT!',
              cx,
              cy - 10
            );
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '700 12px ui-sans-serif, system-ui';
            ctx.fillText(view.lastEvent.text.replace(/^[🐟💥]\s*/, ''), cx, cy + 16);
          }
          ctx.restore();
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId) || stunned || view.phase === 'pause'}
        onClick={handlePaw}
        className={`w-full rounded-2xl py-4 text-base font-black transition active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
          stunned
            ? 'bg-rose-950 border-2 border-rose-500 text-rose-200'
            : isBomb
              ? 'bg-rose-600/40 border-2 border-rose-400 text-rose-200'
              : isNormal
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.4)]'
                : 'bg-sky-500/80 hover:bg-sky-400 text-slate-950'
        }`}
      >
        {stunned
          ? '😵 STUNNED!'
          : isBomb
            ? '⚠️ HOLD BACK — BOMB FISH!'
            : isNormal
              ? '🐾 GRAB NOW! (+1)'
              : '🐾 READY…'}{' '}
        <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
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
  tagline: 'One fish pops at a time — first to snatch gets +1, bomb fish burns −2!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Wait for ONE fish to appear in the center bowl at a random time.',
    'Normal fish (🐟): first player to tap grabs it (+1)!',
    'Bad Bomb fish (🐡💣): DO NOT grab — tapping burns you for −2 & stuns 1.8s!',
    'First to 3 (or 5) points wins!',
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
