import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_DOTS_CONFIG,
  createInitialDotsState,
  formatDotsLog,
  reduceDots,
  type DotsAction,
  type DotsConfig,
  type DotsSize,
  type DotsState,
} from './logic';

const DotsSettings: React.FC<GameSettingsProps<DotsConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2">
    <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Grid Size</div>
    <div className="flex gap-2">
      {([4, 6, 8] as DotsSize[]).map((sz) => (
        <button
          key={sz}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, size: sz })}
          className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
            config.size === sz
              ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
              : 'border-slate-700 bg-slate-900/60 text-slate-400'
          }`}
        >
          {sz}×{sz}
        </button>
      ))}
    </div>
    <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
      <span className="text-slate-200">Power Tiles (Double Turn & Steal 1 Box)</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={config.powerTiles}
        onChange={(e) => onChange({ ...config, powerTiles: e.target.checked })}
        className="accent-emerald-400"
      />
    </label>
  </div>
);

const DotsBoard: React.FC<GameBoardProps<DotsState, DotsAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const mustSteal = view.pendingStealBy === myPlayerId;
  const n = view.size;
  const step = 44;
  const pad = 20;
  const dim = n * step + pad * 2;

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      <div
        className="w-full shrink-0 rounded-2xl border px-3.5 py-2 flex items-center justify-between text-xs font-bold"
        style={{
          borderColor: `${active?.color || '#10B981'}66`,
          backgroundColor: `${active?.color || '#10B981'}14`,
          color: active?.color || '#10B981',
        }}
      >
        <span>
          {mustSteal
            ? 'STEAL! Tap an opponent box'
            : isMyTurn
              ? view.bonusTurnActive
                ? 'YOUR TURN (Double Turn Active!)'
                : 'YOUR TURN — Draw a line'
              : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </span>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5 shrink-0">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="max-w-[78px] truncate text-slate-200">{p.nickname}</span>
            <span className="font-mono font-black text-white">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-2xl p-2 flex items-center justify-center"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        >
          <svg viewBox={`0 0 ${dim} ${dim}`} className="w-full h-full touch-manipulation select-none">
          {/* Boxes */}
          {view.boxes.map((row, r) =>
            row.map((ownerId, c) => {
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const pwr = view.powerMap[r][c];
              const canSteal = mustSteal && ownerId && ownerId !== myPlayerId;
              return (
                <g key={`b_${r}_${c}`}>
                  <rect
                    x={pad + c * step + 3}
                    y={pad + r * step + 3}
                    width={step - 6}
                    height={step - 6}
                    rx={6}
                    fill={owner ? `${owner.color}44` : pwr ? '#1E293B' : 'transparent'}
                    stroke={canSteal ? '#FBBF24' : 'none'}
                    strokeWidth={canSteal ? 2.5 : 0}
                    className={canSteal ? 'cursor-pointer' : ''}
                    onClick={canSteal ? () => dispatch({ type: 'STEAL_BOX', r, c }) : undefined}
                  />
                  {owner ? (
                    <text
                      x={pad + c * step + step / 2}
                      y={pad + r * step + step / 2 + 5}
                      textAnchor="middle"
                      fontSize="14"
                    >
                      {owner.emoji}
                    </text>
                  ) : pwr ? (
                    <text
                      x={pad + c * step + step / 2}
                      y={pad + r * step + step / 2 + 5}
                      textAnchor="middle"
                      fontSize="12"
                    >
                      {pwr === 'double' ? '2×' : '⚡'}
                    </text>
                  ) : null}
                </g>
              );
            })
          )}

          {/* Horizontal edges */}
          {view.hEdges.map((row, r) =>
            row.map((ownerId, c) => {
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const open = !ownerId && isMyTurn && !mustSteal;
              return (
                <g key={`h_${r}_${c}`}>
                  <line
                    x1={pad + c * step}
                    y1={pad + r * step}
                    x2={pad + (c + 1) * step}
                    y2={pad + r * step}
                    stroke={owner ? owner.color : '#232B3B'}
                    strokeWidth={owner ? 5 : 3}
                    strokeLinecap="round"
                  />
                  {open && (
                    <line
                      x1={pad + c * step + 4}
                      y1={pad + r * step}
                      x2={pad + (c + 1) * step - 4}
                      y2={pad + r * step}
                      stroke="transparent"
                      strokeWidth={18}
                      className="cursor-pointer"
                      onClick={() => dispatch({ type: 'DRAW_EDGE', kind: 'h', r, c })}
                    />
                  )}
                </g>
              );
            })
          )}

          {/* Vertical edges */}
          {view.vEdges.map((row, r) =>
            row.map((ownerId, c) => {
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const open = !ownerId && isMyTurn && !mustSteal;
              return (
                <g key={`v_${r}_${c}`}>
                  <line
                    x1={pad + c * step}
                    y1={pad + r * step}
                    x2={pad + c * step}
                    y2={pad + (r + 1) * step}
                    stroke={owner ? owner.color : '#232B3B'}
                    strokeWidth={owner ? 5 : 3}
                    strokeLinecap="round"
                  />
                  {open && (
                    <line
                      x1={pad + c * step}
                      y1={pad + r * step + 4}
                      x2={pad + c * step}
                      y2={pad + (r + 1) * step - 4}
                      stroke="transparent"
                      strokeWidth={18}
                      className="cursor-pointer"
                      onClick={() => dispatch({ type: 'DRAW_EDGE', kind: 'v', r, c })}
                    />
                  )}
                </g>
              );
            })
          )}

          {/* Dots */}
          {Array.from({ length: n + 1 }, (_, r) =>
            Array.from({ length: n + 1 }, (_, c) => (
              <circle
                key={`d_${r}_${c}`}
                cx={pad + c * step}
                cy={pad + r * step}
                r={4.2}
                fill="#E2E8F0"
              />
            ))
          )}
        </svg>
        </div>
      </div>
    </div>
  );
};

export const dotsAndBoxesPlugin: GamePlugin<DotsState, DotsState, DotsAction, DotsConfig> = {
  id: 'dots-and-boxes',
  name: 'Neon Dots & Boxes',
  tagline: 'Connect dots, chain boxes & claim Double Turn / Steal tiles',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Tap any dim edge between two dots to draw your line.',
    'Completing the 4th side of a box scores +1 and grants an extra turn.',
    'Power tiles (2× / ⚡) grant a Double Turn or Steal 1 opponent box.',
    'Most boxes when the grid fills wins.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '▫️',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_DOTS_CONFIG,
  createInitialState: createInitialDotsState,
  reduce: (s, a, id) => reduceDots(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    if (s.pendingStealBy === botId) {
      for (let r = 0; r < s.size; r++) {
        for (let c = 0; c < s.size; c++) {
          if (s.boxes[r][c] && s.boxes[r][c] !== botId) return { type: 'STEAL_BOX', r, c };
        }
      }
    }
    // Prefer edges that complete a box
    const open: DotsAction[] = [];
    for (let r = 0; r <= s.size; r++) {
      for (let c = 0; c < s.size; c++) {
        if (!s.hEdges[r][c]) open.push({ type: 'DRAW_EDGE', kind: 'h', r, c });
      }
    }
    for (let r = 0; r < s.size; r++) {
      for (let c = 0; c <= s.size; c++) {
        if (!s.vEdges[r][c]) open.push({ type: 'DRAW_EDGE', kind: 'v', r, c });
      }
    }
    for (const act of open) {
      const res = reduceDots(s, act, botId);
      if (res.state.players[s.currentTurnIndex].score > s.players[s.currentTurnIndex].score) {
        return act;
      }
    }
    return open.length > 0 ? open[Math.floor(Math.random() * open.length)] : null;
  },
  getAutoMove: (s, id) => dotsAndBoxesPlugin.getBotMove!(s, id),
  formatLog: formatDotsLog,
  renderBoard: DotsBoard,
  renderSettings: DotsSettings,
};
