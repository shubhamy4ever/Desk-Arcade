import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_PING_PONG_CONFIG,
  createInitialPingPongState,
  getPingPongBotAction,
  projectPingPong,
  reducePingPong,
  type PingPongAction,
  type PingPongConfig,
  type PingPongState,
} from './logic';

const PingPongSettings: React.FC<GameSettingsProps<PingPongConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Target Points</span>
      <div className="flex gap-1">
        {([5, 7] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, targetPts: t })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.targetPts === t
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            First to {t}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Table Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, tableSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              (config.tableSize ?? 'auto') === sz
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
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

const PingPongBoard: React.FC<GameBoardProps<PingPongState, PingPongAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(80, 6));
  const smoothBallRef = useRef<{ x: number; y: number } | null>(null);
  const smoothPaddlesRef = useRef<Record<string, number>>({});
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

  const tw = view.tableW || 280;
  const th = view.tableH || 320;
  const sendX = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dispatch({ type: 'MOVE', x: ((e.clientX - rect.left) / rect.width) * tw });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono shrink-0">
        <span className="text-emerald-300">BOT {view.scores[0]}</span>
        <span className={`text-[11px] ${view.rallyCount >= 8 ? 'text-amber-300 font-black' : 'text-slate-400'}`}>
          {view.rallyCount >= 8 ? `🔥 RALLY ${view.rallyCount}` : `RALLY ${view.rallyCount}`}
        </span>
        <span className="text-rose-300">{view.scores[1]} TOP</span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={tw}
          logicalHeight={th}
          className="rounded-3xl border-2 border-emerald-400/50 bg-[#0A101B]"
          style={{
            width: `min(100cqw, calc(100cqh * ${tw} / ${th}))`,
            height: `min(100cqh, calc(100cqw * ${th} / ${tw}))`,
          }}
        onPointerDown={sendX}
        onPointerMove={(e) => { if (e.buttons === 1 || e.pointerType === 'touch') sendX(e); }}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.setLineDash([6, 8]);
          ctx.strokeStyle = 'rgba(148,163,184,0.28)';
          ctx.beginPath();
          ctx.moveTo(0, height / 2);
          ctx.lineTo(width, height / 2);
          ctx.stroke();
          ctx.setLineDash([]);

          const k = Math.min(1, dt * 26);
          const sb = smoothBallRef.current;
          let bx = view.ball.x;
          let by = view.ball.y;
          if (sb && Math.hypot(view.ball.x - sb.x, view.ball.y - sb.y) < 90) {
            bx = sb.x + (view.ball.x - sb.x) * k;
            by = sb.y + (view.ball.y - sb.y) * k;
          }
          smoothBallRef.current = { x: bx, y: by };

          particlesRef.current.trailDot(bx, by, view.rallyCount >= 8 ? '#FACC15' : '#34D399', 5, 0.14);
          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          for (const p of view.paddles) {
            const py = p.team === 0 ? height - 22 : 22;
            const prevX = smoothPaddlesRef.current[p.id];
            const px = prevX !== undefined && Math.abs(p.x - prevX) < 100 ? prevX + (p.x - prevX) * k : p.x;
            smoothPaddlesRef.current[p.id] = px;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.roundRect(px - 32, py - 6, 64, 12, 6);
            ctx.fill();
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(bx, by, 9, 0, Math.PI * 2);
          ctx.fill();

          if (view.scorePauseMs > 0 && view.scoreOverlay) {
            ctx.fillStyle = 'rgba(11,14,20,0.68)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#FACC15';
            ctx.font = '900 22px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 14);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 18px ui-monospace, monospace';
            ctx.fillText(`${view.scores[0]} — ${view.scores[1]}`, width / 2, height / 2 + 16);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(width / 2 - 70, height / 2 + 38, 140, 5);
            ctx.fillStyle = '#34D399';
            ctx.fillRect(width / 2 - 70, height / 2 + 38, 140 * Math.min(1, view.scorePauseMs / 2800), 5);
          }
        }}
      />
      </div>
    </div>
  );
};

export const pingPongPlugin: GamePlugin<
  PingPongState,
  PingPongState,
  PingPongAction,
  PingPongConfig
> = {
  id: 'ping-pong',
  name: 'Ping Pong',
  tagline: 'Fast spin rallies — +7% speed on every paddle return!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Slide your paddle horizontally. Edge hits angle up to ±55°.',
    'Ball speeds up +7% per return. First to 5 (or 7) points wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🏓',
  accentColor: '#34D399',
  defaultConfig: DEFAULT_PING_PONG_CONFIG,
  createInitialState: createInitialPingPongState,
  reduce: (s, a, id) => reducePingPong(s, a, id),
  projectForPlayer: projectPingPong,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getPingPongBotAction,
  getBotMove: (s, id) => getPingPongBotAction(s, id, 'normal'),
  renderBoard: PingPongBoard,
  renderSettings: PingPongSettings,
};
