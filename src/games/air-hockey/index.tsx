import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialAirHockeyState,
  getAirHockeyBotAction,
  projectAirHockey,
  reduceAirHockey,
  type AirHockeyAction,
  type AirHockeyState,
} from './logic';

const AirHockeyBoard: React.FC<GameBoardProps<AirHockeyState, AirHockeyAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(110, 8));
  const lastGoalRef = useRef(view.lastGoalAt);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM' }), 90);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.lastGoalAt !== lastGoalRef.current && view.lastGoalAt > 0) {
      lastGoalRef.current = view.lastGoalAt;
      playSfx('score');
      particlesRef.current.burstSparks(140, 180, '#22D3EE', 22, 180);
      particlesRef.current.spawnText(140, 160, 'GOAL!', '#22D3EE', 1.25);
    }
  }, [view.lastGoalAt]);

  const sendPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 280;
    const y = ((e.clientY - rect.top) / rect.height) * 360;
    dispatch({ type: 'MOVE_MALLET', x, y });
  };

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-md mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono">
        <span className="text-cyan-300">YOU {view.scores[0]}</span>
        <span className="text-[11px] text-slate-400">FIRST TO {view.targetGoals}</span>
        <span className="text-rose-300">{view.scores[1]} TOP</span>
      </div>

      <div className="text-xs font-bold text-slate-300 text-center">{view.lastBanner}</div>

      <ArcadeCanvas
        logicalWidth={280}
        logicalHeight={360}
        className="w-full max-w-[300px] rounded-3xl border-2 border-cyan-400/50 bg-[#080F1E]"
        style={{ aspectRatio: '280 / 360' }}
        onPointerDown={(e) => { draggingRef.current = true; sendPointer(e); }}
        onPointerMove={(e) => { if (draggingRef.current) sendPointer(e); }}
        onPointerUp={() => { draggingRef.current = false; }}
        onPointerCancel={() => { draggingRef.current = false; }}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          // Ice markings
          ctx.strokeStyle = 'rgba(34,211,238,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, height / 2);
          ctx.lineTo(width, height / 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(width / 2, height / 2, 42, 0, Math.PI * 2);
          ctx.stroke();
          // Goal slots
          ctx.fillStyle = 'rgba(244,63,94,0.38)';
          ctx.fillRect(90, 0, 100, 10);
          ctx.fillStyle = 'rgba(34,211,238,0.38)';
          ctx.fillRect(90, height - 10, 100, 10);

          // Puck trail
          particlesRef.current.trailDot(view.puck.x, view.puck.y, '#FFFFFF', 7, 0.16);
          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          // Mallets
          for (const m of view.mallets) {
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(m.x, m.y, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 3;
            ctx.stroke();
          }

          // Glowing Puck
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(view.puck.x, view.puck.y, 12, 0, Math.PI * 2);
          ctx.fill();
        }}
      />
    </div>
  );
};

export const airHockeyPlugin: GamePlugin<
  AirHockeyState,
  AirHockeyState,
  AirHockeyAction,
  Record<string, never>
> = {
  id: 'air-hockey',
  name: 'Air Hockey',
  tagline: 'Slick neon table — drag your mallet & smash the puck to 5 goals!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Drag your glowing mallet inside your half to block and strike the puck.',
    'First team to 5 goals wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🏒',
  accentColor: '#22D3EE',
  defaultConfig: {},
  createInitialState: (players) => createInitialAirHockeyState(players),
  reduce: (s, a, id) => reduceAirHockey(s, a, id),
  projectForPlayer: projectAirHockey,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getAirHockeyBotAction,
  getBotMove: (s, id) => getAirHockeyBotAction(s, id, 'normal'),
  renderBoard: AirHockeyBoard,
};

