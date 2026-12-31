import React, { useEffect, useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  CARROM_SIZE,
  DEFAULT_CARROM_CONFIG,
  createInitialCarromState,
  makeCarromPockets,
  reduceCarrom,
  type CarromAction,
  type CarromConfig,
  type CarromState,
} from './logic';

const CarromSettings: React.FC<GameSettingsProps<CarromConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between gap-2 text-xs">
    <span className="text-slate-300">Board Size</span>
    <div className="flex gap-1">
      {(['auto', 'standard', 'large'] as const).map((sz) => (
        <button
          key={sz}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ boardSize: sz })}
          className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
            (config.boardSize ?? 'auto') === sz
              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {sz === 'auto' ? 'Auto (4p)' : sz}
        </button>
      ))}
    </div>
  </div>
);

const CarromBoard: React.FC<GameBoardProps<CarromState, CarromAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const [animating, setAnimating] = useState(false);
  const isMyTurn = active?.id === myPlayerId && !view.winnerId && !animating;
  const boardPx = view.boardPx || CARROM_SIZE;
  const pockets = makeCarromPockets(boardPx);
  const baselineY = active?.team === 0 ? boardPx - 56 : 56;
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const aimRef = useRef<{ dx: number; dy: number } | null>(null);
  const aimLineRef = useRef<SVGLineElement | null>(null);
  const strikerRef = useRef<SVGCircleElement | null>(null);
  const coinRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const lastPlayedSeqRef = useRef<number>(view.lastShotSeq);

  // Smooth 60-120 FPS replay directly mutating SVG DOM attributes (zero React re-renders!)
  useEffect(() => {
    const frames = view.lastFrames;
    if (!frames || frames.length < 2 || view.lastShotSeq === lastPlayedSeqRef.current) {
      return;
    }
    lastPlayedSeqRef.current = view.lastShotSeq;
    setAnimating(true);

    const frameDurationMs = 1000 / 30;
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
      const f0 = frames[i0];
      const f1 = frames[i1];

      if (strikerRef.current && f0 && f1) {
        const sx = f0.striker.x + (f1.striker.x - f0.striker.x) * alpha;
        const sy = f0.striker.y + (f1.striker.y - f0.striker.y) * alpha;
        strikerRef.current.setAttribute('cx', String(sx));
        strikerRef.current.setAttribute('cy', String(sy));
        strikerRef.current.setAttribute('opacity', f0.striker.visible ? '1' : '0.25');
      }

      if (f0 && f1) {
        for (const id of Object.keys(f0.coins)) {
          const el = coinRefs.current[id];
          const a = f0.coins[id];
          const b = f1.coins[id];
          if (!el || !a || !b) continue;
          const cx = a.x + (b.x - a.x) * alpha;
          const cy = a.y + (b.y - a.y) * alpha;
          el.setAttribute('cx', String(cx));
          el.setAttribute('cy', String(cy));
          el.setAttribute('opacity', a.pocketed ? '0' : '1');
        }
      }

      if (elapsed < totalDuration) {
        rafId = requestAnimationFrame(tick);
      } else {
        setAnimating(false);
        if (strikerRef.current) {
          strikerRef.current.setAttribute('cx', String(view.strikerX));
          strikerRef.current.setAttribute('cy', String(baselineY));
          strikerRef.current.setAttribute('opacity', '1');
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      setAnimating(false);
    };
  }, [view.lastShotSeq, view.lastFrames, view.strikerX, baselineY]);

  const updateAimLine = (dx: number, dy: number, show: boolean) => {
    const line = aimLineRef.current;
    if (!line) return;
    if (!show) {
      line.setAttribute('opacity', '0');
      return;
    }
    line.setAttribute('x1', String(view.strikerX));
    line.setAttribute('y1', String(baselineY));
    line.setAttribute('x2', String(view.strikerX + dx * 120));
    line.setAttribute('y2', String(baselineY + dy * 120));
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
    const dx = Math.max(-1, Math.min(1, (dragStart.current.x - e.clientX) / 90));
    const dy = Math.max(-1, Math.min(1, (dragStart.current.y - e.clientY) / 90));
    aimRef.current = { dx, dy };
    updateAimLine(dx, dy, true);
  };
  const onPointerUp = () => {
    const aim = aimRef.current;
    if (dragStart.current && aim && Math.hypot(aim.dx, aim.dy) >= 0.08) {
      dispatch({ type: 'SHOOT', dx: aim.dx, dy: aim.dy });
    }
    dragStart.current = null;
    aimRef.current = null;
    updateAimLine(0, 0, false);
  };

  // While animating a shot, keep ALL coins that were present in the first frame visible in DOM
  const renderCoins = animating && view.lastFrames[0]
    ? view.coins.filter((c) => c.id in view.lastFrames[0].coins)
    : view.coins.filter((c) => !c.pocketed);

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full text-xs font-bold text-center shrink-0" style={{ color: active?.color || '#F59E0B' }}>
        {animating ? 'Sliding...' : view.lastBanner}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5 shrink-0">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs">
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-amber-300">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-3xl p-2 flex items-center justify-center"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        >
          <svg
            viewBox={`0 0 ${boardPx} ${boardPx}`}
            className="w-full h-full rounded-2xl border-8 border-amber-950 bg-[#D7B98E] touch-none select-none cursor-crosshair"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Pockets */}
          {pockets.map(([px, py], i) => (
            <circle key={i} cx={px} cy={py} r={20} fill="#18120C" />
          ))}
          {/* Center circle */}
          <circle cx={boardPx / 2} cy={boardPx / 2} r={52} fill="none" stroke="#8C5A34" strokeWidth={2} />
          {/* Zero-re-render aim line */}
          <line
            ref={aimLineRef}
            stroke="#0EA5E9"
            strokeWidth={3.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
            opacity={0}
            pointerEvents="none"
          />
          {/* Coins */}
          {renderCoins.map((c) => (
            <circle
              key={c.id}
              ref={(el) => {
                coinRefs.current[c.id] = el;
              }}
              cx={c.x}
              cy={c.y}
              r={11}
              fill={c.kind === 'queen' ? '#E11D48' : c.kind === 'white' ? '#F8FAFC' : '#1E293B'}
              stroke="#451A03"
              strokeWidth={1.5}
              style={{ willChange: 'transform, opacity' }}
            />
          ))}
          {/* Striker */}
          <circle
            ref={strikerRef}
            cx={view.strikerX}
            cy={baselineY}
            r={14}
            fill="#38BDF8"
            stroke="#0F172A"
            strokeWidth={2.5}
            style={{ willChange: 'transform, opacity' }}
          />
        </svg>
        </div>
      </div>

      {isMyTurn && (
        <div className="w-full shrink-0 px-2 space-y-1">
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>Striker Position</span>
            <span>Drag back on board to shoot</span>
          </div>
          <input
            type="range"
            min={70}
            max={boardPx - 70}
            value={view.strikerX}
            onChange={(e) => dispatch({ type: 'SLIDE_STRIKER', x: Number(e.target.value) })}
            className="w-full accent-cyan-400"
          />
        </div>
      )}
    </div>
  );
};

export const carromPlugin: GamePlugin<CarromState, CarromState, CarromAction, CarromConfig> = {
  id: 'carrom',
  name: 'Carrom',
  tagline: 'Baseline striker, Matter.js coin collisions, Queen + Cover & foul rule',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Slide the striker along your baseline, then drag back on the board to aim & shoot.',
    'White coins = 2 pts, Black = 1 pt, Queen (covered by pocketing another coin) = +3 pts.',
    'Pocketing the striker causes a −1 pt foul. Auto-expands to a Large board for 4p!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚪',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_CARROM_CONFIG,
  createInitialState: createInitialCarromState,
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
    const boardPx = s.boardPx || CARROM_SIZE;
    const baselineY = active.team === 0 ? boardPx - 56 : 56;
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
  renderSettings: CarromSettings,
};

