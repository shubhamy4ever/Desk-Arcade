import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  ARENA_H,
  ARENA_W,
  DEFAULT_SHADOW_LIVE_CONFIG,
  PLAYER_R,
  createInitialShadowLiveState,
  getShadowLiveBotAction,
  projectShadowLive,
  reduceShadowLive,
  type ShadowLiveAction,
  type ShadowLiveConfig,
  type ShadowLiveMapId,
  type ShadowLivePublicView,
  type ShadowLiveState,
} from './logic';

const ShadowLiveSettings: React.FC<GameSettingsProps<ShadowLiveConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Arena Map</span>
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
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Timer</span>
      <div className="flex gap-1">
        {([45, 60, 90] as const).map((sec) => (
          <button
            key={sec}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, durationSec: sec })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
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
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Flashlight</span>
      <div className="flex gap-1">
        {(['narrow', 'wide'] as const).map((v) => (
          <button
            key={v}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, visionMode: v })}
            className={`rounded-lg border px-2.5 py-1 font-bold capitalize cursor-pointer ${
              config.visionMode === v
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Abilities</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, abilitiesEnabled: !config.abilitiesEnabled })}
        className={`rounded-lg border px-3 py-1 font-bold cursor-pointer ${
          config.abilitiesEnabled
            ? 'border-violet-400 bg-violet-500/20 text-violet-200'
            : 'border-slate-700 text-slate-400'
        }`}
      >
        {config.abilitiesEnabled ? 'ON' : 'OFF'}
      </button>
    </div>
  </div>
);

const ShadowLiveBoard: React.FC<
  GameBoardProps<ShadowLivePublicView, ShadowLiveAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const stickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const posLerpRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const viewRef = useRef(view);
  viewRef.current = view;

  const me = view.players.find((p) => p.id === myPlayerId);
  const isSeeker = me?.role === 'seeker';

  // Host 30Hz authoritative physics tick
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

  // Continuous keyboard + joystick movement sender (~20Hz)
  useEffect(() => {
    if (view.winnerId) return;
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) {
        e.preventDefault();
        keysRef.current.add(e.key.toLowerCase());
      } else if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'ABILITY', kind: 'dash' });
      } else if (e.key === '1') {
        dispatch({ type: 'ABILITY', kind: isSeeker ? 'radar' : 'smoke' });
      } else if (e.key === '2') {
        dispatch({ type: 'ABILITY', kind: isSeeker ? 'surge' : 'cloak' });
      } else if (e.key === '3' && !isSeeker) {
        dispatch({ type: 'ABILITY', kind: 'decoy' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    const moveId = setInterval(() => {
      const k = keysRef.current;
      let dx = stickRef.current.dx;
      let dy = stickRef.current.dy;
      if (k.has('arrowleft') || k.has('a')) dx -= 1;
      if (k.has('arrowright') || k.has('d')) dx += 1;
      if (k.has('arrowup') || k.has('w')) dy -= 1;
      if (k.has('arrowdown') || k.has('s')) dy += 1;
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

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    stickOriginRef.current = { x: e.clientX, y: e.clientY };
    stickRef.current = { dx: 0, dy: 0 };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stickOriginRef.current) return;
    const dx = (e.clientX - stickOriginRef.current.x) / 42;
    const dy = (e.clientY - stickOriginRef.current.y) / 42;
    const mag = Math.hypot(dx, dy);
    stickRef.current = mag > 1 ? { dx: dx / mag, dy: dy / mag } : { dx, dy };
  };

  const handlePointerEnd = () => {
    stickOriginRef.current = null;
    stickRef.current = { dx: 0, dy: 0 };
  };

  const secsLeft = Math.ceil(view.timeLeftMs / 1000);
  const aliveHiders = view.players.filter((p) => p.role === 'hider' && !p.caught).length;

  const fireAbility = (kind: 'dash' | 'smoke' | 'cloak' | 'decoy' | 'radar' | 'surge') => {
    playSfx(kind === 'radar' ? 'countdown' : kind === 'smoke' ? 'hit' : 'tap');
    dispatch({ type: 'ABILITY', kind });
  };

  const cdLabel = (ms: number) => (ms > 0 ? `${Math.ceil(ms / 1000)}s` : 'RDY');

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2.5 pb-2 w-full max-w-2xl mx-auto">
      {/* Compact Role / Timer / Alive HUD */}
      <div className="w-full rounded-2xl border border-white/[0.08] bg-[#242636] px-3 py-1.5 flex items-center justify-between text-xs font-bold shrink-0">
        <span className={isSeeker ? 'text-rose-300' : 'text-cyan-300'}>
          {isSeeker ? '🔦 SEEKER' : me?.caught ? '💀 CAUGHT' : '🫥 HIDER'}
        </span>
        <span className="font-mono text-amber-300 tabular-nums">
          ⏱ {secsLeft}s
        </span>
        <span className="text-emerald-300 tabular-nums">
          {aliveHiders} hiding
        </span>
      </div>

      {/* Live 2D Top-Down Stealth Arena */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={ARENA_W}
          logicalHeight={ARENA_H}
          className="rounded-3xl border-2 border-white/[0.12] bg-[#0B101A]"
          style={{
            width: `min(100cqw, calc(100cqh * ${ARENA_W} / ${ARENA_H}))`,
            height: `min(100cqh, calc(100cqw * ${ARENA_H} / ${ARENA_W}))`,
          }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          const v = viewRef.current;
          ctx.clearRect(0, 0, width, height);

          // Floor grid
          ctx.fillStyle = '#0D1320';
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

          // Cover shadow zones (drawn under players)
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

          // Seeker flashlight cone
          const seeker = v.players.find((p) => p.role === 'seeker');
          if (seeker && seeker.x !== null && seeker.y !== null) {
            const sp = posLerpRef.current.get(seeker.id) ?? { x: seeker.x, y: seeker.y };
            const grad = ctx.createRadialGradient(sp.x, sp.y, 10, sp.x, sp.y, v.visionRange);
            grad.addColorStop(0, 'rgba(251,191,36,0.34)');
            grad.addColorStop(1, 'rgba(251,191,36,0.02)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.arc(sp.x, sp.y, v.visionRange, seeker.angle - v.visionHalfAngle, seeker.angle + v.visionHalfAngle);
            ctx.closePath();
            ctx.fill();
          }

          // Solid walls / rooms / pillars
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

          // Radar sonar ring
          if (v.radarPing) {
            const pr = 16 + ((elapsed * 90) % 54);
            ctx.strokeStyle = `rgba(34,211,238,${Math.max(0.15, 1 - pr / 72)})`;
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

          // Smooth interpolated players
          const alpha = Math.min(1, dt * 16);
          for (const p of v.players) {
            if (p.x === null || p.y === null) continue;
            const prev = posLerpRef.current.get(p.id) ?? { x: p.x, y: p.y };
            const lx = prev.x + (p.x - prev.x) * alpha;
            const ly = prev.y + (p.y - prev.y) * alpha;
            posLerpRef.current.set(p.id, { x: lx, y: ly });

            ctx.save();
            ctx.globalAlpha = p.caught ? 0.35 : p.cloaked ? (p.id === myPlayerId ? 0.45 : 0) : p.inCover ? 0.72 : 1;
            ctx.fillStyle = p.role === 'seeker' ? '#F43F5E' : p.color;
            ctx.beginPath();
            ctx.arc(lx, ly, PLAYER_R, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = p.id === myPlayerId ? '#FFFFFF' : p.dashing ? '#FDE047' : '#0B0E14';
            ctx.lineWidth = p.id === myPlayerId ? 3 : 2;
            ctx.stroke();
            ctx.font = '15px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.role === 'seeker' ? '🔦' : p.emoji, lx, ly + 0.5);
            ctx.restore();
          }

          // Smoke clouds on top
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

      {/* Ability Buttons */}
      {view.config.abilitiesEnabled && me && !me.caught && !view.winnerId && (
        <div className={`grid gap-1.5 w-full shrink-0 ${isSeeker ? 'grid-cols-3' : 'grid-cols-4'}`}>
          <button
            type="button"
            disabled={me.dashCdMs > 0}
            onClick={() => fireAbility('dash')}
            className="rounded-xl border border-amber-400/60 bg-amber-500/20 disabled:opacity-45 py-2 text-[11px] font-black text-amber-100 cursor-pointer"
          >
            ⚡ Dash · {cdLabel(me.dashCdMs)}
          </button>
          {isSeeker ? (
            <>
              <button
                type="button"
                disabled={me.radarCdMs > 0}
                onClick={() => fireAbility('radar')}
                className="rounded-xl border border-cyan-400/60 bg-cyan-500/20 disabled:opacity-45 py-2 text-[11px] font-black text-cyan-100 cursor-pointer"
              >
                📡 Radar · {cdLabel(me.radarCdMs)}
              </button>
              <button
                type="button"
                disabled={me.surgeCdMs > 0}
                onClick={() => fireAbility('surge')}
                className="rounded-xl border border-rose-400/60 bg-rose-500/20 disabled:opacity-45 py-2 text-[11px] font-black text-rose-100 cursor-pointer"
              >
                🔦 Wide · {cdLabel(me.surgeCdMs)}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={me.smokeCdMs > 0}
                onClick={() => fireAbility('smoke')}
                className="rounded-xl border border-slate-400/60 bg-slate-600/30 disabled:opacity-45 py-2 text-[11px] font-black text-slate-100 cursor-pointer"
              >
                💨 Smoke · {cdLabel(me.smokeCdMs)}
              </button>
              <button
                type="button"
                disabled={me.cloakCdMs > 0}
                onClick={() => fireAbility('cloak')}
                className="rounded-xl border border-violet-400/60 bg-violet-500/20 disabled:opacity-45 py-2 text-[11px] font-black text-violet-100 cursor-pointer"
              >
                👻 Cloak · {cdLabel(me.cloakCdMs)}
              </button>
              <button
                type="button"
                disabled={me.decoyCdMs > 0}
                onClick={() => fireAbility('decoy')}
                className="rounded-xl border border-emerald-400/60 bg-emerald-500/20 disabled:opacity-45 py-2 text-[11px] font-black text-emerald-100 cursor-pointer"
              >
                🎭 Decoy · {cdLabel(me.decoyCdMs)}
              </button>
            </>
          )}
        </div>
      )}

      <div className="text-[10px] text-slate-500 text-center">
        Drag anywhere on the map (or WASD / Arrows) to move · Space = Dash
      </div>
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
  tagline: 'Real-time 2D top-down Hide & Seek with flashlight, smoke, cloak & decoy!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  partyCupEligible: true,
  rulesSummary: [
    'Drag anywhere on the map (or use WASD/Arrows) to run and hide behind walls & dashed shadow zones.',
    'Hiders use Smoke Bomb, Ghost Cloak, Decoy Clone & Dash to survive until time runs out.',
    'Seeker hunts with a live flashlight cone, Radar Pulse, Wide Beam & Dash.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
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
      .sort((a, b) => Number(b.role === 'hider' && !b.caught) - Number(a.role === 'hider' && !a.caught) || b.score - a.score)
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

