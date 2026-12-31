import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SHADOW_LIVE_CONFIG,
  PLAYER_R,
  createInitialShadowLiveState,
  findNearbyVent,
  getShadowLiveBotAction,
  projectShadowLive,
  reduceShadowLive,
  type ShadowLiveAction,
  type ShadowLiveConfig,
  type ShadowLiveMapId,
  type ShadowLiveMapSize,
  type ShadowLivePublicView,
  type ShadowLiveState,
} from './logic';

const ShadowLiveSettings: React.FC<GameSettingsProps<ShadowLiveConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Arena</span>
      <div className="flex gap-1">
        {(['hostel', 'office', 'courtyard'] as ShadowLiveMapId[]).map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, mapId: m })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              config.mapId === m
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {m}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Map Size</span>
      <div className="flex gap-1">
        {(['auto', 'compact', 'large'] as ShadowLiveMapSize[]).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, mapSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              config.mapSize === sz
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (5+ Big)' : sz}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Round Timer</span>
      <div className="flex gap-1">
        {([45, 60, 90] as const).map((sec) => (
          <button
            key={sec}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, durationSec: sec })}
            className={`rounded-lg border px-2.5 py-1 font-mono font-bold cursor-pointer ${
              config.durationSec === sec
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sec}s
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Flashlight Beam</span>
      <div className="flex gap-1">
        {(['narrow', 'wide'] as const).map((v) => (
          <button
            key={v}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, visionMode: v })}
            className={`rounded-lg border px-2.5 py-1 font-bold capitalize cursor-pointer ${
              config.visionMode === v
                ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Skills (Smoke/Cloak/Radar)</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, abilitiesEnabled: !config.abilitiesEnabled })}
        className={`rounded-lg border px-3 py-1 font-bold cursor-pointer ${
          config.abilitiesEnabled
            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
            : 'border-slate-700 text-slate-400'
        }`}
      >
        {config.abilitiesEnabled ? 'ON' : 'OFF'}
      </button>
    </div>
  </div>
);

const ShadowLiveBoard: React.FC<GameBoardProps<ShadowLivePublicView, ShadowLiveAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const viewRef = useRef(view);
  viewRef.current = view;
  const posLerpRef = useRef(new Map<string, { x: number; y: number }>());
  // Independent pointer tracking so left thumb moves while right thumb triggers skills/dash!
  const canvasPointerIdRef = useRef<number | null>(null);
  const canvasOriginRef = useRef<{ x: number; y: number } | null>(null);
  const padPointerIdRef = useRef<number | null>(null);
  const padOriginRef = useRef<{ x: number; y: number } | null>(null);
  const stickRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const knobRef = useRef<HTMLDivElement | null>(null);
  const [bannerPulse, setBannerPulse] = useState(0);
  const lastBannerRef = useRef(view.lastBanner);

  const me = view.players.find((p) => p.id === myPlayerId);
  const isSeeker = view.myRole === 'seeker';
  const nearVent =
    !isSeeker && me && !me.caught && !me.escaped && me.x !== null && me.y !== null
      ? findNearbyVent(me.x, me.y, view.vents)
      : null;

  useEffect(() => {
    if (view.lastBanner !== lastBannerRef.current) {
      lastBannerRef.current = view.lastBanner;
      setBannerPulse((v) => v + 1);
      if (view.lastBanner.includes('caught')) playSfx('buzzer');
      else if (
        view.lastBanner.includes('Key') ||
        view.lastBanner.includes('ESCAPED') ||
        view.lastBanner.includes('rescued')
      ) {
        playSfx('score');
      } else if (view.lastBanner.includes('OPEN!')) {
        playSfx('winFanfare');
      }
    }
  }, [view.lastBanner]);

  // Host 30Hz authoritative simulation loop
  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'TICK_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  // Keyboard + 20Hz move dispatch
  useEffect(() => {
    if (view.winnerId) return;
    const onDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key.toLowerCase());
      if (e.code === 'Space') {
        e.preventDefault();
        playSfx('tap');
        dispatch({ type: 'ABILITY', kind: 'dash' });
      } else if (e.key.toLowerCase() === 'e') {
        dispatch({ type: 'ABILITY', kind: isSeeker ? 'radar' : 'smoke' });
      } else if (e.key.toLowerCase() === 'q') {
        dispatch({ type: 'ABILITY', kind: isSeeker ? 'surge' : 'cloak' });
      } else if (e.key.toLowerCase() === 'v' && !isSeeker) {
        dispatch({ type: 'ABILITY', kind: 'vent' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    const moveId = setInterval(() => {
      let dx = stickRef.current.dx;
      let dy = stickRef.current.dy;
      const ks = keysRef.current;
      if (ks.has('arrowleft') || ks.has('a')) dx -= 1;
      if (ks.has('arrowright') || ks.has('d')) dx += 1;
      if (ks.has('arrowup') || ks.has('w')) dy -= 1;
      if (ks.has('arrowdown') || ks.has('s')) dy += 1;
      if (Math.hypot(dx, dy) > 0.08) {
        dispatch({ type: 'MOVE', dx, dy });
      }
    }, 50);

    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      clearInterval(moveId);
    };
  }, [dispatch, view.winnerId, isSeeker]);

  const updateKnob = (dx: number, dy: number) => {
    if (!knobRef.current) return;
    knobRef.current.style.transform = `translate3d(${dx * 32}px, ${dy * 32}px, 0)`;
  };

  // Multi-touch safe direct map drag
  const handleCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (canvasPointerIdRef.current !== null) return;
    canvasPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    canvasOriginRef.current = { x: e.clientX, y: e.clientY };
    stickRef.current = { dx: 0, dy: 0 };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== canvasPointerIdRef.current || !canvasOriginRef.current) return;
    const dx = (e.clientX - canvasOriginRef.current.x) / 40;
    const dy = (e.clientY - canvasOriginRef.current.y) / 40;
    const mag = Math.hypot(dx, dy);
    const nx = mag > 1 ? dx / mag : dx;
    const ny = mag > 1 ? dy / mag : dy;
    stickRef.current = { dx: nx, dy: ny };
    updateKnob(nx, ny);
  };

  const handleCanvasEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== canvasPointerIdRef.current) return;
    canvasPointerIdRef.current = null;
    canvasOriginRef.current = null;
    if (padPointerIdRef.current === null) {
      stickRef.current = { dx: 0, dy: 0 };
      updateKnob(0, 0);
    }
  };

  // Multi-touch safe bottom virtual thumbstick (strictly bound to its own pointerId!)
  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointerIdRef.current !== null) return;
    padPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const rect = e.currentTarget.getBoundingClientRect();
    padOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const dx = (e.clientX - padOriginRef.current.x) / 38;
    const dy = (e.clientY - padOriginRef.current.y) / 38;
    const mag = Math.hypot(dx, dy);
    const nx = mag > 1 ? dx / mag : dx;
    const ny = mag > 1 ? dy / mag : dy;
    stickRef.current = { dx: nx, dy: ny };
    updateKnob(nx, ny);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== padPointerIdRef.current || !padOriginRef.current) return;
    const dx = (e.clientX - padOriginRef.current.x) / 38;
    const dy = (e.clientY - padOriginRef.current.y) / 38;
    const mag = Math.hypot(dx, dy);
    const nx = mag > 1 ? dx / mag : dx;
    const ny = mag > 1 ? dy / mag : dy;
    stickRef.current = { dx: nx, dy: ny };
    updateKnob(nx, ny);
  };

  const handlePadEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== padPointerIdRef.current) return;
    padPointerIdRef.current = null;
    padOriginRef.current = null;
    stickRef.current = { dx: 0, dy: 0 };
    updateKnob(0, 0);
  };

  const fireAbility = (kind: 'dash' | 'smoke' | 'cloak' | 'decoy' | 'vent' | 'radar' | 'surge') => {
    playSfx(kind === 'radar' ? 'countdown' : kind === 'smoke' ? 'hit' : 'tap');
    dispatch({ type: 'ABILITY', kind });
  };

  // Fires on pointerdown so tapping skills/dash while dragging the joystick ALWAYS registers instantly!
  const abilityPointer =
    (kind: 'dash' | 'smoke' | 'cloak' | 'decoy' | 'vent' | 'radar' | 'surge', disabled: boolean) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) return;
      fireAbility(kind);
    };

  const secsLeft = Math.ceil(view.timeLeftMs / 1000);
  const aliveHiders = view.players.filter((p) => p.role === 'hider' && !p.caught && !p.escaped).length;
  const trappedCount = view.players.filter((p) => p.role === 'hider' && p.caught).length;
  const keysDone = view.keys.filter((k) => k.collected).length;
  const cdLabel = (ms: number) => (ms > 0 ? `${Math.ceil(ms / 1000)}s` : 'RDY');

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-1.5 px-1.5 pb-1.5 w-full max-w-5xl mx-auto overflow-hidden">
      {/* Compact Role / Timer / Keys / Alive HUD */}
      <div className="w-full rounded-2xl border border-white/[0.08] bg-[#242636] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold shrink-0">
        <span className={`shrink-0 ${isSeeker ? 'text-rose-300' : me?.escaped ? 'text-emerald-300' : me?.caught ? 'text-amber-300' : 'text-cyan-300'}`}>
          {isSeeker
            ? '🔦 SEEKER'
            : me?.escaped
              ? '🚪 ESCAPED!'
              : me?.caught
                ? '⛓ TRAPPED!'
                : '🫥 HIDER'}
        </span>
        <span
          key={bannerPulse}
          className={`font-mono tabular-nums shrink-0 ${view.escapeOpen ? 'text-emerald-300' : 'text-amber-300'}`}
        >
          {view.escapeOpen ? '🚪 OPEN!' : `🔑 ${keysDone}/${view.keys.length}`} · ⏱ {secsLeft}s
        </span>
        <span className="text-emerald-300 tabular-nums shrink-0">
          {aliveHiders} free{trappedCount > 0 ? ` · ${trappedCount}⛓` : ''}
        </span>
      </div>

      {/* Live Full-Viewport 2D Top-Down Stealth Arena */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={view.arenaW}
          logicalHeight={view.arenaH}
          className="rounded-2xl border-2 border-white/[0.12] bg-[#0B101A]"
          style={{
            width: `min(100cqw, calc(100cqh * ${view.arenaW} / ${view.arenaH}))`,
            height: `min(100cqh, calc(100cqw * ${view.arenaH} / ${view.arenaW}))`,
          }}
          onPointerDown={handleCanvasDown}
          onPointerMove={handleCanvasMove}
          onPointerUp={handleCanvasEnd}
          onPointerCancel={handleCanvasEnd}
          onFrame={({ ctx, width, height, dt, elapsed }) => {
            const v = viewRef.current;
            ctx.clearRect(0, 0, width, height);

            // Ambient arena floor
            ctx.fillStyle = v.config.mapId === 'courtyard' ? '#0C1814' : '#0D1320';
            ctx.fillRect(0, 0, width, height);
            ctx.strokeStyle = 'rgba(148,163,184,0.06)';
            ctx.lineWidth = 1;
            for (let gx = 40; gx < width; gx += 40) {
              ctx.beginPath();
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx, height);
              ctx.stroke();
            }
            for (let gy = 40; gy < height; gy += 40) {
              ctx.beginPath();
              ctx.moveTo(0, gy);
              ctx.lineTo(width, gy);
              ctx.stroke();
            }

            // Outer border wall
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 14;
            ctx.strokeRect(0, 0, width, height);

            // Cover shadow zones
            for (const r of v.obstacles) {
              if (r.kind !== 'cover') continue;
              ctx.fillStyle = v.config.mapId === 'courtyard' ? 'rgba(16,185,129,0.28)' : 'rgba(99,102,241,0.22)';
              ctx.beginPath();
              ctx.roundRect(r.x, r.y, r.w, r.h, 10);
              ctx.fill();
              ctx.strokeStyle = v.config.mapId === 'courtyard' ? 'rgba(52,211,153,0.55)' : 'rgba(129,140,248,0.45)';
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 4]);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // Floor Vents (A ↔ A cyan, B ↔ B amber)
            for (const vt of v.vents) {
              ctx.save();
              ctx.fillStyle = '#0F172A';
              ctx.strokeStyle = vt.color;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.roundRect(vt.x - 15, vt.y - 12, 30, 24, 6);
              ctx.fill();
              ctx.stroke();
              // Vent grate slats
              ctx.strokeStyle = `${vt.color}88`;
              ctx.lineWidth = 1.5;
              for (const sy of [-5, 0, 5]) {
                ctx.beginPath();
                ctx.moveTo(vt.x - 9, vt.y + sy);
                ctx.lineTo(vt.x + 9, vt.y + sy);
                ctx.stroke();
              }
              ctx.fillStyle = vt.color;
              ctx.font = '900 8px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`VENT ${vt.label}`, vt.x, vt.y + 22);
              ctx.restore();
            }

            // Escape Gate (top center)
            const gate = v.escapeGate;
            const gatePulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
            ctx.save();
            ctx.fillStyle = v.escapeOpen
              ? `rgba(16,185,129,${0.25 + gatePulse * 0.28})`
              : 'rgba(245,158,11,0.16)';
            ctx.strokeStyle = v.escapeOpen ? '#34D399' : '#F59E0B';
            ctx.lineWidth = v.escapeOpen ? 3.5 : 2;
            if (!v.escapeOpen) ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(gate.x, gate.y, 26 + (v.escapeOpen ? gatePulse * 4 : 0), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = '18px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(v.escapeOpen ? '🚪' : '🔒', gate.x, gate.y + 1);
            ctx.restore();

            // Acoustic footstep sound ripples
            for (const rp of v.ripples) {
              const frac = 1 - rp.ttlMs / rp.maxTtlMs;
              const rad = 8 + frac * 34;
              ctx.strokeStyle = `rgba(251,146,60,${Math.max(0, (1 - frac) * 0.72)})`;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Seeker flashlight cone
            const seeker = v.players.find((p) => p.role === 'seeker');
            if (seeker && seeker.x !== null && seeker.y !== null) {
              const sp = posLerpRef.current.get(seeker.id) ?? { x: seeker.x, y: seeker.y };
              const grad = ctx.createRadialGradient(sp.x, sp.y, 10, sp.x, sp.y, v.visionRange);
              grad.addColorStop(0, seeker.surgeMs > 0 ? 'rgba(244,63,94,0.38)' : 'rgba(251,191,36,0.34)');
              grad.addColorStop(1, 'rgba(251,191,36,0.02)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(sp.x, sp.y);
              ctx.arc(sp.x, sp.y, v.visionRange, seeker.angle - v.visionHalfAngle, seeker.angle + v.visionHalfAngle);
              ctx.closePath();
              ctx.fill();
            }

            // Solid walls
            for (const r of v.obstacles) {
              if (r.kind !== 'wall') continue;
              ctx.fillStyle = '#1E293B';
              ctx.beginPath();
              ctx.roundRect(r.x, r.y, r.w, r.h, 6);
              ctx.fill();
              ctx.strokeStyle = '#475569';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            // Golden Escape Keys (with subtle label)
            for (const k of v.keys) {
              if (k.collected) continue;
              const bob = Math.sin(elapsed * 4 + k.x * 0.05) * 3;
              ctx.save();
              ctx.fillStyle = 'rgba(250,204,21,0.22)';
              ctx.beginPath();
              ctx.arc(k.x, k.y + bob, 15, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FACC15';
              ctx.lineWidth = 1.8;
              ctx.stroke();
              ctx.font = '14px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('🔑', k.x, k.y + bob + 1);
              ctx.fillStyle = '#FDE047';
              ctx.font = '900 8px ui-monospace, monospace';
              ctx.fillText('KEY', k.x, k.y + bob + 23);
              ctx.restore();
            }

            // Rare clear Power-Up Pickup (max 1 active!)
            for (const pk of v.pickups) {
              const bob = Math.cos(elapsed * 4.5 + pk.y * 0.05) * 2.5;
              const col = pk.kind === 'speed' ? '#38BDF8' : pk.kind === 'refresh' ? '#A78BFA' : '#F472B6';
              const tag = pk.kind === 'speed' ? 'SPEED' : pk.kind === 'refresh' ? 'RESET' : v.myRole === 'seeker' ? 'PING' : 'CLOAK';
              ctx.save();
              ctx.fillStyle = `${col}33`;
              ctx.beginPath();
              ctx.arc(pk.x, pk.y + bob, 14, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = col;
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.font = '14px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(pk.kind === 'speed' ? '⚡' : pk.kind === 'refresh' ? '🔄' : '📡', pk.x, pk.y + bob + 1);
              ctx.fillStyle = col;
              ctx.font = '900 8px ui-monospace, monospace';
              ctx.fillText(tag, pk.x, pk.y + bob + 23);
              ctx.restore();
            }

            // Radar sonar ring
            if (v.radarPing) {
              const pr = 16 + ((elapsed * 90) % 58);
              ctx.strokeStyle = `rgba(34,211,238,${Math.max(0.15, 1 - pr / 76)})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(v.radarPing.x, v.radarPing.y, pr, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Decoys
            for (const d of v.decoys) {
              ctx.save();
              ctx.globalAlpha = 0.72;
              ctx.fillStyle = d.color;
              ctx.beginPath();
              ctx.arc(d.x, d.y, PLAYER_R - 2, 0, Math.PI * 2);
              ctx.fill();
              ctx.font = '14px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(d.emoji, d.x, d.y);
              ctx.restore();
            }

            // Interpolated players
            const alpha = Math.min(1, dt * 16);
            for (const p of v.players) {
              if (p.x === null || p.y === null || p.escaped) continue;
              const prev = posLerpRef.current.get(p.id) ?? { x: p.x, y: p.y };
              const lx = prev.x + (p.x - prev.x) * alpha;
              const ly = prev.y + (p.y - prev.y) * alpha;
              posLerpRef.current.set(p.id, { x: lx, y: ly });

              ctx.save();
              ctx.globalAlpha = p.caught ? 0.85 : p.cloaked ? (p.id === myPlayerId ? 0.48 : 0) : p.inCover ? 0.72 : 1;
              if (p.speedBoost) {
                ctx.strokeStyle = '#38BDF8';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(lx, ly, PLAYER_R + 5, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.fillStyle = p.role === 'seeker' ? '#F43F5E' : p.color;
              ctx.beginPath();
              ctx.arc(lx, ly, PLAYER_R, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = p.id === myPlayerId ? '#FFFFFF' : p.dashing ? '#FDE047' : '#0B0E14';
              ctx.lineWidth = p.id === myPlayerId ? 3 : 2;
              ctx.stroke();

              if (p.caught) {
                ctx.strokeStyle = '#FACC15';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.arc(lx, ly, PLAYER_R + 7, elapsed * 1.5, elapsed * 1.5 + Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
              }

              ctx.font = '15px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(p.caught ? '⛓' : p.role === 'seeker' ? '🔦' : p.emoji, lx, ly + 0.5);

              if (p.id === myPlayerId) {
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.moveTo(lx, ly - PLAYER_R - 4);
                ctx.lineTo(lx - 4, ly - PLAYER_R - 10);
                ctx.lineTo(lx + 4, ly - PLAYER_R - 10);
                ctx.closePath();
                ctx.fill();
              }
              ctx.restore();
            }

            // Smoke clouds
            for (const s of v.smokes) {
              const sg = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
              sg.addColorStop(0, 'rgba(203,213,225,0.88)');
              sg.addColorStop(1, 'rgba(100,116,139,0.08)');
              ctx.fillStyle = sg;
              ctx.beginPath();
              ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }}
        />
      </div>

      {/* Bottom Controls Deck — ALL buttons use onPointerDown for true simultaneous multi-touch! */}
      {!view.winnerId && (
        <div className="w-full shrink-0 space-y-1.5">
          {view.config.abilitiesEnabled && me && !me.caught && !me.escaped && (
            <div className={`grid gap-1.5 w-full ${isSeeker ? 'grid-cols-2' : 'grid-cols-4'}`}>
              {isSeeker ? (
                <>
                  <button
                    type="button"
                    disabled={me.radarCdMs > 0}
                    onPointerDown={abilityPointer('radar', me.radarCdMs > 0)}
                    className="rounded-xl border border-cyan-400/60 bg-cyan-500/20 disabled:opacity-45 py-2.5 text-[11px] font-black text-cyan-100 touch-none select-none cursor-pointer"
                  >
                    📡 Radar · {cdLabel(me.radarCdMs)}
                  </button>
                  <button
                    type="button"
                    disabled={me.surgeCdMs > 0}
                    onPointerDown={abilityPointer('surge', me.surgeCdMs > 0)}
                    className="rounded-xl border border-rose-400/60 bg-rose-500/20 disabled:opacity-45 py-2.5 text-[11px] font-black text-rose-100 touch-none select-none cursor-pointer"
                  >
                    🔦 Wide · {cdLabel(me.surgeCdMs)}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={me.smokeCdMs > 0}
                    onPointerDown={abilityPointer('smoke', me.smokeCdMs > 0)}
                    className="rounded-xl border border-slate-400/60 bg-slate-600/30 disabled:opacity-45 py-2.5 text-[11px] font-black text-slate-100 touch-none select-none cursor-pointer"
                  >
                    💨 {cdLabel(me.smokeCdMs)}
                  </button>
                  <button
                    type="button"
                    disabled={me.cloakCdMs > 0}
                    onPointerDown={abilityPointer('cloak', me.cloakCdMs > 0)}
                    className="rounded-xl border border-violet-400/60 bg-violet-500/20 disabled:opacity-45 py-2.5 text-[11px] font-black text-violet-100 touch-none select-none cursor-pointer"
                  >
                    👻 {cdLabel(me.cloakCdMs)}
                  </button>
                  <button
                    type="button"
                    disabled={me.decoyCdMs > 0}
                    onPointerDown={abilityPointer('decoy', me.decoyCdMs > 0)}
                    className="rounded-xl border border-emerald-400/60 bg-emerald-500/20 disabled:opacity-45 py-2.5 text-[11px] font-black text-emerald-100 touch-none select-none cursor-pointer"
                  >
                    🎭 {cdLabel(me.decoyCdMs)}
                  </button>
                  <button
                    type="button"
                    disabled={!nearVent || me.ventCdMs > 0}
                    onPointerDown={abilityPointer('vent', !nearVent || me.ventCdMs > 0)}
                    className={`rounded-xl border py-2.5 text-[11px] font-black touch-none select-none cursor-pointer disabled:opacity-40 ${
                      nearVent && me.ventCdMs <= 0
                        ? 'border-cyan-300 bg-cyan-500/35 text-cyan-100'
                        : 'border-slate-700 bg-slate-800/70 text-slate-400'
                    }`}
                  >
                    🌀 {nearVent && me.ventCdMs <= 0 ? `VENT ${nearVent.label}` : cdLabel(me.ventCdMs)}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Thumbstick + Info + Dash (simultaneous multi-touch!) */}
          <div className="flex items-center justify-between gap-3 px-2 pt-0.5">
            <div
              onPointerDown={handlePadDown}
              onPointerMove={handlePadMove}
              onPointerUp={handlePadEnd}
              onPointerCancel={handlePadEnd}
              className="relative h-24 w-24 rounded-full border-2 border-white/[0.14] bg-[#242636] flex items-center justify-center touch-none select-none shrink-0"
              aria-label="Movement thumbstick"
            >
              <div className="h-10 w-10 rounded-full border border-white/[0.1] pointer-events-none" />
              <div
                ref={knobRef}
                className={`absolute h-11 w-11 rounded-full border-2 border-white/80 pointer-events-none ${
                  isSeeker ? 'bg-rose-500/80' : 'bg-[#FF6B4A]/90'
                }`}
                style={{ willChange: 'transform' }}
              />
            </div>

            <div className="flex-1 min-w-0 text-center space-y-0.5 px-1">
              <div className="text-[11px] font-bold text-slate-200 line-clamp-2 leading-tight">
                {me?.caught
                  ? 'Wait for a teammate to rescue you!'
                  : me?.escaped
                    ? 'You escaped safely!'
                    : view.lastBanner}
              </div>
              <div className="text-[10px] text-slate-500 hidden sm:block">
                WASD · E Skill · Q Skill · V Vent · Space Dash
              </div>
            </div>

            {view.config.abilitiesEnabled && me && !me.caught && !me.escaped ? (
              <button
                type="button"
                disabled={me.dashCdMs > 0}
                onPointerDown={abilityPointer('dash', me.dashCdMs > 0)}
                className="h-24 w-24 rounded-full btn-3d-coral disabled:opacity-45 flex flex-col items-center justify-center text-xs font-black shrink-0 cursor-pointer touch-none select-none"
              >
                <span className="text-xl leading-none">⚡</span>
                <span className="mt-0.5">DASH</span>
                <span className="text-[10px] font-mono opacity-90">{cdLabel(me.dashCdMs)}</span>
              </button>
            ) : (
              <div className="h-24 w-24 shrink-0" />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const shadowStalkLivePlugin: GamePlugin<
  ShadowLiveState,
  ShadowLivePublicView,
  ShadowLiveAction,
  ShadowLiveConfig
> = {
  id: 'shadow-stalk-live',
  name: 'Shadow Stalk Live',
  tagline: 'Real-time Hide & Seek with Vents, Keys, Escape Gate, Rescues & Large Maps!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  partyCupEligible: true,
  rulesSummary: [
    'Use the left thumbstick while tapping skills/Dash with your right thumb simultaneously!',
    'Hiders grab 3 Golden Keys to open the top Escape Gate, hop between linked Vents (A↔B), or rescue trapped allies.',
    'Map auto-expands to Large for 5–8 players (or pick Compact / Large in lobby settings).',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🔦',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_SHADOW_LIVE_CONFIG,
  createInitialState: createInitialShadowLiveState,
  reduce: (s, a, id) => reduceShadowLive(s, a, id),
  projectForPlayer: projectShadowLive,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getShadowLiveBotAction,
  getBotMove: (s, id) => getShadowLiveBotAction(s, id, 'normal'),
  getRankings: (s) =>
    [...s.players]
      .sort(
        (a, b) =>
          Number(b.escaped) - Number(a.escaped) ||
          Number(b.role === 'hider' && !b.caught) - Number(a.role === 'hider' && !a.caught) ||
          b.score - a.score
      )
      .map((p) => p.id),
  describeAction: (_prev, action, next) => {
    if (action.type === 'ABILITY') {
      return { verb: `used ${action.kind}!`, tone: 'special' };
    }
    if (next.winnerId) return { verb: next.lastBanner, tone: 'good' };
    return null;
  },
  renderBoard: ShadowLiveBoard,
  renderSettings: ShadowLiveSettings,
};
