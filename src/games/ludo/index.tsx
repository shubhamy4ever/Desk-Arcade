import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_LUDO_CONFIG,
  LUDO_SAFE_INDICES,
  createInitialLudoState,
  getGlobalPos,
  getMovableTokens,
  reduceLudo,
  type LudoAction,
  type LudoConfig,
  type LudoState,
} from './logic';

const DIE_FACE: Record<number, string> = { 1: '⚀', 2: '⚁', 3: '⚂', 4: '⚃', 5: '⚄', 6: '⚅' };

// Exact classic 15x15 Ludo outer 52-square track (row, col), clockwise starting at Seat 0 (Red-top-left) entry (6,1)
const OUTER_TRACK: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
  [6, 0],
];

const HOME_LANES: Array<Array<[number, number]>> = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]], // seat 0
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]], // seat 1
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]], // seat 2
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]], // seat 3
];

const BASE_SLOTS: Array<Array<[number, number]>> = [
  [[1.8, 1.8], [1.8, 3.6], [3.6, 1.8], [3.6, 3.6]],
  [[1.8, 10.8], [1.8, 12.6], [3.6, 10.8], [3.6, 12.6]],
  [[10.8, 10.8], [10.8, 12.6], [12.6, 10.8], [12.6, 12.6]],
  [[10.8, 1.8], [10.8, 3.6], [12.6, 1.8], [12.6, 3.6]],
];

const YARD_COLORS = ['#F43F5E', '#22D3EE', '#A3E635', '#FBBF24'];

function tokenGridCoord(seat: number, tokenIdx: number, prog: number): [number, number] {
  if (prog < 0) return BASE_SLOTS[seat]?.[tokenIdx] ?? [2, 2];
  if (prog >= 57) return [7 + (seat === 0 ? 0 : seat === 1 ? -0.4 : seat === 2 ? 0 : 0.4), 7 + (seat === 0 ? -0.4 : seat === 2 ? 0.4 : 0)];
  if (prog >= 51) return HOME_LANES[seat]?.[prog - 51] ?? [7, 7];
  const g = getGlobalPos(seat, prog);
  return g !== null ? OUTER_TRACK[g] : [7, 7];
}

const LudoSettings: React.FC<GameSettingsProps<LudoConfig>> = ({ config, onChange, disabled }) => (
  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
    <span className="text-slate-200">Quick Mode (1 unlocked, 2 home to win)</span>
    <input
      type="checkbox"
      disabled={disabled}
      checked={config.quickMode}
      onChange={(e) => onChange({ quickMode: e.target.checked })}
      className="accent-cyan-400"
    />
  </label>
);

const LudoBoard: React.FC<GameBoardProps<LudoState, LudoAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && view.phase !== 'finished';
  const movable = isMyTurn && view.phase === 'move' && view.dice
    ? new Set(getMovableTokens(active, view.dice))
    : new Set<number>();

  const cell = 24;
  const boardPx = 15 * cell;

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      {/* Status + Big Dice */}
      <div className="glass-panel rounded-2xl px-3.5 py-2 w-full flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-black truncate" style={{ color: active?.color || '#FF8A70' }}>
            {isMyTurn ? (view.phase === 'roll' ? 'YOUR TURN — Roll!' : 'TAP A GLOWING TOKEN!') : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
          </div>
          <div className="text-[11px] text-[#C6CAE0] truncate">{view.lastBanner}</div>
        </div>
        <div
          key={`ludo_die_${view.seq}_${view.dice ?? 'none'}`}
          className="h-11 w-11 rounded-2xl bg-[#1A1B26] border-2 border-[#FF6B4A]/70 flex items-center justify-center text-3xl shrink-0 animate-pop-in"
        >
          {view.dice ? DIE_FACE[view.dice] : '🎲'}
        </div>
      </div>

      {/* Real Classic 15×15 Cross SVG Ludo Board — scales to fill available screen */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-3xl p-1.5 flex items-center justify-center"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        >
          <svg viewBox={`0 0 ${boardPx} ${boardPx}`} className="w-full h-full rounded-2xl bg-[#151722] select-none">
          {/* 4 Home Yards */}
          {[
            { x: 0, y: 0, seat: 0 },
            { x: 9 * cell, y: 0, seat: 1 },
            { x: 9 * cell, y: 9 * cell, seat: 2 },
            { x: 0, y: 9 * cell, seat: 3 },
          ].map(({ x, y, seat }) => {
            const p = view.players[seat];
            const col = p?.color || YARD_COLORS[seat];
            return (
              <g key={seat}>
                <rect x={x + 2} y={y + 2} width={6 * cell - 4} height={6 * cell - 4} rx={12} fill={`${col}28`} stroke={col} strokeWidth={2} />
                <rect x={x + cell} y={y + cell} width={4 * cell} height={4 * cell} rx={10} fill="#0F172A" stroke={`${col}88`} strokeWidth={1.5} />
              </g>
            );
          })}

          {/* Outer 52 track squares */}
          {OUTER_TRACK.map(([r, c], idx) => {
            const isSafe = LUDO_SAFE_INDICES.has(idx);
            const entrySeat = idx % 13 === 0 ? Math.floor(idx / 13) : -1;
            const entryColor = entrySeat >= 0 ? view.players[entrySeat]?.color || YARD_COLORS[entrySeat] : null;
            return (
              <g key={idx}>
                <rect
                  x={c * cell + 1}
                  y={r * cell + 1}
                  width={cell - 2}
                  height={cell - 2}
                  rx={4}
                  fill={entryColor ? `${entryColor}55` : isSafe ? 'rgba(251,191,36,0.16)' : '#1E293B'}
                  stroke={entryColor || (isSafe ? '#FBBF24' : '#334155')}
                  strokeWidth={entryColor || isSafe ? 1.2 : 0.7}
                />
                {isSafe && (
                  <text x={c * cell + cell / 2} y={r * cell + cell / 2 + 3.5} textAnchor="middle" fontSize="10" fill="#FCD34D" opacity={0.85}>
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* 4 Colored Home Lanes */}
          {HOME_LANES.map((lane, seat) => {
            const col = view.players[seat]?.color || YARD_COLORS[seat];
            return lane.map(([r, c], i) => (
              <rect
                key={`hl_${seat}_${i}`}
                x={c * cell + 1}
                y={r * cell + 1}
                width={cell - 2}
                height={cell - 2}
                rx={4}
                fill={`${col}44`}
                stroke={col}
                strokeWidth={0.9}
              />
            ));
          })}

          {/* Center Home Triangles */}
          <g transform={`translate(${6 * cell}, ${6 * cell})`}>
            <polygon points={`0,0 ${1.5 * cell},${1.5 * cell} 0,${3 * cell}`} fill={`${view.players[0]?.color || YARD_COLORS[0]}99`} />
            <polygon points={`0,0 ${3 * cell},0 ${1.5 * cell},${1.5 * cell}`} fill={`${view.players[1]?.color || YARD_COLORS[1]}99`} />
            <polygon points={`${3 * cell},0 ${3 * cell},${3 * cell} ${1.5 * cell},${1.5 * cell}`} fill={`${view.players[2]?.color || YARD_COLORS[2]}99`} />
            <polygon points={`0,${3 * cell} ${1.5 * cell},${1.5 * cell} ${3 * cell},${3 * cell}`} fill={`${view.players[3]?.color || YARD_COLORS[3]}99`} />
            <text x={1.5 * cell} y={1.5 * cell + 5} textAnchor="middle" fontSize="14">🏆</text>
          </g>

          {/* All Player Tokens */}
          {view.players.map((p) =>
            p.tokens.map((prog, ti) => {
              const [r, c] = tokenGridCoord(p.seat, ti, prog);
              const offset = ((ti % 2) - 0.5) * (prog >= 0 && prog < 57 ? 4 : 0);
              const cx = c * cell + cell / 2 + offset;
              const cy = r * cell + cell / 2 + (ti >= 2 && prog >= 0 && prog < 57 ? 3 : 0);
              const canTap = p.id === myPlayerId && movable.has(ti);
              return (
                <g
                  key={`${p.id}_${ti}`}
                  onClick={() => canTap && dispatch({ type: 'MOVE_TOKEN', tokenIndex: ti })}
                  style={{ cursor: canTap ? 'pointer' : 'default' }}
                >
                  {canTap && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={11}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={2.2}
                      opacity={0.9}
                    >
                      <animate
                        attributeName="r"
                        values="10.5;17;10.5"
                        dur="1.05s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.95;0.1;0.95"
                        dur="1.05s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={canTap ? 10 : 8.5}
                    fill={p.color}
                    stroke={canTap ? '#FFFFFF' : '#0F172A'}
                    strokeWidth={canTap ? 2.5 : 1.8}
                  />
                  <text x={cx} y={cy + 3.2} textAnchor="middle" fontSize="8" fontWeight="900" fill="#0F172A">
                    {ti + 1}
                  </text>
                </g>
              );
            })
          )}
        </svg>
        </div>
      </div>

      {/* Pinned Bottom Controls + Player Home Tally */}
      <div className="w-full shrink-0 space-y-1.5">
        {isMyTurn && view.phase === 'roll' && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'ROLL' })}
            className="w-full rounded-2xl btn-3d-coral py-3 text-base cursor-pointer"
          >
            🎲 Roll Die
          </button>
        )}
        {isMyTurn && view.phase === 'move' && (
          <div className="flex gap-1.5 w-full">
            {active.tokens.map((prog, ti) => {
              const canMove = movable.has(ti);
              return (
                <button
                  key={ti}
                  type="button"
                  disabled={!canMove}
                  onClick={() => dispatch({ type: 'MOVE_TOKEN', tokenIndex: ti })}
                  className={`flex-1 rounded-xl border py-2.5 text-xs font-black transition ${
                    canMove
                      ? 'btn-3d-coral cursor-pointer'
                      : 'border-white/[0.06] bg-[#242636] text-[#6E728E] opacity-50'
                  }`}
                >
                  T{ti + 1} {prog === -1 ? '(Out)' : prog === 57 ? '✓' : prog}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-1.5">
          {view.players.map((p) => (
            <div key={p.id} className="rounded-full border border-white/[0.08] bg-[#242636] px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: p.color }}>
              {p.emoji} {p.nickname}: {p.tokens.filter((t) => t === 57).length}/{view.config.quickMode ? 2 : 4} 🏁
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ludoPlugin: GamePlugin<LudoState, LudoState, LudoAction, LudoConfig> = {
  id: 'ludo',
  name: 'Ludo',
  tagline: 'Classic 15×15 cross board with safe stars & Quick Mode',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Roll 6 to unlock a token from Base (+extra roll; 3 sixes forfeit turn).',
    'Tap a glowing token on the board or button strip to move.',
    'Landing on an enemy outside ★ safe stars sends them back to Base (+extra roll).',
    'Quick Mode: 1 token starts unlocked, first to bring 2 tokens HOME wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🎲',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_LUDO_CONFIG,
  createInitialState: createInitialLudoState,
  reduce: (s, a, id) => reduceLudo(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'finished' ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.phase === 'finished') return null;
    if (s.phase === 'roll') return { type: 'ROLL' };
    const movable = s.dice ? getMovableTokens(p, s.dice) : [];
    return movable.length > 0 ? { type: 'MOVE_TOKEN', tokenIndex: movable[0] } : null;
  },
  getAutoMove: (s, id) => ludoPlugin.getBotMove!(s, id),
  getRankings: (s) =>
    [...s.players]
      .sort((a, b) => {
        const homeA = a.tokens.filter((t) => t === 57).length;
        const homeB = b.tokens.filter((t) => t === 57).length;
        const sumA = a.tokens.reduce((acc, t) => acc + Math.max(0, t), 0);
        const sumB = b.tokens.reduce((acc, t) => acc + Math.max(0, t), 0);
        return homeB - homeA || sumB - sumA;
      })
      .map((p) => p.id),
  describeAction: (prev, action, next) => {
    if (action.type === 'ROLL') {
      const rolled = next.dice ?? prev.dice;
      return {
        verb: rolled ? `rolled a ${rolled}${rolled === 6 ? '!' : ''}` : 'rolled the dice',
        tone: rolled === 6 ? 'special' : 'neutral',
      };
    }
    if (action.type === 'MOVE_TOKEN') {
      const banner = (next.lastBanner ?? '').toLowerCase();
      if (banner.includes('home')) {
        return { verb: `brought token #${action.tokenIndex + 1} HOME!`, tone: 'good' };
      }
      if (banner.includes('captured') || banner.includes('sent')) {
        return { verb: 'captured a rival token!', tone: 'danger' };
      }
      return { verb: `moved token #${action.tokenIndex + 1}`, tone: 'neutral' };
    }
    return null;
  },
  renderBoard: LudoBoard,
  renderSettings: LudoSettings,
};
