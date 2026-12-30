import React, { useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  CARROM_SIZE,
  POCKETS,
  createInitialCarromState,
  reduceCarrom,
  type CarromAction,
  type CarromState,
} from './logic';

const CarromBoard: React.FC<GameBoardProps<CarromState, CarromAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const baselineY = active?.team === 0 ? CARROM_SIZE - 56 : 56;
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [aim, setAim] = useState<{ dx: number; dy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isMyTurn) return;
    dragStart.current = { x: e.clientX, y: e.clientY };
    setAim({ dx: 0, dy: 0 });
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart.current) return;
    setAim({
      dx: Math.max(-1, Math.min(1, (dragStart.current.x - e.clientX) / 90)),
      dy: Math.max(-1, Math.min(1, (dragStart.current.y - e.clientY) / 90)),
    });
  };
  const onPointerUp = () => {
    if (dragStart.current && aim && Math.hypot(aim.dx, aim.dy) >= 0.08) {
      dispatch({ type: 'SHOOT', dx: aim.dx, dy: aim.dy });
    }
    dragStart.current = null;
    setAim(null);
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full text-xs font-bold text-center" style={{ color: active?.color || '#F59E0B' }}>
        {view.lastBanner}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs">
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-amber-300">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-2 w-full flex justify-center">
        <svg
          viewBox={`0 0 ${CARROM_SIZE} ${CARROM_SIZE}`}
          className="w-full max-w-[360px] rounded-2xl border-8 border-amber-950 bg-[#D7B98E] touch-none select-none cursor-crosshair"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Pockets */}
          {POCKETS.map(([px, py], i) => (
            <circle key={i} cx={px} cy={py} r={20} fill="#18120C" />
          ))}
          {/* Center circle */}
          <circle cx={CARROM_SIZE / 2} cy={CARROM_SIZE / 2} r={52} fill="none" stroke="#8C5A34" strokeWidth={2} />
          {/* Aim line */}
          {isMyTurn && aim && (
            <line
              x1={view.strikerX}
              y1={baselineY}
              x2={view.strikerX + aim.dx * 110}
              y2={baselineY + aim.dy * 110}
              stroke="#0EA5E9"
              strokeWidth={3.5}
              strokeDasharray="6 4"
            />
          )}
          {/* Coins */}
          {view.coins.filter((c) => !c.pocketed).map((c) => (
            <circle
              key={c.id}
              cx={c.x}
              cy={c.y}
              r={11}
              fill={c.kind === 'queen' ? '#E11D48' : c.kind === 'white' ? '#F8FAFC' : '#1E293B'}
              stroke="#451A03"
              strokeWidth={1.5}
            />
          ))}
          {/* Striker */}
          <circle
            cx={view.strikerX}
            cy={baselineY}
            r={14}
            fill="#38BDF8"
            stroke="#0F172A"
            strokeWidth={2.5}
          />
        </svg>
      </div>

      {isMyTurn && (
        <div className="w-full px-2 space-y-1">
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>Striker Position</span>
            <span>Drag back on board to shoot</span>
          </div>
          <input
            type="range"
            min={70}
            max={CARROM_SIZE - 70}
            value={view.strikerX}
            onChange={(e) => dispatch({ type: 'SLIDE_STRIKER', x: Number(e.target.value) })}
            className="w-full accent-cyan-400"
          />
        </div>
      )}
    </div>
  );
};

export const carromPlugin: GamePlugin<CarromState, CarromState, CarromAction, Record<string, never>> = {
  id: 'carrom',
  name: 'Carrom',
  tagline: 'Baseline striker, Matter.js coin collisions, Queen + Cover & foul rule',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Slide the striker along your baseline, then drag back on the board to aim & shoot.',
    'White coins = 2 pts, Black = 1 pt, Queen (covered by pocketing another coin) = +3 pts.',
    'Pocketing the striker causes a −1 pt foul.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚪',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialCarromState(players),
  reduce: (s, a, id) => reduceCarrom(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const active = s.players[s.currentTurnIndex];
    if (s.winnerId || !active || active.id !== botId) return null;
    const targets = s.coins.filter((c) => !c.pocketed);
    if (targets.length === 0) return null;
    const baselineY = active.team === 0 ? CARROM_SIZE - 56 : 56;
    const pick = targets.find((c) => c.kind === 'queen') ?? targets[Math.floor(Math.random() * targets.length)];
    const vx = pick.x - s.strikerX;
    const vy = pick.y - baselineY;
    const len = Math.max(1, Math.hypot(vx, vy));
    return {
      type: 'SHOOT',
      dx: Math.max(-1, Math.min(1, vx / len + (Math.random() - 0.5) * 0.14)),
      dy: Math.max(-1, Math.min(1, vy / len + (Math.random() - 0.5) * 0.14)),
    };
  },
  renderBoard: CarromBoard,
};

