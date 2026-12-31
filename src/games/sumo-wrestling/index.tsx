import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import {
  ArcadeCanvas,
  HitStopController,
  ParticleSystem,
  ScreenShakeController,
} from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SUMO_CONFIG,
  createInitialSumoState,
  getSumoBotAction,
  projectSumo,
  reduceSumo,
  type SumoAction,
  type SumoConfig,
  type SumoState,
} from './logic';

const SumoSettings: React.FC<GameSettingsProps<SumoConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-1">
        {([3, 5] as const).map((b) => (
          <button
            key={b}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, bestOf: b })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.bestOf === b
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Best of {b}
          </button>
        ))}
      </div>
      <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          disabled={disabled}
          checked={config.teams2v2}
          onChange={(e) => onChange({ ...config, teams2v2: e.target.checked })}
          className="accent-amber-400"
        />
        2v2 Teams
      </label>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Dohyo Ring Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, ringSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              (config.ringSize ?? 'auto') === sz
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (3+)' : sz}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const SumoBoard: React.FC<GameBoardProps<SumoState, SumoAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(150, 12));
  const shakeRef = useRef(new ScreenShakeController());
  const hitStopRef = useRef(new HitStopController());
  const lastColRef = useRef(0);
  const smoothWrestlersRef = useRef<Record<string, { x: number; y: number; angle: number }>>({});
  const lastPauseRef = useRef(false);

  useEffect(() => {
    const active = view.scorePauseMs > 0;
    if (active && !lastPauseRef.current) {
      playSfx('score');
    }
    lastPauseRef.current = active;
  }, [view.scorePauseMs]);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'STEP_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.lastCollisionSeq !== lastColRef.current && view.lastCollisionSeq > 0) {
      lastColRef.current = view.lastCollisionSeq;
      playSfx('hit');
      hitStopRef.current.trigger(0.035);
      shakeRef.current.kick(10);
      particlesRef.current.spawnShockwave(160, 160, '#FBBF24', 90);
      particlesRef.current.burstDust(160, 160, '#FDE68A', 12);
    }
  }, [view.lastCollisionSeq]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        playSfx('bounce');
        dispatch({ type: 'CHARGE_DOWN' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'CHARGE_UP' });
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [dispatch]);

  const shrinking = view.simTimeMs > 22000;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full shrink-0">
        {view.wrestlers.map((w) => (
          <div
            key={w.id}
            className={`rounded-xl border px-2 py-1 text-center bg-slate-900/70 ${w.alive ? '' : 'opacity-40'}`}
            style={{ borderColor: w.id === myPlayerId ? w.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: w.color }}>
              {w.emoji} {w.nickname}
            </div>
            <div className="text-[11px] font-mono font-black text-white">
              {'🏆'.repeat(w.wins) || '0W'}
            </div>
          </div>
        ))}
      </div>

      <div className="w-full shrink-0 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-center text-xs font-bold text-amber-100">
        Round {view.round} {shrinking ? '· ⚠️ RING SHRINKING!' : ''} · {view.lastBanner}
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={view.arenaSize || 320}
          logicalHeight={view.arenaSize || 320}
          className="rounded-3xl border border-amber-500/40 bg-[#1A130D]"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        onFrame={({ ctx, width, height, dt }) => {
          hitStopRef.current.update(dt);
          ctx.clearRect(0, 0, width, height);
          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          ctx.fillStyle = '#291D12';
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#D6A468';
          ctx.beginPath();
          ctx.arc(width / 2, height / 2, view.ringRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = shrinking ? '#EF4444' : '#7C2D12';
          ctx.lineWidth = shrinking ? 10 : 8;
          ctx.stroke();

          const k = Math.min(1, dt * 22);
          for (const w of view.wrestlers) {
            if (!w.alive) continue;
            const sw = smoothWrestlersRef.current[w.id];
            let sx = w.x;
            let sy = w.y;
            let sa = w.angle;
            if (sw && Math.hypot(w.x - sw.x, w.y - sw.y) < 80) {
              sx = sw.x + (w.x - sw.x) * k;
              sy = sw.y + (w.y - sw.y) * k;
              const da = Math.atan2(Math.sin(w.angle - sw.angle), Math.cos(w.angle - sw.angle));
              sa = sw.angle + da * k;
            }
            smoothWrestlersRef.current[w.id] = { x: sx, y: sy, angle: sa };

            const ax = sx + Math.cos(sa) * (w.radius + 11);
            const ay = sy + Math.sin(sa) * (w.radius + 11);
            ctx.strokeStyle = w.charging ? '#FFFFFF' : w.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(ax, ay);
            ctx.stroke();

            ctx.fillStyle = w.color;
            ctx.beginPath();
            ctx.arc(sx, sy, w.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#0B0E14';
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.font = '18px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(w.emoji, sx, sy);
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          if (view.scorePauseMs > 0 && view.scoreOverlay) {
            ctx.fillStyle = 'rgba(11,14,20,0.72)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#FBBF24';
            ctx.font = '900 20px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 10);
            ctx.fillStyle = '#F8FAFC';
            ctx.font = '700 12px ui-sans-serif, system-ui';
            ctx.fillText('NEXT BOUT IN…', width / 2, height / 2 + 16);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(width / 2 - 70, height / 2 + 34, 140, 5);
            ctx.fillStyle = '#FBBF24';
            ctx.fillRect(width / 2 - 70, height / 2 + 34, 140 * Math.min(1, view.scorePauseMs / 3000), 5);
          }
          ctx.restore();
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onPointerDown={(e) => {
          e.preventDefault();
          playSfx('bounce');
          dispatch({ type: 'CHARGE_DOWN' });
        }}
        onPointerUp={(e) => {
          e.preventDefault();
          dispatch({ type: 'CHARGE_UP' });
        }}
        onPointerCancel={() => dispatch({ type: 'CHARGE_UP' })}
        className="w-full shrink-0 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] py-4 sm:py-5 text-lg font-black text-slate-950 select-none touch-none cursor-pointer"
      >
        💪 HOLD TO CHARGE! <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const sumoWrestlingPlugin: GamePlugin<
  SumoState,
  SumoState,
  SumoAction,
  SumoConfig
> = {
  id: 'sumo-wrestling',
  name: 'Sumo Wrestling',
  tagline: 'Spin clockwise, HOLD to charge & shove rivals out of the Dohyo!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Released: auto-spins clockwise. Press: explosive forward shove burst!',
    'Keep holding to sprint straight forward. Ring shrinks after 22s.',
    'Best of 3 (or 5) rounds. Supports FFA & 2v2!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🤼',
  accentColor: '#F59E0B',
  defaultConfig: DEFAULT_SUMO_CONFIG,
  createInitialState: createInitialSumoState,
  reduce: (s, a, id) => reduceSumo(s, a, id),
  projectForPlayer: projectSumo,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSumoBotAction,
  getBotMove: (s, id) => getSumoBotAction(s, id, 'normal'),
  renderBoard: SumoBoard,
  renderSettings: SumoSettings,
};
