import React, { useCallback, useEffect, useRef } from 'react';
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
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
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
  const lastColRef = useRef(view.lastCollisionAt);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM' }), 180);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.lastCollisionAt !== lastColRef.current && view.lastCollisionAt > 0) {
      lastColRef.current = view.lastCollisionAt;
      playSfx('hit');
      shakeRef.current.kick(10);
      hitStopRef.current.trigger(0.035);
      particlesRef.current.spawnShockwave(160, 160, '#FBBF24', 90);
      particlesRef.current.burstDust(160, 160, '#FDE68A', 12);
    }
  }, [view.lastCollisionAt]);

  const handleCharge = useCallback(() => {
    if (view.winnerId) return;
    playSfx('bounce');
    dispatch({ type: 'CHARGE' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleCharge();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleCharge]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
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

      <div className="w-full rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-center text-xs font-bold text-amber-100">
        Round {view.round} · {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={320}
        className="w-full max-w-[340px] aspect-square rounded-3xl border border-amber-500/40 bg-[#1A130D]"
        onClick={handleCharge}
        onFrame={({ ctx, width, height, dt }) => {
          hitStopRef.current.update(dt);
          ctx.clearRect(0, 0, width, height);

          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          // Tatami mat background
          ctx.fillStyle = '#291D12';
          ctx.fillRect(0, 0, width, height);

          // Shrinking Sumo Dohyo Ring
          ctx.fillStyle = '#D6A468';
          ctx.beginPath();
          ctx.arc(160, 160, view.ringRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#7C2D12';
          ctx.lineWidth = 8;
          ctx.stroke();

          // Inner starting lines
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(138, 146);
          ctx.lineTo(138, 174);
          ctx.moveTo(182, 146);
          ctx.lineTo(182, 174);
          ctx.stroke();

          // Render Wrestlers
          for (const w of view.wrestlers) {
            if (!w.alive) continue;
            // Facing indicator arrow
            const ax = w.x + Math.cos(w.angle) * (w.radius + 10);
            const ay = w.y + Math.sin(w.angle) * (w.radius + 10);
            ctx.strokeStyle = w.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(w.x, w.y);
            ctx.lineTo(ax, ay);
            ctx.stroke();

            ctx.fillStyle = w.color;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#0B0E14';
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.font = '18px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(w.emoji, w.x, w.y);
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
          ctx.restore();
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleCharge}
        className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.3)] cursor-pointer"
      >
        💪 CHARGE! <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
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
  tagline: 'Auto-rotating tatami duel — charge & knock rivals out of the shrinking ring!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Wrestlers slowly auto-rotate inside the tatami ring.',
    'Tap CHARGE (or Space) to dash forward and slam opponents out!',
    'The ring shrinks as the bout intensifies. Supports FFA and 2v2!',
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

