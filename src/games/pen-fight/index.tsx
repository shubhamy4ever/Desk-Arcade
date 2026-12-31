import React, { useEffect, useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_PEN_FIGHT_CONFIG,
  DESK_H,
  DESK_W,
  PEN_SPECS,
  createInitialPenFightState,
  reducePenFight,
  type PenClass,
  type PenFightAction,
  type PenFightConfig,
  type PenFightState,
} from './logic';

const PenFightSettings: React.FC<GameSettingsProps<PenFightConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Mode (4p)</span>
      <div className="flex gap-1">
        {(['ffa', 'teams'] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, mode: m })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.mode === m
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {m === 'ffa' ? 'Free-For-All' : '2v2 Teams'}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Desk Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, deskSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              config.deskSize === sz
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (3+ Big)' : sz}
          </button>
        ))}
      </div>
    </div>
  </div>
);

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (diff < -Math.PI) diff += 2 * Math.PI;
  return a + diff * t;
}

const PenFightBoard: React.FC<GameBoardProps<PenFightState, PenFightAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.pens[view.currentTurnIndex];
  const me = view.pens.find((p) => p.id === myPlayerId);
  const [animating, setAnimating] = useState(false);
  const isMyTurn = active?.id === myPlayerId && !view.winnerId && !animating;
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const aimLineRef = useRef<SVGLineElement | null>(null);
  const aimRef = useRef<{ dx: number; dy: number } | null>(null);
  const penRefs = useRef<Array<SVGGElement | null>>([]);
  const lastPlayedSeqRef = useRef<number>(view.lastShotSeq);

  // TRUE 60-120 FPS zero-re-render physics replay directly via SVG DOM refs!
  useEffect(() => {
    const frames = view.lastFrames;
    if (!frames || frames.length < 2 || view.lastShotSeq === lastPlayedSeqRef.current) {
      return;
    }
    lastPlayedSeqRef.current = view.lastShotSeq;
    setAnimating(true);

    const frameDurationMs = 1000 / 30; // each keyframe = 2 Matter ticks at 60Hz
    const totalDuration = (frames.length - 1) * frameDurationMs;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const clamped = Math.min(elapsed, totalDuration);
      const exactIdx = clamped / frameDurationMs;
      const i0 = Math.floor(exactIdx);
      const i1 = Math.min(frames.length - 1, i0 + 1);
      const alpha = exactIdx - i0;

      for (let p = 0; p < view.pens.length; p++) {
        const el = penRefs.current[p];
        const a = frames[i0]?.[p];
        const b = frames[i1]?.[p];
        if (!el || !a || !b) continue;
        const x = a.x + (b.x - a.x) * alpha;
        const y = a.y + (b.y - a.y) * alpha;
        const ang = lerpAngle(a.angle, b.angle, alpha);
        el.setAttribute('transform', `translate(${x}, ${y}) rotate(${(ang * 180) / Math.PI})`);
        const off = x < 8 || x > (view.deskW || DESK_W) - 8 || y < 8 || y > (view.deskH || DESK_H) - 8;
        el.setAttribute('opacity', off ? '0.35' : '1');
      }

      if (elapsed < totalDuration) {
        rafId = requestAnimationFrame(tick);
      } else {
        setAnimating(false);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      setAnimating(false);
    };
  }, [view.lastShotSeq, view.lastFrames, view.pens.length]);

  const updateAimLine = (dx: number, dy: number, show: boolean) => {
    const line = aimLineRef.current;
    if (!line || !active) return;
    if (!show) {
      line.setAttribute('opacity', '0');
      return;
    }
    line.setAttribute('x1', String(active.x));
    line.setAttribute('y1', String(active.y));
    line.setAttribute('x2', String(active.x + dx * 115));
    line.setAttribute('y2', String(active.y + dy * 115));
    line.setAttribute('opacity', '1');
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isMyTurn) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragStart.current = { x: e.clientX, y: e.clientY };
    aimRef.current = { dx: 0, dy: 0 };
    updateAimLine(0, 0, true);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart.current) return;
    // Direct DOM mutation — ZERO React re-renders while dragging!
    const dx = Math.max(-1, Math.min(1, (dragStart.current.x - e.clientX) / 90));
    const dy = Math.max(-1, Math.min(1, (dragStart.current.y - e.clientY) / 90));
    aimRef.current = { dx, dy };
    updateAimLine(dx, dy, true);
  };

  const onPointerUp = () => {
    const aim = aimRef.current;
    if (dragStart.current && aim && Math.hypot(aim.dx, aim.dy) >= 0.08) {
      dispatch({ type: 'FLICK', dx: aim.dx, dy: aim.dy });
    }
    dragStart.current = null;
    aimRef.current = null;
    updateAimLine(0, 0, false);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full text-xs font-bold text-center shrink-0" style={{ color: active?.color || '#F59E0B' }}>
        {animating ? 'Sliding...' : isMyTurn ? 'Drag back & release to flick your pen!' : view.lastBanner}
      </div>

      {/* Pen Weight Class Picker */}
      {me && !view.winnerId && (
        <div className="flex gap-1.5 w-full shrink-0">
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

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-3xl p-2 flex items-center justify-center"
          style={{
            width: `min(100cqw, calc(100cqh * ${view.deskW || DESK_W} / ${view.deskH || DESK_H}))`,
            height: `min(100cqh, calc(100cqw * ${view.deskH || DESK_H} / ${view.deskW || DESK_W}))`,
          }}
        >
          <svg
            viewBox={`0 0 ${view.deskW || DESK_W} ${view.deskH || DESK_H}`}
            className="w-full h-full rounded-2xl border-4 border-amber-900/60 bg-gradient-to-br from-[#3B2A1E] to-[#271B12] touch-none select-none cursor-crosshair"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Desk grain lines */}
          <line x1="0" y1={(view.deskH || DESK_H) / 2} x2={view.deskW || DESK_W} y2={(view.deskH || DESK_H) / 2} stroke="rgba(255,255,255,0.06)" strokeWidth="2" />
          {/* Zero-re-render aim vector */}
          <line
            ref={aimLineRef}
            stroke="#22D3EE"
            strokeWidth={4}
            strokeDasharray="6 4"
            strokeLinecap="round"
            opacity={0}
            pointerEvents="none"
          />
          {/* Pens animated smoothly via direct SVG transform refs */}
          {view.pens.map((p, idx) => (
            <g
              key={p.id}
              ref={(el) => {
                penRefs.current[idx] = el;
              }}
              transform={`translate(${p.x}, ${p.y}) rotate(${(p.angle * 180) / Math.PI})`}
              opacity={p.offDesk ? 0.3 : 1}
              style={{ willChange: 'transform' }}
            >
              <rect x={-55} y={-7} width={110} height={14} rx={7} fill={p.color} stroke="#0F172A" strokeWidth={2} />
              <rect x={35} y={-5} width={16} height={10} rx={3} fill="#E2E8F0" />
              <circle cx={-48} cy={0} r={3} fill="#0F172A" opacity={0.45} />
            </g>
          ))}
        </svg>
        </div>
      </div>
    </div>
  );
};

export const penFightPlugin: GamePlugin<
  PenFightState,
  PenFightState,
  PenFightAction,
  PenFightConfig
> = {
  id: 'pen-fight',
  name: 'Classroom Pen Fight',
  tagline: 'Drag-and-flick 2–4p Matter.js desk duel with 2v2 teams & pen classes!',
  category: 'physics',
  playStyle: 'silent',
  supports2v2: true,
  rulesSummary: [
    'Play 2–4p Free-For-All or 4p 2v2 Teams (Bottom duo vs Top duo).',
    'Choose your pen weight: Ballpoint (light/fast), Gel (balanced), or Metal Tank (heavy).',
    'Drag back anywhere on the desk and release to flick your pen. Last pen/team standing wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🖊️',
  accentColor: '#FB923C',
  defaultConfig: DEFAULT_PEN_FIGHT_CONFIG,
  createInitialState: createInitialPenFightState,
  reduce: (s, a, id) => reducePenFight(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.pens[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const me = s.pens[s.currentTurnIndex];
    const opp = s.pens.find(
      (p) =>
        p.id !== botId &&
        !p.offDesk &&
        !(s.config.mode === 'teams' && s.pens.length === 4 && p.team === me?.team)
    );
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
  renderSettings: PenFightSettings,
};

