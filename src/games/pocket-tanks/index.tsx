import React, { useEffect, useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  TANK_H,
  TANK_W,
  WEAPONS,
  createInitialPocketTanksState,
  reducePocketTanks,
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

  // Smooth 60fps shell flight & explosion burst animation via SVG refs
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

  const getGroundY = (x: number) => {
    const idx = Math.max(0, Math.min(view.heights.length - 1, Math.round(x / step)));
    return TANK_H - view.heights[idx];
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full flex items-center justify-between text-xs">
        <span className="font-bold truncate" style={{ color: active?.color || '#A3E635' }}>
          {view.lastBanner}
        </span>
        <span className="font-mono text-cyan-300 shrink-0 ml-2">
          Wind {view.wind > 0 ? `→${view.wind}` : view.wind < 0 ? `←${Math.abs(view.wind)}` : '0'}
        </span>
      </div>

      <div className="flex justify-between w-full gap-2">
        {view.players.map((p) => (
          <div key={p.id} className="flex-1 glass-panel rounded-xl px-3 py-1.5 text-xs">
            <div className="flex justify-between font-bold">
              <span style={{ color: p.color }}>{p.emoji} {p.nickname}</span>
              <span className="font-mono text-white">{p.hp}hp</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden">
              <div className="h-full" style={{ width: `${p.hp}%`, backgroundColor: p.color }} />
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full">
        <svg viewBox={`0 0 ${TANK_W} ${TANK_H}`} className="w-full rounded-xl bg-gradient-to-b from-[#0F172A] to-[#1E293B]">
          <polygon points={polyPoints} fill="#3F6212" stroke="#84CC16" strokeWidth={1.5} />
          {view.lastArc.length > 1 && (
            <polyline
              points={view.lastArc.map((pt) => `${pt.x},${pt.y}`).join(' ')}
              fill="none"
              stroke="#FBBF24"
              strokeWidth={2}
              strokeDasharray="4 3"
              opacity={0.55}
            />
          )}
          <circle ref={shellRef} r={4.5} fill="#FEF08A" opacity={0} />
          <circle ref={blastRef} r={10} fill="none" stroke="#FB7185" strokeWidth={4} opacity={0} />
          {view.players.map((p) => {
            const gy = getGroundY(p.x);
            return (
              <g key={p.id} transform={`translate(${p.x}, ${gy})`}>
                <rect x={-12} y={-10} width={24} height={10} rx={3} fill={p.color} />
                <circle cx={0} cy={-11} r={5} fill="#F8FAFC" />
              </g>
            );
          })}
        </svg>
      </div>

      {isMyTurn && (
        <div className="glass-panel rounded-2xl p-3 w-full space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <div className="flex justify-between"><span>Angle</span><span className="font-mono">{angle}°</span></div>
              <input type="range" min={10} max={170} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-lime-400" />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between"><span>Power</span><span className="font-mono">{power}%</span></div>
              <input type="range" min={20} max={100} value={power} onChange={(e) => setPower(Number(e.target.value))} className="w-full accent-amber-400" />
            </label>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(['standard', 'triple', 'bouncer', 'nuke'] as TankWeapon[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWeapon(w)}
                className={`rounded-lg border py-1 text-[10px] font-bold cursor-pointer ${
                  weapon === w ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-800 text-slate-400'
                }`}
              >
                {WEAPONS[w].label.split(' ')[0]}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: 'FIRE', angleDeg: angle, power, weapon })}
            className="w-full rounded-xl bg-rose-500 hover:bg-rose-400 py-2.5 text-sm font-black text-white cursor-pointer"
          >
            💥 Fire {WEAPONS[weapon].label}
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
  tagline: 'Destructible hill artillery with wind & 4 weapon types',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Adjust Angle, Power, and Weapon (Standard, Triple, Bouncer, Crater Nuke).',
    'Watch the wind indicator — shells carve craters into the hill!',
    'Reduce the enemy tank to 0 HP to win.',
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
    const shootRight = opp.x >= me.x;
    const angleDeg = shootRight
      ? Math.round(42 + Math.random() * 18)
      : Math.round(120 + Math.random() * 18);
    const dist = Math.abs(opp.x - me.x);
    const power = Math.max(35, Math.min(95, Math.round(dist * 0.26 - s.wind * 5 + (Math.random() - 0.5) * 14)));
    const weapons: TankWeapon[] = ['standard', 'triple', 'bouncer', 'nuke'];
    const weapon = weapons[Math.floor(Math.random() * weapons.length)];
    return { type: 'FIRE', angleDeg, power, weapon };
  },
  renderBoard: PocketTanksBoard,
};

