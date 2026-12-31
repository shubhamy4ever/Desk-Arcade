import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialOrbitState,
  getOrbitBotAction,
  projectOrbit,
  reduceOrbit,
  type OrbitAction,
  type OrbitState,
} from './logic';

const OrbitBoard: React.FC<GameBoardProps<OrbitState, OrbitAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(160, 16));
  const lastSeqRef = useRef(0);
  const smoothAnglesRef = useRef<Record<string, number>>({});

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

  useEffect(() => {
    const ev = view.lastEvent;
    if (!ev || ev.seq === lastSeqRef.current) return;
    lastSeqRef.current = ev.seq;
    const pIdx = view.players.findIndex((p) => p.id === ev.playerId);
    const cols = view.players.length <= 2 ? 2 : 2;
    const x = ((pIdx % cols) + 0.5) * (360 / cols);
    const y = view.players.length <= 2 ? 150 : Math.floor(pIdx / 2) * 150 + 75;
    if (ev.hit) {
      playSfx('score');
      particlesRef.current.spawnShockwave(x, y, view.players[pIdx]?.color || '#22D3EE', 70);
      particlesRef.current.spawnText(x, y - 10, `+${ev.gained}`, '#FACC15', 1.15);
    } else {
      playSfx('error');
      particlesRef.current.spawnText(x, y - 10, 'MISS', '#FB7185', 1.0);
    }
  }, [view.lastEvent, view.players]);

  const handleStrike = useCallback(() => {
    if (view.winnerId) return;
    const me = view.players.find((p) => p.id === myPlayerId);
    dispatch({ type: 'STRIKE', orbAngle: me?.orbAngle });
  }, [view.winnerId, view.players, myPlayerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleStrike();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStrike]);

  const secsLeft = Math.max(0, Math.ceil((view.timeLimitMs - view.simTimeMs) / 1000));

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="w-full shrink-0 flex items-center justify-between text-xs font-bold">
        <span className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1 text-cyan-200 font-mono">
          ⏱ {secsLeft}s
        </span>
        <span className="text-slate-300">Tap when white orb crosses your arc!</span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={360}
          logicalHeight={300}
          className="rounded-3xl border border-slate-700/80 bg-[#0D111A]"
          style={{
            width: 'min(100cqw, calc(100cqh * 360 / 300))',
            height: 'min(100cqh, calc(100cqw * 300 / 360))',
          }}
        onClick={handleStrike}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          const n = view.players.length;
          view.players.forEach((p, idx) => {
            const cols = 2;
            const rows = n <= 2 ? 1 : 2;
            const cellW = width / cols;
            const cellH = height / rows;
            const cx = (idx % cols) * cellW + cellW / 2;
            const cy = Math.floor(idx / cols) * cellH + cellH / 2;
            const r = Math.min(cellW, cellH) * 0.36;

            const prev = smoothAnglesRef.current[p.id] ?? p.orbAngle;
            const delta = Math.atan2(Math.sin(p.orbAngle - prev), Math.cos(p.orbAngle - prev));
            const smoothAngle = prev + delta * Math.min(1, dt * 20);
            smoothAnglesRef.current[p.id] = smoothAngle;

            const locked = view.simTimeMs < p.lockoutUntilMs;
            // Ring Base
            ctx.strokeStyle = locked ? 'rgba(244,63,94,0.4)' : 'rgba(71,85,105,0.45)';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();

            // Target Arc
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 12;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx, cy, r, p.targetAngle - p.arcSpan / 2, p.targetAngle + p.arcSpan / 2);
            ctx.stroke();

            // Orbiting white orb
            const ox = cx + Math.cos(smoothAngle) * r;
            const oy = cy + Math.sin(smoothAngle) * r;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(ox, oy, 8, 0, Math.PI * 2);
            ctx.fill();

            // Center Streak & Score
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 18px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`×${p.streak}`, cx, cy - 7);
            ctx.fillStyle = p.color;
            ctx.font = '800 11px ui-sans-serif, system-ui';
            ctx.fillText(`${p.score} pt`, cx, cy + 12);
          });

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleStrike}
        className="w-full shrink-0 rounded-2xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] cursor-pointer"
      >
        💫 STRIKE <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const orbitRingsPlugin: GamePlugin<
  OrbitState,
  OrbitState,
  OrbitAction,
  Record<string, never>
> = {
  id: 'orbit-rings',
  name: 'Rings',
  tagline: '40s neon timing duel — hit arcs to build ×5 streaks & reverse spin!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap when your white orb crosses the bright target arc.',
    'Hits score ×1..×5, reverse orbit direction, speed up & narrow the arc (58° → 32°).',
    'Miss resets streak to ×1 with a brief 0.35s lockout. Highest at 40s wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '💫',
  accentColor: '#22D3EE',
  defaultConfig: {},
  createInitialState: (players) => createInitialOrbitState(players),
  reduce: (s, a, id) => reduceOrbit(s, a, id),
  projectForPlayer: projectOrbit,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getOrbitBotAction,
  getBotMove: (s, id) => getOrbitBotAction(s, id, 'normal'),
  renderBoard: OrbitBoard,
};
