import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clamp, drawCachedHalo, drawCachedOrb } from '../../engines/fx';
import type { GameBoardProps } from '../types';
import {
  getCriticalMass,
  type ChainCell,
  type ChainReactionAction,
  type ChainReactionPublicView,
  type ExplosionWave,
} from './logic';

const MAX_POOL = 40;

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface FlightArc {
  active: boolean;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  t: number;
  dur: number;
}

interface ShockRing {
  active: boolean;
  x: number;
  y: number;
  color: string;
  t: number;
  dur: number;
  maxR: number;
}

interface GridCellProps {
  r: number;
  c: number;
  ownerColor: string | null;
  turnColor: string;
  isLastMove: boolean;
  isCritical: boolean;
  canTap: boolean;
  onTap: (r: number, c: number) => void;
}

const StaticGridCell = React.memo<GridCellProps>(
  ({ r, c, ownerColor, turnColor, isLastMove, isCritical, canTap, onTap }) => (
    <button
      type="button"
      onClick={() => onTap(r, c)}
      disabled={!canTap}
      aria-label={`Cell row ${r + 1} column ${c + 1}`}
      className={`relative aspect-square rounded-[6px] transition-colors duration-150 ${
        canTap ? 'cursor-pointer hover:bg-slate-800/70 active:scale-95' : 'cursor-default'
      }`}
      style={{
        backgroundColor: ownerColor ? `${ownerColor}18` : '#111620',
        border:
          isLastMove && ownerColor
            ? `1.5px solid ${ownerColor}AA`
            : isCritical && ownerColor
              ? `1px solid ${ownerColor}66`
              : `1px solid ${turnColor}22`,
      }}
    />
  )
);

const ORTHO: Array<[number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const ChainReactionBoard: React.FC<
  GameBoardProps<ChainReactionPublicView, ChainReactionAction>
> = ({ view, myPlayerId, dispatch, events }) => {
  const [boardRevision, setBoardRevision] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);

  const gridBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ w: 300, h: 450, dpr: 1 });

  // Animation timeline refs (zero setState calls inside requestAnimationFrame!)
  const animatingRef = useRef(false);
  const activeGridRef = useRef<ChainCell[][]>(view.grid);
  const targetGridRef = useRef<ChainCell[][]>(view.grid);
  const waveQueueRef = useRef<ExplosionWave[]>([]);
  const waveIdxRef = useRef(0);
  const waveElapsedMsRef = useRef(0);
  const waveStepMsRef = useRef(150);
  const lastEventIdRef = useRef<string | null>(null);
  const lastTurnAlertRef = useRef<number>(-1);

  // Pre-allocated fixed object pools (40 particles max -> zero GC churn!)
  const particlePoolRef = useRef<BurstParticle[]>(
    Array.from({ length: MAX_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: '#22D3EE',
      life: 0,
      maxLife: 0.35,
      size: 3,
    }))
  );
  const particleCursorRef = useRef(0);
  const flightPoolRef = useRef<FlightArc[]>(
    Array.from({ length: 48 }, () => ({
      active: false,
      x0: 0,
      y0: 0,
      x1: 0,
      y1: 0,
      color: '#22D3EE',
      t: 0,
      dur: 0.14,
    }))
  );
  const flightCursorRef = useRef(0);
  const ringPoolRef = useRef<ShockRing[]>(
    Array.from({ length: 24 }, () => ({
      active: false,
      x: 0,
      y: 0,
      color: '#22D3EE',
      t: 0,
      dur: 0.24,
      maxR: 32,
    }))
  );
  const ringCursorRef = useRef(0);

  const playerMap = useMemo(
    () => new Map(view.players.map((p) => [p.id, p])),
    [view.players]
  );
  const playerMapRef = useRef(playerMap);
  playerMapRef.current = playerMap;

  const activePlayer = view.currentTurnPlayerId
    ? playerMap.get(view.currentTurnPlayerId) || null
    : null;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;

  // Keep latest target grid synced cleanly when idle
  useEffect(() => {
    targetGridRef.current = view.grid;
    if (!animatingRef.current) {
      activeGridRef.current = view.grid;
    }
  }, [view.grid]);

  // Gentle haptic turn notification
  useEffect(() => {
    if (isMyTurn && lastTurnAlertRef.current !== view.moveNumber) {
      lastTurnAlertRef.current = view.moveNumber;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
    }
  }, [isMyTurn, view.moveNumber]);

  // Queue incoming cascade waves onto the single rAF timeline
  useEffect(() => {
    const waveEvent = events.find((e) => e.type === 'CHAIN_WAVES');
    if (!waveEvent || waveEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = waveEvent.id;

    const payload = waveEvent.payload as { waves?: ExplosionWave[] } | undefined;
    const waves = payload?.waves || [];
    if (waves.length === 0) return;

    waveQueueRef.current = waves;
    waveIdxRef.current = 0;
    waveElapsedMsRef.current = 0;
    waveStepMsRef.current = waves.length > 14 ? 95 : waves.length > 7 ? 128 : 165;
    animatingRef.current = true;
    setIsAnimating(true);
  }, [events]);

  // Single DPR-capped HiDPI Canvas 60 FPS render & cascade timeline loop
  useEffect(() => {
    const box = gridBoxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = box.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      sizeRef.current = { w, h, dpr };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);

    const spawnBurst = (x: number, y: number, color: string, cellW: number) => {
      const rPool = ringPoolRef.current;
      const ring = rPool[ringCursorRef.current];
      ringCursorRef.current = (ringCursorRef.current + 1) % rPool.length;
      ring.active = true;
      ring.x = x;
      ring.y = y;
      ring.color = color;
      ring.t = 0;
      ring.dur = 0.25;
      ring.maxR = cellW * 0.9;

      const pPool = particlePoolRef.current;
      for (let i = 0; i < 4; i++) {
        const p = pPool[particleCursorRef.current];
        particleCursorRef.current = (particleCursorRef.current + 1) % pPool.length;
        const a = (Math.PI * 2 * i) / 4 + Math.random() * 0.6;
        const spd = 45 + Math.random() * 80;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.color = color;
        p.life = 0;
        p.maxLife = 0.26 + Math.random() * 0.14;
        p.size = 2.4 + Math.random() * 1.6;
      }
    };

    const spawnWaveEffects = (wave: ExplosionWave, cellW: number, cellH: number) => {
      const rows = activeGridRef.current.length;
      const cols = activeGridRef.current[0]?.length ?? 1;
      const fPool = flightPoolRef.current;
      const dur = Math.max(0.08, (waveStepMsRef.current / 1000) * 0.9);

      for (const e of wave.exploding) {
        const x0 = (e.c + 0.5) * cellW;
        const y0 = (e.r + 0.5) * cellH;
        spawnBurst(x0, y0, e.color, cellW);
        for (const [dr, dc] of ORTHO) {
          const nr = e.r + dr;
          const nc = e.c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const arc = fPool[flightCursorRef.current];
          flightCursorRef.current = (flightCursorRef.current + 1) % fPool.length;
          arc.active = true;
          arc.x0 = x0;
          arc.y0 = y0;
          arc.x1 = (nc + 0.5) * cellW;
          arc.y1 = (nr + 0.5) * cellH;
          arc.color = e.color;
          arc.t = 0;
          arc.dur = dur;
        }
      }
    };

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      const { w, h, dpr } = sizeRef.current;

      const grid = activeGridRef.current;
      const rows = grid.length;
      const cols = grid[0]?.length || 1;
      const cellW = w / cols;
      const cellH = h / rows;

      // Advance wave-by-wave cascade on the single rAF timeline
      if (animatingRef.current) {
        if (waveIdxRef.current === 0 && waveElapsedMsRef.current === 0 && waveQueueRef.current.length > 0) {
          const first = waveQueueRef.current[0];
          spawnWaveEffects(first, cellW, cellH);
          activeGridRef.current = first.grid;
        }
        waveElapsedMsRef.current += dt * 1000;
        if (waveElapsedMsRef.current >= waveStepMsRef.current) {
          waveElapsedMsRef.current -= waveStepMsRef.current;
          waveIdxRef.current += 1;
          if (waveIdxRef.current < waveQueueRef.current.length) {
            const nextWave = waveQueueRef.current[waveIdxRef.current];
            spawnWaveEffects(nextWave, cellW, cellH);
            activeGridRef.current = nextWave.grid;
          } else {
            // Cascade finished cleanly!
            waveQueueRef.current = [];
            activeGridRef.current = targetGridRef.current;
            animatingRef.current = false;
            setIsAnimating(false);
            setBoardRevision((r) => r + 1);
          }
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1) Draw all orbs using cached offscreen sprites (ZERO ctx.shadowBlur!)
      const pMap = playerMapRef.current;
      const activeDrawGrid = activeGridRef.current;
      for (let r = 0; r < rows; r++) {
        const row = activeDrawGrid[r];
        if (!row) continue;
        for (let c = 0; c < cols; c++) {
          const cell = row[c];
          if (!cell.ownerId || cell.count <= 0) continue;
          const owner = pMap.get(cell.ownerId);
          if (!owner) continue;

          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          const crit = getCriticalMass(rows, cols, r, c);
          const isCritical = cell.count === crit - 1;
          const baseR = Math.min(cellW, cellH) * 0.21;

          // Subtle wobble for critical cells; gentle rotation for multi-orb stacks
          const wobbleX = isCritical ? Math.sin(elapsed * 22 + r * 3 + c * 5) * 1.4 : 0;
          const wobbleY = isCritical ? Math.cos(elapsed * 26 + r * 7 + c * 2) * 1.2 : 0;

          if (cell.count === 1) {
            drawCachedOrb(ctx, cx + wobbleX, cy + wobbleY, baseR * 1.05, owner.color, 20);
          } else if (cell.count === 2) {
            const ang = elapsed * (isCritical ? 3.2 : 1.35) + r + c;
            const sep = baseR * 0.72;
            drawCachedOrb(ctx, cx + Math.cos(ang) * sep + wobbleX, cy + Math.sin(ang) * sep + wobbleY, baseR * 0.88, owner.color, 18);
            drawCachedOrb(ctx, cx - Math.cos(ang) * sep + wobbleX, cy - Math.sin(ang) * sep + wobbleY, baseR * 0.88, owner.color, 18);
          } else if (cell.count === 3) {
            const ang = elapsed * (isCritical ? 3.6 : 1.55) + r * 1.3 + c;
            const sep = baseR * 0.82;
            for (let k = 0; k < 3; k++) {
              const a = ang + (k * Math.PI * 2) / 3;
              drawCachedOrb(ctx, cx + Math.cos(a) * sep + wobbleX, cy + Math.sin(a) * sep + wobbleY, baseR * 0.8, owner.color, 18);
            }
          } else {
            const ang = elapsed * 4.2 + r + c;
            const sep = baseR * 0.88;
            for (let k = 0; k < 4; k++) {
              const a = ang + (k * Math.PI) / 2;
              drawCachedOrb(ctx, cx + Math.cos(a) * sep + wobbleX, cy + Math.sin(a) * sep + wobbleY, baseR * 0.74, owner.color, 16);
            }
          }
        }
      }

      // 2) Draw shockwave rings
      for (const ring of ringPoolRef.current) {
        if (!ring.active) continue;
        ring.t += dt;
        if (ring.t >= ring.dur) {
          ring.active = false;
          continue;
        }
        const u = ring.t / ring.dur;
        ctx.globalAlpha = Math.max(0, (1 - u) * 0.75);
        drawCachedHalo(ctx, ring.x, ring.y, Math.max(4, ring.maxR * u), ring.color);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(1, 3 * (1 - u));
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, Math.max(2, ring.maxR * u), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 3) Draw splitting orb flight arcs
      const flightR = Math.min(cellW, cellH) * 0.16;
      for (const arc of flightPoolRef.current) {
        if (!arc.active) continue;
        arc.t += dt;
        if (arc.t >= arc.dur) {
          arc.active = false;
          continue;
        }
        const u = arc.t / arc.dur;
        const x = arc.x0 + (arc.x1 - arc.x0) * u;
        const y = arc.y0 + (arc.y1 - arc.y0) * u - Math.sin(u * Math.PI) * 5;
        drawCachedOrb(ctx, x, y, flightR, arc.color, 14);
      }

      // 4) Draw capped 40-particle burst pool
      for (const p of particlePoolRef.current) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
        drawCachedHalo(ctx, p.x, p.y, p.size * 2.2, p.color);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleCellTap = useCallback(
    (r: number, c: number) => {
      if (!isMyTurn || animatingRef.current) return;
      const cell = view.grid[r]?.[c];
      if (!cell) return;
      if (cell.ownerId !== null && cell.ownerId !== myPlayerId) return;
      dispatch({ type: 'PLACE_ORB', r, c });
    },
    [isMyTurn, view.grid, myPlayerId, dispatch]
  );

  const turnColor = activePlayer?.color || '#22D3EE';
  void boardRevision;

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-3 w-full max-w-lg mx-auto px-2 pb-3 select-none">
      {/* Turn indicator + Live orb counts */}
      <div className="w-full space-y-2">
        <div
          className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 border transition-colors duration-200"
          style={{
            borderColor: `${turnColor}66`,
            backgroundColor: `${turnColor}14`,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-3 w-3 rounded-full shrink-0 animate-turn-pulse"
              style={{ backgroundColor: turnColor }}
            />
            <span className="text-sm font-bold truncate" style={{ color: turnColor }}>
              {isMyTurn
                ? 'YOUR TURN'
                : activePlayer
                  ? `${activePlayer.emoji} ${activePlayer.nickname}'s turn`
                  : 'Resolving...'}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-400 shrink-0">
            Move #{view.moveNumber + 1}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 justify-center">
          {view.players.map((p) => {
            const active = p.id === view.currentTurnPlayerId;
            return (
              <div
                key={p.id}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border transition-colors ${
                  p.eliminated
                    ? 'opacity-35 grayscale border-slate-800 bg-slate-900/40 line-through'
                    : active
                      ? 'bg-slate-900/90 font-semibold'
                      : 'border-slate-800/80 bg-slate-900/50 text-slate-300'
                }`}
                style={active && !p.eliminated ? { borderColor: `${p.color}AA` } : undefined}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="max-w-[78px] truncate">{p.nickname}</span>
                <span className="font-mono text-[11px] text-slate-300">{p.orbCount}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid Board with Single HiDPI Canvas Dynamic Orb/Wave Overlay */}
      <div
        className="w-full rounded-2xl p-1.5 border transition-colors duration-200"
        style={{
          backgroundColor: '#090C12',
          borderColor: `${turnColor}55`,
        }}
      >
        <div ref={gridBoxRef} className="relative w-full">
          <div
            className="grid gap-[2px] w-full"
            style={{ gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))` }}
          >
            {view.grid.map((row, r) =>
              row.map((cell, c) => {
                const owner = cell.ownerId ? playerMap.get(cell.ownerId) : null;
                const crit = getCriticalMass(view.rows, view.cols, r, c);
                const isCritical = cell.count > 0 && cell.count === crit - 1;
                const isLastMove = view.lastMove?.r === r && view.lastMove?.c === c;
                const canTap =
                  isMyTurn &&
                  !isAnimating &&
                  (cell.ownerId === null || cell.ownerId === myPlayerId);

                return (
                  <StaticGridCell
                    key={`${r},${c}`}
                    r={r}
                    c={c}
                    ownerColor={owner?.color ?? null}
                    turnColor={turnColor}
                    isLastMove={isLastMove}
                    isCritical={isCritical}
                    canTap={canTap}
                    onTap={handleCellTap}
                  />
                );
              })
            )}
          </div>
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
        </div>
      </div>

      {/* Tiny Legend / Hint */}
      <div className="flex items-center justify-between w-full px-1 text-[11px] text-slate-500">
        <span>Corners: 2 · Edges: 3 · Center: 4</span>
        <span>
          {isAnimating
            ? 'Chain reacting...'
            : isMyTurn
              ? 'Tap empty or your cell'
              : 'Waiting for move'}
        </span>
      </div>
    </div>
  );
};
