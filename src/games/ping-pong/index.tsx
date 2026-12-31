import React, { useEffect, useRef } from 'react';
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
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Target Points</span>
    <div className="flex gap-1">
      {([5, 7] as const).map((t) => (
        <button
          key={t}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ targetPts: t })}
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
);

const PingPongBoard: React.FC<GameBoardProps<PingPongState, PingPongAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(80, 6));

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM', dtMs: 33 }), 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  const sendX = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dispatch({ type: 'MOVE', x: ((e.clientX - rect.left) / rect.width) * 280 });
  };

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-md mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono">
        <span className="text-emerald-300">BOT {view.scores[0]}</span>
        <span className={`text-[11px] ${view.rallyCount >= 8 ? 'text-amber-300 font-black' : 'text-slate-400'}`}>
          {view.rallyCount >= 8 ? `🔥 RALLY ${view.rallyCount}` : `RALLY ${view.rallyCount}`}
        </span>
        <span className="text-rose-300">{view.scores[1]} TOP</span>
      </div>

      <ArcadeCanvas
        logicalWidth={280}
        logicalHeight={320}
        className="w-full max-w-[300px] rounded-3xl border-2 border-emerald-400/50 bg-[#0A101B]"
        style={{ aspectRatio: '280 / 320' }}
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

          particlesRef.current.trailDot(view.ball.x, view.ball.y, view.rallyCount >= 8 ? '#FACC15' : '#34D399', 5, 0.16);
          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          for (const p of view.paddles) {
            const py = p.team === 0 ? height - 22 : 22;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.roundRect(p.x - 32, py - 6, 64, 12, 6);
            ctx.fill();
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(view.ball.x, view.ball.y, 9, 0, Math.PI * 2);
          ctx.fill();
        }}
      />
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
