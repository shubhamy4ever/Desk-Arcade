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
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Pool Mode</span>
      <div className="flex gap-1">
        {([
          { id: 'color-pool', label: 'Colour Pool' },
          { id: '8-ball-7', label: '2p 8-Ball' },
        ] as const).map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, mode: m.id })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.mode === m.id
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Table Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, tableSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              (config.tableSize ?? 'auto') === sz
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (3+)' : sz}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const PoolBoard: React.FC<GameBoardProps<PoolState, PoolAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [angleDeg, setAngleDeg] = useState(0);
  const [power, setPower] = useState(0.88);
  const cur = view.players[view.turnIndex];
  const isMyTurn = cur?.id === myPlayerId && !view.winnerId;
  const cue = view.balls.find((b) => b.id === 0)!;
  const angleRad = (angleDeg * Math.PI) / 180;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="flex flex-wrap gap-1.5 justify-center w-full shrink-0">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className="rounded-xl border px-2.5 py-1 text-xs font-bold bg-slate-900/70"
            style={{ borderColor: idx === view.turnIndex ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.potted}/{p.targetCount}</span>
          </div>
        ))}
      </div>

      <div className="text-xs font-bold text-emerald-100 text-center shrink-0">{view.lastBanner}</div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={view.tableW || 320}
          logicalHeight={view.tableH || 200}
          className="rounded-3xl border-4 border-amber-900 bg-[#064E3B]"
          style={{
            width: `min(100cqw, calc(100cqh * ${view.tableW || 320} / ${view.tableH || 200}))`,
            height: `min(100cqh, calc(100cqw * ${view.tableH || 200} / ${view.tableW || 320}))`,
          }}
        onFrame={({ ctx, width, height }) => {
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = '#065F46';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#0B0E14';
          for (const [px, py] of [
            [16, 16], [width / 2, 12], [width - 16, 16],
            [16, height - 16], [width / 2, height - 12], [width - 16, height - 16],
          ]) {
            ctx.beginPath();
            ctx.arc(px, py, 14, 0, Math.PI * 2);
            ctx.fill();
          }

          // Dotted aim guideline + cue stick pulled back behind cue ball
          if (isMyTurn) {
            ctx.setLineDash([4, 5]);
            ctx.strokeStyle = 'rgba(255,255,255,0.78)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cue.x, cue.y);
            ctx.lineTo(cue.x + Math.cos(angleRad) * 165, cue.y + Math.sin(angleRad) * 165);
            ctx.stroke();
            ctx.setLineDash([]);

            const pull = 14 + power * 28;
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cue.x - Math.cos(angleRad) * pull, cue.y - Math.sin(angleRad) * pull);
            ctx.lineTo(cue.x - Math.cos(angleRad) * (pull + 58), cue.y - Math.sin(angleRad) * (pull + 58));
            ctx.stroke();
          }

          for (const b of view.balls) {
            if (b.potted) continue;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, 9.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = b.id === 0 ? '#94A3B8' : '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            // Specular highlight
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.beginPath();
            ctx.arc(b.x - 3, b.y - 3, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }}
      />
      </div>

      {isMyTurn && (
        <div className="w-full shrink-0 glass-panel rounded-2xl p-3 space-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-11 text-slate-400">Aim</span>
            <input type="range" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="flex-1 accent-cyan-400" />
            <span className="w-9 font-mono text-white text-right">{angleDeg}°</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-11 text-slate-400">Power</span>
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
            🎱 SHOOT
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
  name: 'Pool / Billiards',
  tagline: 'Authentic 2–4p Colour Pool (3 balls each) or 2p 8-Ball rack!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 3,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: false,
  rulesSummary: [
    'Colour Pool: pocket all 3 of YOUR colour balls to win (extra turn per pot!).',
    'Optional 2p 8-Ball mode: clear colours then sink the black 8-ball.',
    'Scratching respawns the cue ball and ends your turn.',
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
