import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  TANK_H,
  TANK_W,
  WEAPONS,
  createInitialPocketTanksState,
  previewTankTrail,
  reducePocketTanks,
  tankGroundY,
  type PocketTanksAction,
  type PocketTanksState,
  type TankWeapon,
} from './logic';

const PocketTanksBoard: React.FC<GameBoardProps<PocketTanksState, PocketTanksAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const [angle, setAngle] = useState(view.currentTurnIndex === 0 ? 45 : 135);
  const [power, setPower] = useState(65);
  const [weapon, setWeapon] = useState<TankWeapon>('standard');
  const shellRef = useRef<SVGCircleElement | null>(null);
  const blastRef = useRef<SVGCircleElement | null>(null);
  const lastSeqRef = useRef<number>(view.seq);

  // Auto-face opponent when switching turns
  useEffect(() => {
    if (isMyTurn) {
      const opp = view.players.find((p) => p.id !== myPlayerId);
      if (opp && active) {
        setAngle((prev) => {
          if (opp.x >= active.x && prev > 90) return 45;
          if (opp.x < active.x && prev < 90) return 135;
          return prev;
        });
      }
    }
  }, [isMyTurn, myPlayerId, active, view.players]);

  // Smooth 60fps shell flight & explosion burst animation
  useEffect(() => {
    const arc = view.lastArc;
    if (!arc || arc.length < 2 || view.seq === lastSeqRef.current) return;
    lastSeqRef.current = view.seq;
    const duration = Math.min(900, Math.max(360, arc.length * 18));
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      if (t < 0.8) {
        const p = t / 0.8;
        const idx = p * (arc.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(arc.length - 1, i0 + 1);
        const a = idx - i0;
        const x = arc[i0].x + (arc[i1].x - arc[i0].x) * a;
        const y = arc[i0].y + (arc[i1].y - arc[i0].y) * a;
        shellRef.current?.setAttribute('cx', String(x));
        shellRef.current?.setAttribute('cy', String(y));
        shellRef.current?.setAttribute('opacity', '1');
        blastRef.current?.setAttribute('opacity', '0');
      } else {
        const end = arc[arc.length - 1];
        const bp = (t - 0.8) / 0.2;
        shellRef.current?.setAttribute('opacity', '0');
        blastRef.current?.setAttribute('cx', String(end.x));
        blastRef.current?.setAttribute('cy', String(end.y));
        blastRef.current?.setAttribute('r', String(6 + bp * 32));
        blastRef.current?.setAttribute('opacity', String(1 - bp));
      }
      if (t < 1) rafId = requestAnimationFrame(tick);
      else blastRef.current?.setAttribute('opacity', '0');
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [view.seq, view.lastArc]);

  const step = TANK_W / (view.heights.length - 1);
  const polyPoints = [
    `0,${TANK_H}`,
    ...view.heights.map((h, i) => `${i * step},${TANK_H - h}`),
    `${TANK_W},${TANK_H}`,
  ].join(' ');

  // LIVE dotted aim trajectory preview!
  const aimPreview = useMemo(() => {
    if (!isMyTurn || !active || weapon === 'repair') return [];
    return previewTankTrail(active.x, view.heights, angle, power, view.wind, 28);
  }, [isMyTurn, active, view.heights, angle, power, view.wind, weapon]);

  const barrelRad = (angle * Math.PI) / 180;

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full flex items-center justify-between text-xs">
        <span className="font-bold truncate" style={{ color: active?.color || '#A3E635' }}>
          {view.lastBanner}
        </span>
        <span className="font-mono text-cyan-300 shrink-0 ml-2 font-bold">
          Wind {view.wind > 0 ? `→${view.wind}` : view.wind < 0 ? `←${Math.abs(view.wind)}` : '0'}
        </span>
      </div>

      <div className="flex justify-between w-full gap-2">
        {view.players.map((p) => (
          <div key={p.id} className="flex-1 glass-panel rounded-xl px-3 py-1.5 text-xs">
            <div className="flex justify-between font-bold">
              <span style={{ color: p.color }} className="truncate">{p.emoji} {p.nickname}</span>
              <span className="font-mono text-white">{p.hp}hp</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden">
              <div className="h-full w-full origin-left transition-transform duration-300" style={{ transform: `scaleX(${Math.max(0, Math.min(1, p.hp / 100))})`, backgroundColor: p.color }} />
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full">
        <svg viewBox={`0 0 ${TANK_W} ${TANK_H}`} className="w-full rounded-xl bg-gradient-to-b from-[#0B1220] to-[#1E293B]">
          {/* Subtle sky stars */}
          <circle cx="48" cy="24" r="1" fill="#FFF" opacity="0.4" />
          <circle cx="142" cy="18" r="1.2" fill="#FFF" opacity="0.35" />
          <circle cx="268" cy="30" r="1" fill="#FFF" opacity="0.45" />
          <circle cx="315" cy="16" r="1.1" fill="#FFF" opacity="0.3" />

          {/* Destructible Hill */}
          <polygon points={polyPoints} fill="#365314" stroke="#84CC16" strokeWidth={1.6} />

          {/* Previous shot faint trail */}
          {view.lastArc.length > 1 && (
            <polyline
              points={view.lastArc.map((pt) => `${pt.x},${pt.y}`).join(' ')}
              fill="none"
              stroke="#FBBF24"
              strokeWidth={1.5}
              strokeDasharray="3 4"
              opacity={0.3}
            />
          )}

          {/* LIVE Aim Preview Trail */}
          {aimPreview.map((pt, i) => (
            <circle
              key={i}
              cx={pt.x}
              cy={pt.y}
              r={i % 2 === 0 ? 2.2 : 1.4}
              fill="#22D3EE"
              opacity={Math.max(0.18, 1 - i / aimPreview.length)}
            />
          ))}

          {/* Flying Shell & Blast */}
          <circle ref={shellRef} r={4.5} fill="#FEF08A" opacity={0} />
          <circle ref={blastRef} r={10} fill="none" stroke="#FB7185" strokeWidth={4} opacity={0} />

          {/* Tanks with Live Aim Barrel */}
          {view.players.map((p) => {
            const gy = tankGroundY(view.heights, p.x);
            const showMyBarrel = isMyTurn && p.id === myPlayerId;
            return (
              <g key={p.id} transform={`translate(${p.x}, ${gy})`}>
                {showMyBarrel && (
                  <line
                    x1={0}
                    y1={-10}
                    x2={Math.cos(barrelRad) * 20}
                    y2={-10 - Math.sin(barrelRad) * 20}
                    stroke="#F8FAFC"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                  />
                )}
                <rect x={-13} y={-10} width={26} height={10} rx={4} fill={p.color} stroke="#0F172A" strokeWidth={1.2} />
                <circle cx={0} cy={-11} r={5.5} fill="#F8FAFC" stroke={p.color} strokeWidth={1.5} />
              </g>
            );
          })}
        </svg>
      </div>

      {isMyTurn && active && (
        <div className="glass-panel rounded-2xl p-3 w-full space-y-2.5 text-xs">
          {/* Move Tank Left/Right */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={active.movesLeft <= 0}
              onClick={() => dispatch({ type: 'MOVE', dir: 'left' })}
              className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 px-3 py-1.5 font-bold cursor-pointer"
            >
              ◀ Move
            </button>
            <span className="text-[11px] font-mono text-slate-400">Fuel: {'▮'.repeat(active.movesLeft)}</span>
            <button
              type="button"
              disabled={active.movesLeft <= 0}
              onClick={() => dispatch({ type: 'MOVE', dir: 'right' })}
              className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 px-3 py-1.5 font-bold cursor-pointer"
            >
              Move ▶
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between"><span>Angle</span><span className="font-mono font-bold text-cyan-300">{angle}°</span></div>
              <input type="range" min={10} max={170} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between"><span>Power</span><span className="font-mono font-bold text-amber-300">{power}%</span></div>
              <input type="range" min={20} max={100} value={power} onChange={(e) => setPower(Number(e.target.value))} className="w-full accent-amber-400" />
            </label>
          </div>

          {/* 6 Weapons & Abilities */}
          <div className="grid grid-cols-3 gap-1.5">
            {(['standard', 'triple', 'bouncer', 'cluster', 'nuke', 'repair'] as TankWeapon[]).map((w) => {
              const disabledAmmo =
                (w === 'nuke' && active.nukesLeft <= 0) ||
                (w === 'repair' && active.repairsLeft <= 0);
              const badge = w === 'nuke' ? ` (${active.nukesLeft})` : w === 'repair' ? ` (${active.repairsLeft})` : '';
              return (
                <button
                  key={w}
                  type="button"
                  disabled={disabledAmmo}
                  onClick={() => setWeapon(w)}
                  className={`rounded-lg border py-1.5 text-[10px] font-bold cursor-pointer disabled:opacity-35 ${
                    weapon === w
                      ? w === 'repair'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {WEAPONS[w].emoji} {WEAPONS[w].label}{badge}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: 'FIRE', angleDeg: angle, power, weapon })}
            className={`w-full rounded-xl py-2.5 text-sm font-black cursor-pointer transition ${
              weapon === 'repair'
                ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            {weapon === 'repair' ? '✚ Use Repair Kit (+25 HP)' : `💥 Fire ${WEAPONS[weapon].label}`}
          </button>
        </div>
      )}
    </div>
  );
};

export const pocketTanksPlugin: GamePlugin<
  PocketTanksState,
  PocketTanksState,
  PocketTanksAction,
  Record<string, never>
> = {
  id: 'pocket-tanks',
  name: 'Pocket Tanks',
  tagline: 'Live aim trail, destructible hills, move fuel & 6 weapons!',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Use the live dotted aim trail & barrel to dial in Angle and Power against wind.',
    'Move left/right (3 fuel per turn) to dodge craters or get a better shot.',
    '6 abilities: Standard, Triple, Bouncer, Cluster Bomb, Crater Nuke (2×), and Repair Kit (+25 HP).',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🎯',
  accentColor: '#A3E635',
  defaultConfig: {},
  createInitialState: (players) => createInitialPocketTanksState(players),
  reduce: (s, a, id) => reducePocketTanks(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const me = s.players[s.currentTurnIndex];
    const opp = s.players.find((p) => p.id !== botId);
    if (s.winnerId || !me || me.id !== botId || !opp) return null;
    if (me.hp <= 45 && me.repairsLeft > 0) {
      return { type: 'FIRE', angleDeg: 45, power: 50, weapon: 'repair' };
    }
    const shootRight = opp.x >= me.x;
    const angleDeg = shootRight ? Math.round(42 + Math.random() * 18) : Math.round(120 + Math.random() * 18);
    const dist = Math.abs(opp.x - me.x);
    const power = Math.max(35, Math.min(95, Math.round(dist * 0.26 - s.wind * 5 + (Math.random() - 0.5) * 14)));
    const weapons: TankWeapon[] = ['standard', 'triple', 'bouncer', 'cluster', ...(me.nukesLeft > 0 ? ['nuke' as const] : [])];
    const weapon = weapons[Math.floor(Math.random() * weapons.length)];
    return { type: 'FIRE', angleDeg, power, weapon };
  },
  renderBoard: PocketTanksBoard,
};
