import React, { useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  GOLF_HOLES,
  createInitialMiniGolfState,
  getMiniGolfBotAction,
  projectMiniGolf,
  reduceMiniGolf,
  type MiniGolfAction,
  type MiniGolfState,
} from './logic';

const MiniGolfBoard: React.FC<GameBoardProps<MiniGolfState, MiniGolfAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [angleDeg, setAngleDeg] = useState(0);
  const [power, setPower] = useState(0.7);
  const hole = GOLF_HOLES[view.holeIndex];
  const cur = view.players[view.turnIndex];
  const isMyTurn = cur?.id === myPlayerId && !view.winnerId;

  const angleRad = (angleDeg * Math.PI) / 180;

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className="rounded-xl border px-2.5 py-1 text-xs font-bold bg-slate-900/70"
            style={{ borderColor: idx === view.turnIndex ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.totalStrokes}</span>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-center text-xs font-bold text-emerald-100">
        Hole {view.holeIndex + 1}/{view.maxHoles} · {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={240}
        className="w-full rounded-3xl border-2 border-emerald-500/50 bg-[#0A3A28]"
        style={{ aspectRatio: '320 / 240' }}
        onFrame={({ ctx, width, height }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = '#047857';
          ctx.fillRect(0, 0, width, height);
          // Border rails
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, width - 10, height - 10);

          // Obstacle wall
          if (hole.wall) {
            ctx.fillStyle = '#92400E';
            ctx.fillRect(hole.wall.x, hole.wall.y, hole.wall.w, hole.wall.h);
          }

          // Cup + Flag
          ctx.fillStyle = '#0B0E14';
          ctx.beginPath();
          ctx.arc(hole.cup.x, hole.cup.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Dotted Aim Preview Line
          if (isMyTurn && cur) {
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(cur.x, cur.y);
            ctx.lineTo(cur.x + Math.cos(angleRad) * (power * 160), cur.y + Math.sin(angleRad) * (power * 160));
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Balls
          for (const p of view.players) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }}
      />

      {isMyTurn && (
        <div className="w-full glass-panel rounded-2xl p-3 space-y-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">Aim</span>
            <input type="range" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="flex-1 accent-amber-400" />
            <span className="w-9 font-mono text-white text-right">{angleDeg}°</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">Power</span>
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
            ⛳ PUTT!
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
  Record<string, never>
> = {
  id: 'mini-golf',
  name: 'Mini Golf',
  tagline: 'Bank shots & dotted aim lines across 5 handcrafted obstacle holes!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 3,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Adjust your aim angle and power slider to sink your ball in the fewest strokes.',
    'Lowest total strokes after 3 holes wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⛳',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialMiniGolfState(players),
  reduce: (s, a, id) => reduceMiniGolf(s, a, id),
  projectForPlayer: projectMiniGolf,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) => (s.winnerId ? null : s.players[s.turnIndex]?.id ?? null),
  getBotAction: getMiniGolfBotAction,
  getBotMove: (s, id) => getMiniGolfBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getMiniGolfBotAction(s, id, 'normal'),
  renderBoard: MiniGolfBoard,
};

