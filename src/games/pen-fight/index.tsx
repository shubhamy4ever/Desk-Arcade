import React, { useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  DESK_H,
  DESK_W,
  PEN_SPECS,
  createInitialPenFightState,
  reducePenFight,
  type PenClass,
  type PenFightAction,
  type PenFightState,
} from './logic';

const PenFightBoard: React.FC<GameBoardProps<PenFightState, PenFightAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.pens[view.currentTurnIndex];
  const me = view.pens.find((p) => p.id === myPlayerId);
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [aim, setAim] = useState<{ dx: number; dy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isMyTurn) return;
    dragStart.current = { x: e.clientX, y: e.clientY };
    setAim({ dx: 0, dy: 0 });
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart.current) return;
    // Drag back to flick forward
    const dx = (dragStart.current.x - e.clientX) / 90;
    const dy = (dragStart.current.y - e.clientY) / 90;
    setAim({ dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) });
  };

  const onPointerUp = () => {
    if (dragStart.current && aim && Math.hypot(aim.dx, aim.dy) >= 0.08) {
      dispatch({ type: 'FLICK', dx: aim.dx, dy: aim.dy });
    }
    dragStart.current = null;
    setAim(null);
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full text-xs font-bold text-center" style={{ color: active?.color || '#F59E0B' }}>
        {isMyTurn ? 'Drag back & release to flick your pen!' : view.lastBanner}
      </div>

      {/* Pen Weight Class Picker */}
      {me && !view.winnerId && (
        <div className="flex gap-1.5 w-full">
          {(['ballpoint', 'gel', 'metal'] as PenClass[]).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => dispatch({ type: 'CHOOSE_CLASS', penClass: cls })}
              className={`flex-1 rounded-xl border py-1.5 text-[10px] font-bold cursor-pointer ${
                me.penClass === cls
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400'
              }`}
            >
              {PEN_SPECS[cls].label.split(' ')[0]}
            </button>
          ))}
        </div>
      )}

      <div className="glass-panel rounded-3xl p-2 w-full flex justify-center">
        <svg
          viewBox={`0 0 ${DESK_W} ${DESK_H}`}
          className="w-full max-w-[340px] rounded-2xl border-4 border-amber-900/60 bg-gradient-to-br from-[#3B2A1E] to-[#271B12] touch-none select-none cursor-crosshair"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Desk grain lines */}
          <line x1="0" y1={DESK_H / 2} x2={DESK_W} y2={DESK_H / 2} stroke="rgba(255,255,255,0.06)" strokeWidth="2" />
          {/* Aim vector */}
          {isMyTurn && aim && active && (
            <line
              x1={active.x}
              y1={active.y}
              x2={active.x + aim.dx * 100}
              y2={active.y + aim.dy * 100}
              stroke="#22D3EE"
              strokeWidth={4}
              strokeDasharray="6 4"
            />
          )}
          {/* Pens */}
          {view.pens.map((p) => (
            <g
              key={p.id}
              transform={`translate(${p.x}, ${p.y}) rotate(${(p.angle * 180) / Math.PI})`}
              opacity={p.offDesk ? 0.3 : 1}
            >
              <rect x={-55} y={-7} width={110} height={14} rx={7} fill={p.color} stroke="#0F172A" strokeWidth={2} />
              <rect x={35} y={-5} width={16} height={10} rx={3} fill="#E2E8F0" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

export const penFightPlugin: GamePlugin<
  PenFightState,
  PenFightState,
  PenFightAction,
  Record<string, never>
> = {
  id: 'pen-fight',
  name: 'Classroom Pen Fight',
  tagline: 'Drag-and-flick Matter.js desk duel with 3 pen weight classes',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Choose your pen weight: Ballpoint (light/fast), Gel (balanced), or Metal Tank (heavy).',
    'Drag back anywhere on the desk and release to flick your pen.',
    'Knock the rival pen off the desk edge to win!',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🖊️',
  accentColor: '#FB923C',
  defaultConfig: {},
  createInitialState: (players) => createInitialPenFightState(players),
  reduce: (s, a, id) => reducePenFight(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.pens[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const me = s.pens[s.currentTurnIndex];
    const opp = s.pens.find((p) => p.id !== botId);
    if (s.winnerId || !me || me.id !== botId || !opp) return null;
    const vx = opp.x - me.x;
    const vy = opp.y - me.y;
    const len = Math.max(1, Math.hypot(vx, vy));
    const power = 0.72 + Math.random() * 0.25;
    return {
      type: 'FLICK',
      dx: Math.max(-1, Math.min(1, (vx / len) * power + (Math.random() - 0.5) * 0.12)),
      dy: Math.max(-1, Math.min(1, (vy / len) * power + (Math.random() - 0.5) * 0.12)),
    };
  },
  renderBoard: PenFightBoard,
};

