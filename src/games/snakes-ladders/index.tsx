import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  CHAOS_TILES,
  DEFAULT_SNAKES_CONFIG,
  LADDERS,
  SNAKES,
  createInitialSnakesState,
  reduceSnakes,
  type SnakesAction,
  type SnakesConfig,
  type SnakesState,
} from './logic';

const DIE_FACE: Record<number, string> = { 1: '⚀', 2: '⚁', 3: '⚂', 4: '⚃', 5: '⚄', 6: '⚅' };
const CELL = 36;
const BOARD_PX = CELL * 10;

function squareCenter(num: number): [number, number] {
  const zero = Math.max(0, Math.min(99, num - 1));
  const rowFromBottom = Math.floor(zero / 10);
  const colRaw = zero % 10;
  const col = rowFromBottom % 2 === 1 ? 9 - colRaw : colRaw;
  const rowFromTop = 9 - rowFromBottom;
  return [col * CELL + CELL / 2, rowFromTop * CELL + CELL / 2];
}

const SnakesSettings: React.FC<GameSettingsProps<SnakesConfig>> = ({ config, onChange, disabled }) => (
  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
    <span className="text-slate-200">Chaos Mode (Shield, Leader Swap, Double Roll)</span>
    <input
      type="checkbox"
      disabled={disabled}
      checked={config.chaosMode}
      onChange={(e) => onChange({ chaosMode: e.target.checked })}
      className="accent-emerald-400"
    />
  </label>
);

const SnakesBoard: React.FC<GameBoardProps<SnakesState, SnakesAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  const squares = Array.from({ length: 100 }, (_, i) => i + 1);

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-black truncate" style={{ color: active?.color || '#10B981' }}>
            {isMyTurn ? 'YOUR TURN — Roll!' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
          </div>
          <div className="text-[11px] text-slate-300 truncate">{view.lastBanner}</div>
        </div>
        <div
          key={`sn_die_${view.seq}_${view.lastDice ?? 'none'}`}
          className="h-12 w-12 rounded-2xl bg-slate-900 border-2 border-emerald-400/60 flex items-center justify-center text-3xl shrink-0 animate-pop-in"
        >
          {view.lastDice ? DIE_FACE[view.lastDice] : '🎲'}
        </div>
      </div>

      {/* Rich SVG Board with REAL Curved Snakes & Wooden Ladders */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-3xl p-1.5 flex items-center justify-center"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        >
          <svg viewBox={`0 0 ${BOARD_PX} ${BOARD_PX}`} className="w-full h-full rounded-2xl bg-[#0F172A] select-none">
          {/* Checkerboard Tiles */}
          {squares.map((num) => {
            const [cx, cy] = squareCenter(num);
            const x = cx - CELL / 2;
            const y = cy - CELL / 2;
            const row = Math.floor((num - 1) / 10);
            const alt = (row + (num - 1)) % 2 === 0;
            const chaos = view.config.chaosMode ? CHAOS_TILES[num] : undefined;
            return (
              <g key={num}>
                <rect
                  x={x + 0.5}
                  y={y + 0.5}
                  width={CELL - 1}
                  height={CELL - 1}
                  rx={3}
                  fill={chaos ? 'rgba(251,191,36,0.22)' : num === 100 ? 'rgba(16,185,129,0.28)' : alt ? '#1E293B' : '#162032'}
                  stroke="#0F172A"
                  strokeWidth={0.8}
                />
                <text x={x + 3} y={y + 10} fontSize="8" fontWeight="bold" fill={num === 100 ? '#6EE7B7' : '#64748B'}>
                  {num}
                </text>
                {chaos && (
                  <text x={cx} y={cy + 6} textAnchor="middle" fontSize="11">
                    {chaos === 'shield' ? '🛡️' : chaos === 'double' ? '2×' : '⇄'}
                  </text>
                )}
              </g>
            );
          })}

          {/* Wooden-Rung Ladders (from bottom -> top) */}
          {Object.entries(LADDERS).map(([fromStr, to]) => {
            const [x1, y1] = squareCenter(Number(fromStr));
            const [x2, y2] = squareCenter(to);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = (-dy / len) * 5;
            const ny = (dx / len) * 5;
            const rungs = Math.max(3, Math.floor(len / 14));
            return (
              <g key={`lad_${fromStr}`} opacity={0.9}>
                <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#34D399" strokeWidth={2.6} strokeLinecap="round" />
                <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#34D399" strokeWidth={2.6} strokeLinecap="round" />
                {Array.from({ length: rungs }, (_, i) => {
                  const t = (i + 1) / (rungs + 1);
                  const rx = x1 + dx * t;
                  const ry = y1 + dy * t;
                  return (
                    <line key={i} x1={rx - nx} y1={ry - ny} x2={rx + nx} y2={ry + ny} stroke="#A7F3D0" strokeWidth={2} />
                  );
                })}
              </g>
            );
          })}

          {/* Curved Snakes (from head -> tail) with Eyes & Tongue */}
          {Object.entries(SNAKES).map(([headStr, tail]) => {
            const [x1, y1] = squareCenter(Number(headStr));
            const [x2, y2] = squareCenter(tail);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const sway = Number(headStr) % 2 === 0 ? 22 : -22;
            const c1x = (x1 + mx) / 2 + sway;
            const c1y = (y1 + my) / 2;
            const c2x = (mx + x2) / 2 - sway;
            const c2y = (my + y2) / 2;
            const d = `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
            return (
              <g key={`snk_${headStr}`} opacity={0.92}>
                <path d={d} fill="none" stroke="#9F1239" strokeWidth={7} strokeLinecap="round" />
                <path d={d} fill="none" stroke="#FB7185" strokeWidth={4} strokeDasharray="6 4" strokeLinecap="round" />
                {/* Snake Head */}
                <circle cx={x1} cy={y1} r={6.5} fill="#E11D48" stroke="#FFE4E6" strokeWidth={1.2} />
                <circle cx={x1 - 2.2} cy={y1 - 1.5} r={1.2} fill="#FFF" />
                <circle cx={x1 + 2.2} cy={y1 - 1.5} r={1.2} fill="#FFF" />
                <line x1={x1} y1={y1 + 6} x2={x1} y2={y1 + 10} stroke="#FDA4AF" strokeWidth={1.2} />
              </g>
            );
          })}

          {/* Player Tokens */}
          {view.players.map((p, idx) => {
            const [bx, by] = squareCenter(Math.max(1, p.pos));
            const ox = ((idx % 2) - 0.5) * 10;
            const oy = idx >= 2 ? 6 : -2;
            return (
              <g key={p.id} style={{ transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)' }} transform={`translate(${bx + ox}, ${by + oy})`}>
                <circle r={9.5} fill={p.color} stroke="#0F172A" strokeWidth={2} />
                <text y={3.5} textAnchor="middle" fontSize="10">{p.emoji}</text>
              </g>
            );
          })}
        </svg>
        </div>
      </div>

      {/* Pinned Player Positions Strip + Roll Control */}
      <div className="w-full shrink-0 space-y-1.5">
        <div className="flex flex-wrap justify-center gap-1.5">
          {view.players.map((p) => (
            <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: p.color }}>
              {p.emoji} {p.nickname}: <span className="font-mono text-white">{p.pos}</span>
              {p.hasShield ? ' 🛡️' : ''}
            </div>
          ))}
        </div>

        {isMyTurn && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'ROLL' })}
            className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer"
          >
            🎲 Roll Die
          </button>
        )}
      </div>
    </div>
  );
};

export const snakesLaddersPlugin: GamePlugin<
  SnakesState,
  SnakesState,
  SnakesAction,
  SnakesConfig
> = {
  id: 'snakes-ladders',
  name: 'Snakes & Ladders',
  tagline: 'Illustrated 10×10 board with curved snakes, ladders & Chaos Mode',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Roll 1–6 to advance from 1 to exact square 100.',
    'Wooden ladders climb up; red snakes slide down (blocked if holding a 🛡️ Shield).',
    'Chaos Mode adds Shield (🛡), Double Roll (2×), and Leader Swap (⇄) tiles.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🐍',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_SNAKES_CONFIG,
  createInitialState: createInitialSnakesState,
  reduce: (s, a, id) => reduceSnakes(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) =>
    !s.winnerId && s.players[s.currentTurnIndex]?.id === botId ? { type: 'ROLL' } : null,
  getAutoMove: () => ({ type: 'ROLL' }),
  renderBoard: SnakesBoard,
  renderSettings: SnakesSettings,
};
