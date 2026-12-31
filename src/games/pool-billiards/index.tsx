import React, { useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_POOL_CONFIG,
  createInitialPoolState,
  getPoolBotAction,
  projectPool,
  reducePool,
  type PoolAction,
  type PoolConfig,
  type PoolState,
} from './logic';

const PoolSettings: React.FC<GameSettingsProps<PoolConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Rack Size</span>
    <div className="flex gap-1">
      {([7, 15] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ rackSize: r })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.rackSize === r
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {r}-Ball
        </button>
      ))}
    </div>
  </div>
);

const PoolBoard: React.FC<GameBoardProps<PoolState, PoolAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [angleDeg, setAngleDeg] = useState(0);
  const [power, setPower] = useState(0.85);
  const cur = view.players[view.turnIndex];
  const isMyTurn = cur?.id === myPlayerId && !view.winnerId;
  const cue = view.balls.find((b) => b.id === 0)!;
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
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.potted}🎱</span>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-center text-xs font-bold text-emerald-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={200}
        className="w-full rounded-3xl border-4 border-amber-900 bg-[#064E3B]"
        style={{ aspectRatio: '320 / 200' }}
        onFrame={({ ctx, width, height }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = '#065F46';
          ctx.fillRect(0, 0, width, height);
          // Pockets
          ctx.fillStyle = '#0B0E14';
          for (const [px, py] of [
            [16, 16], [160, 12], [304, 16],
            [16, 184], [160, 188], [304, 184],
          ]) {
            ctx.beginPath();
            ctx.arc(px, py, 14, 0, Math.PI * 2);
            ctx.fill();
          }

          // Cue Guideline
          if (isMyTurn) {
            ctx.setLineDash([4, 5]);
            ctx.strokeStyle = 'rgba(255,255,255,0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cue.x, cue.y);
            ctx.lineTo(cue.x + Math.cos(angleRad) * 165, cue.y + Math.sin(angleRad) * 165);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Balls
          for (const b of view.balls) {
            if (b.potted) continue;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = b.id === 0 ? '#94A3B8' : '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            if (b.id > 0) {
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '800 9px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(b.id), b.x, b.y);
            }
          }
        }}
      />

      {isMyTurn && (
        <div className="w-full glass-panel rounded-2xl p-3 space-y-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">Aim</span>
            <input type="range" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="flex-1 accent-cyan-400" />
            <span className="w-9 font-mono text-white text-right">{angleDeg}°</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 text-slate-400">Power</span>
            <input type="range" min={25} max={100} value={Math.round(power * 100)} onChange={(e) => setPower(Number(e.target.value) / 100)} className="flex-1 accent-emerald-400" />
            <span className="w-9 font-mono text-white text-right">{Math.round(power * 100)}%</span>
          </div>
          <button
            type="button"
            onClick={() => {
              playSfx('hit');
              dispatch({ type: 'SHOOT', angle: angleRad, power });
            }}
            className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
          >
            🎱 BREAK / SHOOT
          </button>
        </div>
      )}
    </div>
  );
};

export const poolBilliardsPlugin: GamePlugin<
  PoolState,
  PoolState,
  PoolAction,
  PoolConfig
> = {
  id: 'pool-billiards',
  name: 'Quick 8-Ball Pool',
  tagline: 'Fast 7-ball desk rack or full 15-ball billiards with cue guidelines!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 3,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: false,
  rulesSummary: [
    'Pocket all coloured balls first, then sink the black 8-ball to win.',
    'Sinking the 8-ball early loses instantly! Toggle 7-Ball or 15-Ball rack.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🎱',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_POOL_CONFIG,
  createInitialState: createInitialPoolState,
  reduce: (s, a, id) => reducePool(s, a, id),
  projectForPlayer: projectPool,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) => (s.winnerId ? null : s.players[s.turnIndex]?.id ?? null),
  getBotAction: getPoolBotAction,
  getBotMove: (s, id) => getPoolBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getPoolBotAction(s, id, 'normal'),
  renderBoard: PoolBoard,
  renderSettings: PoolSettings,
};

