import React, { useEffect, useRef } from 'react';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialPingPongState,
  getPingPongBotAction,
  projectPingPong,
  reducePingPong,
  type PingPongAction,
  type PingPongState,
} from './logic';

const PingPongBoard: React.FC<GameBoardProps<PingPongState, PingPongAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(80, 6));

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM' }), 85);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  const sendX = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dispatch({ type: 'MOVE', x: ((e.clientX - rect.left) / rect.width) * 280 });
  };

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-md mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono">
        <span className="text-emerald-300">YOU {view.scores[0]}</span>
        <span className="text-[11px] text-slate-400">FIRST TO {view.targetPts}</span>
        <span className="text-rose-300">{view.scores[1]} TOP</span>
      </div>

      <div className="text-xs font-bold text-slate-300 text-center">{view.lastBanner}</div>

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

          particlesRef.current.trailDot(view.ball.x, view.ball.y, '#34D399', 5, 0.14);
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
  Record<string, never>
> = {
  id: 'ping-pong',
  name: 'Neon Ping Pong',
  tagline: 'Fast spin-based paddle rallies — ball accelerates on every return!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Slide your paddle left/right to return the glowing ball.',
    'Edge hits add spin and speed. First team to 7 points wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🏓',
  accentColor: '#34D399',
  defaultConfig: {},
  createInitialState: (players) => createInitialPingPongState(players),
  reduce: (s, a, id) => reducePingPong(s, a, id),
  projectForPlayer: projectPingPong,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getPingPongBotAction,
  getBotMove: (s, id) => getPingPongBotAction(s, id, 'normal'),
  renderBoard: PingPongBoard,
};

