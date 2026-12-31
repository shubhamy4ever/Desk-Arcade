import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_FOOTBALL_CONFIG,
  createInitialFootballState,
  getFootballBotAction,
  projectFootball,
  reduceFootball,
  type FootballAction,
  type FootballConfig,
  type FootballState,
} from './logic';

const FootballSettings: React.FC<GameSettingsProps<FootballConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Goal Target</span>
    <div className="flex gap-1">
      {([3, 5] as const).map((g) => (
        <button
          key={g}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ targetGoals: g })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.targetGoals === g
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          First to {g}
        </button>
      ))}
    </div>
  </div>
);

const FootballBoard: React.FC<GameBoardProps<FootballState, FootballAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(140, 10));
  const lastGoalRef = useRef(0);
  const smoothBallRef = useRef<{ x: number; y: number } | null>(null);
  const smoothPlayersRef = useRef<Record<string, { x: number; y: number; angle: number }>>({});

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
    if (view.lastGoalSeq !== lastGoalRef.current && view.lastGoalSeq > 0) {
      lastGoalRef.current = view.lastGoalSeq;
      playSfx('score');
      particlesRef.current.burstConfetti(160, 110, 32);
      particlesRef.current.spawnText(160, 95, 'GOAL!', '#FACC15', 1.3);
    }
  }, [view.lastGoalSeq]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        playSfx('hit');
        dispatch({ type: 'SPRINT_DOWN' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'SPRINT_UP' });
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [dispatch]);

  const secsLeft = Math.max(0, Math.ceil((view.timeLimitMs - view.simTimeMs) / 1000));

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-xl mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono shrink-0">
        <span className="text-cyan-300">L {view.scores[0]}</span>
        <span className="text-[11px] text-slate-400">
          {view.simTimeMs >= view.timeLimitMs ? 'GOLDEN GOAL' : `⏱ ${secsLeft}s`} · TO {view.config.targetGoals}
        </span>
        <span className="text-rose-300">{view.scores[1]} R</span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={320}
          logicalHeight={220}
          className="rounded-3xl border-2 border-emerald-500/50 bg-[#072B1F]"
          style={{
            width: 'min(100cqw, calc(100cqh * 320 / 220))',
            height: 'min(100cqh, calc(100cqw * 220 / 320))',
          }}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          // Striped pitch
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#065F46' : '#047857';
            ctx.fillRect((i * width) / 8, 0, width / 8, height);
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.32)';
          ctx.lineWidth = 2;
          ctx.strokeRect(8, 8, width - 16, height - 16);
          ctx.beginPath();
          ctx.moveTo(width / 2, 8);
          ctx.lineTo(width / 2, height - 8);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(width / 2, height / 2, 28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(34,211,238,0.3)';
          ctx.fillRect(0, 64, 12, 92);
          ctx.fillStyle = 'rgba(244,63,94,0.3)';
          ctx.fillRect(width - 12, 64, 12, 92);

          const k = Math.min(1, dt * 22);
          for (const p of view.players) {
            const sp = smoothPlayersRef.current[p.id];
            let sx = p.x;
            let sy = p.y;
            let sa = p.angle;
            if (sp && Math.hypot(p.x - sp.x, p.y - sp.y) < 80) {
              sx = sp.x + (p.x - sp.x) * k;
              sy = sp.y + (p.y - sp.y) * k;
              const da = Math.atan2(Math.sin(p.angle - sp.angle), Math.cos(p.angle - sp.angle));
              sa = sp.angle + da * k;
            }
            smoothPlayersRef.current[p.id] = { x: sx, y: sy, angle: sa };

            // Direction chevron
            const ax = sx + Math.cos(sa) * 24;
            const ay = sy + Math.sin(sa) * 24;
            ctx.strokeStyle = p.sprinting ? '#FACC15' : '#FFFFFF';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(ax, ay);
            ctx.stroke();

            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(sx, sy, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          const sb = smoothBallRef.current;
          let bx = view.ball.x;
          let by = view.ball.y;
          if (sb && Math.hypot(view.ball.x - sb.x, view.ball.y - sb.y) < 80) {
            bx = sb.x + (view.ball.x - sb.x) * k;
            by = sb.y + (view.ball.y - sb.y) * k;
          }
          smoothBallRef.current = { x: bx, y: by };

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(bx, by, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0B0E14';
          ctx.lineWidth = 2;
          ctx.stroke();

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          if (view.scorePauseMs > 0 && view.scoreOverlay) {
            ctx.fillStyle = 'rgba(11,14,20,0.68)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#FACC15';
            ctx.font = '900 22px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 12);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 18px ui-monospace, monospace';
            ctx.fillText(`${view.scores[0]} — ${view.scores[1]}`, width / 2, height / 2 + 16);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(width / 2 - 70, height / 2 + 36, 140, 5);
            ctx.fillStyle = '#10B981';
            ctx.fillRect(width / 2 - 70, height / 2 + 36, 140 * Math.min(1, view.scorePauseMs / 3000), 5);
          }
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onPointerDown={(e) => { e.preventDefault(); playSfx('hit'); dispatch({ type: 'SPRINT_DOWN' }); }}
        onPointerUp={(e) => { e.preventDefault(); dispatch({ type: 'SPRINT_UP' }); }}
        onPointerCancel={() => dispatch({ type: 'SPRINT_UP' })}
        className="w-full shrink-0 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] py-4 sm:py-5 text-lg font-black text-slate-950 select-none touch-none cursor-pointer"
      >
        ⚽ HOLD TO SPRINT &amp; KICK! <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const footballChallengePlugin: GamePlugin<
  FootballState,
  FootballState,
  FootballAction,
  FootballConfig
> = {
  id: 'football-challenge',
  name: 'Football Challenge',
  tagline: 'Spin clockwise, HOLD to sprint & kick — first to 3/5 (or Golden Goal)!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Released: spins clockwise in place. Hold: sprints forward & kicks ball hard!',
    'First team to 3 (or 5) goals wins; ties at 90s trigger Golden Goal overtime.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚽',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_FOOTBALL_CONFIG,
  createInitialState: createInitialFootballState,
  reduce: (s, a, id) => reduceFootball(s, a, id),
  projectForPlayer: projectFootball,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getFootballBotAction,
  getBotMove: (s, id) => getFootballBotAction(s, id, 'normal'),
  renderBoard: FootballBoard,
  renderSettings: FootballSettings,
};
