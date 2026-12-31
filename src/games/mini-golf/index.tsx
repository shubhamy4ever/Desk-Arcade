import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { MINIGOLF_HOLES } from '../../data/minigolf-holes';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_MINIGOLF_CONFIG,
  createInitialMiniGolfState,
  getMiniGolfBotAction,
  getScaledHole,
  projectMiniGolf,
  reduceMiniGolf,
  type MiniGolfAction,
  type MiniGolfConfig,
  type MiniGolfState,
} from './logic';

const MiniGolfSettings: React.FC<GameSettingsProps<MiniGolfConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Holes</span>
      <div className="flex gap-1">
        {([3, 5] as const).map((h) => (
          <button
            key={h}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, holeCount: h })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.holeCount === h
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {h} Holes
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Course Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, courseSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              (config.courseSize ?? 'auto') === sz
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (5+)' : sz}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const MiniGolfBoard: React.FC<GameBoardProps<MiniGolfState, MiniGolfAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [angleDeg, setAngleDeg] = useState(0);
  const [power, setPower] = useState(0.68);
  const smoothBallsRef = useRef<Record<string, { x: number; y: number }>>({});
  const cw = view.courseW || 320;
  const ch = view.courseH || 240;
  const hole = getScaledHole(MINIGOLF_HOLES[view.holeIndex], cw, ch);
  const me = view.players.find((p) => p.id === myPlayerId);
  const angleRad = (angleDeg * Math.PI) / 180;

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'STEP_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="flex flex-wrap gap-1.5 justify-center w-full shrink-0">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs font-bold"
            style={{ color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.totalStrokes}</span>
          </div>
        ))}
      </div>

      <div className="text-xs font-bold text-emerald-100 text-center shrink-0">{view.lastBanner}</div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={cw}
          logicalHeight={ch}
          className="rounded-3xl border-2 border-emerald-500/50 bg-[#0A3A28]"
          style={{
            width: `min(100cqw, calc(100cqh * ${cw} / ${ch}))`,
            height: `min(100cqh, calc(100cqw * ${ch} / ${cw}))`,
          }}
        onFrame={({ ctx, width, height, dt }) => {
          const k = Math.min(1, dt * 22);
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = '#047857';
          ctx.fillRect(0, 0, width, height);

          hole.sand.forEach((s) => { ctx.fillStyle = '#FACC15'; ctx.fillRect(s.x, s.y, s.w, s.h); });
          hole.water.forEach((w) => { ctx.fillStyle = '#0284C7'; ctx.fillRect(w.x, w.y, w.w, w.h); });
          if (hole.boost) {
            ctx.fillStyle = 'rgba(34,211,238,0.45)';
            ctx.fillRect(hole.boost.x, hole.boost.y, hole.boost.w, hole.boost.h);
          }
          hole.walls.forEach((w) => { ctx.fillStyle = '#92400E'; ctx.fillRect(w.x, w.y, w.w, w.h); });
          if (hole.gate) {
            const gy = hole.gate.y + Math.sin((view.simTimeMs / 1000) * hole.gate.speed) * hole.gate.ampY;
            ctx.fillStyle = '#B45309';
            ctx.fillRect(hole.gate.x, gy, hole.gate.w, hole.gate.h);
          }

          ctx.fillStyle = '#0B0E14';
          ctx.beginPath();
          ctx.arc(hole.cup.x, hole.cup.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2;
          ctx.stroke();

          if (me && !me.sunk) {
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(me.x, me.y);
            ctx.lineTo(me.x + Math.cos(angleRad) * (power * 150), me.y + Math.sin(angleRad) * (power * 150));
            ctx.stroke();
            ctx.setLineDash([]);
          }

          for (const p of view.players) {
            if (p.sunk) continue;
            const sb = smoothBallsRef.current[p.id];
            let bx = p.x;
            let by = p.y;
            if (sb && Math.hypot(p.x - sb.x, p.y - sb.y) < 80) {
              bx = sb.x + (p.x - sb.x) * k;
              by = sb.y + (p.y - sb.y) * k;
            }
            smoothBallsRef.current[p.id] = { x: bx, y: by };
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }}
      />
      </div>

      {me && !me.sunk && !view.winnerId && (
        <div className="w-full shrink-0 glass-panel rounded-2xl p-3 space-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-11 text-slate-400">Aim</span>
            <input type="range" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="flex-1 accent-amber-400" />
            <span className="w-9 font-mono text-white text-right">{angleDeg}°</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-11 text-slate-400">Power</span>
            <input type="range" min={20} max={100} value={Math.round(power * 100)} onChange={(e) => setPower(Number(e.target.value) / 100)} className="flex-1 accent-emerald-400" />
            <span className="w-9 font-mono text-white text-right">{Math.round(power * 100)}%</span>
          </div>
          <button
            type="button"
            onClick={() => {
              playSfx('tap');
              dispatch({ type: 'PUTT', angle: angleRad, power });
            }}
            className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
          >
            ⛳ PUTT! (Stroke #{me.strokes + 1}/8)
          </button>
        </div>
      )}
    </div>
  );
};

export const miniGolfPlugin: GamePlugin<
  MiniGolfState,
  MiniGolfState,
  MiniGolfAction,
  MiniGolfConfig
> = {
  id: 'mini-golf',
  name: 'Mini Golf',
  tagline: '5 handcrafted holes — sand, water, boosts & moving wooden gates!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 3,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Play simultaneously across 3 or 5 obstacle holes.',
    'Sand slows 3×, water adds +1 penalty & resets, moving gates block Holes 4–5.',
    'Lowest total strokes wins (max 8 strokes per hole).',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '⛳',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_MINIGOLF_CONFIG,
  createInitialState: createInitialMiniGolfState,
  reduce: (s, a, id) => reduceMiniGolf(s, a, id),
  projectForPlayer: projectMiniGolf,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getMiniGolfBotAction,
  getBotMove: (s, id) => getMiniGolfBotAction(s, id, 'normal'),
  renderBoard: MiniGolfBoard,
  renderSettings: MiniGolfSettings,
};
