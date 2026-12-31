import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_QUORIDOR_CONFIG,
  QUORIDOR_SIZE,
  canPlaceWall,
  createInitialQuoridorState,
  formatQuoridorLog,
  getLegalMoves,
  reduceQuoridor,
  type QuoridorAction,
  type QuoridorConfig,
  type QuoridorState,
} from './logic';

const QuoridorSettings: React.FC<GameSettingsProps<QuoridorConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300 font-semibold">Walls / Player (2p)</span>
    <div className="flex gap-1">
      {([6, 10, 14] as const).map((w) => (
        <button
          key={w}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ wallsPerPlayer: w })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.wallsPerPlayer === w
              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {w}
        </button>
      ))}
    </div>
  </div>
);

const QuoridorBoard: React.FC<GameBoardProps<QuoridorState, QuoridorAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [mode, setMode] = useState<'move' | 'wall-h' | 'wall-v'>('move');
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const me = view.players.find((p) => p.id === myPlayerId);
  const legalMoves = isMyTurn && mode === 'move' ? getLegalMoves(view, myPlayerId) : [];
  const legalSet = new Set(legalMoves.map((m) => `${m.r},${m.c}`));

  const cellSize = 36;
  const gap = 8;
  const unit = cellSize + gap;
  const boardPx = QUORIDOR_SIZE * cellSize + (QUORIDOR_SIZE - 1) * gap;

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2 w-full max-w-lg mx-auto px-2 pb-2 overflow-hidden">
      <div
        className="w-full shrink-0 rounded-2xl border px-3.5 py-2 flex items-center justify-between text-xs font-bold"
        style={{
          borderColor: `${active?.color || '#22D3EE'}66`,
          backgroundColor: `${active?.color || '#22D3EE'}14`,
          color: active?.color || '#22D3EE',
        }}
      >
        <span>
          {isMyTurn
            ? mode === 'move'
              ? 'YOUR TURN — Tap a highlighted tile'
              : `Tap a junction to place ${mode === 'wall-h' ? 'horizontal' : 'vertical'} wall`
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
            <span className="max-w-[76px] truncate text-slate-200">{p.nickname}</span>
            <span className="font-mono text-[11px] text-amber-300">{p.wallsLeft}🧱</span>
          </div>
        ))}
      </div>

      {isMyTurn && (
        <div className="flex gap-1.5 w-full shrink-0">
          {(
            [
              { id: 'move', label: 'Move Pawn' },
              { id: 'wall-h', label: `H-Wall (${me?.wallsLeft ?? 0})` },
              { id: 'wall-v', label: `V-Wall (${me?.wallsLeft ?? 0})` },
            ] as const
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={b.id !== 'move' && (me?.wallsLeft ?? 0) <= 0}
              onClick={() => setMode(b.id)}
              className={`flex-1 rounded-xl border py-2 text-xs font-bold transition disabled:opacity-40 cursor-pointer ${
                mode === b.id
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <div
          className="glass-panel rounded-2xl p-2 flex items-center justify-center"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        >
          <svg viewBox={`0 0 ${boardPx} ${boardPx}`} className="w-full h-full touch-manipulation select-none">
          {/* Cells */}
          {Array.from({ length: QUORIDOR_SIZE }, (_, r) =>
            Array.from({ length: QUORIDOR_SIZE }, (_, c) => {
              const isLegal = legalSet.has(`${r},${c}`);
              const occupant = view.players.find((p) => p.r === r && p.c === c);
              return (
                <g key={`c_${r}_${c}`}>
                  <rect
                    x={c * unit}
                    y={r * unit}
                    width={cellSize}
                    height={cellSize}
                    rx={6}
                    fill={isLegal ? '#22D3EE2A' : '#131926'}
                    stroke={isLegal ? '#22D3EE' : '#1E293B'}
                    strokeWidth={isLegal ? 2 : 1}
                    className={isLegal ? 'cursor-pointer' : ''}
                    onClick={isLegal ? () => dispatch({ type: 'MOVE', r, c }) : undefined}
                  />
                  {occupant && (
                    <g>
                      <circle
                        cx={c * unit + cellSize / 2}
                        cy={r * unit + cellSize / 2}
                        r={13}
                        fill={occupant.color}
                      />
                      <text
                        x={c * unit + cellSize / 2}
                        y={r * unit + cellSize / 2 + 5}
                        textAnchor="middle"
                        fontSize="13"
                      >
                        {occupant.emoji}
                      </text>
                    </g>
                  )}
                </g>
              );
            })
          )}

          {/* Placed Walls */}
          {view.walls.map((w, i) => {
            if (w.orientation === 'h') {
              return (
                <rect
                  key={`w_${i}`}
                  x={w.c * unit}
                  y={w.r * unit + cellSize + 1}
                  width={cellSize * 2 + gap}
                  height={gap - 2}
                  rx={3}
                  fill="#FBBF24"
                />
              );
            }
            return (
              <rect
                key={`w_${i}`}
                x={w.c * unit + cellSize + 1}
                y={w.r * unit}
                width={gap - 2}
                height={cellSize * 2 + gap}
                rx={3}
                fill="#FBBF24"
              />
            );
          })}

          {/* Wall junction targets */}
          {isMyTurn &&
            mode !== 'move' &&
            Array.from({ length: 8 }, (_, r) =>
              Array.from({ length: 8 }, (_, c) => {
                const orient = mode === 'wall-h' ? 'h' : 'v';
                const valid = canPlaceWall(view, orient, r, c);
                if (!valid) return null;
                return (
                  <circle
                    key={`j_${r}_${c}`}
                    cx={c * unit + cellSize + gap / 2}
                    cy={r * unit + cellSize + gap / 2}
                    r={6.5}
                    fill="#FBBF2455"
                    stroke="#FBBF24"
                    strokeWidth={1.2}
                    className="cursor-pointer"
                    onClick={() => {
                      dispatch({ type: 'PLACE_WALL', orientation: orient, r, c });
                      setMode('move');
                    }}
                  />
                );
              })
            )}
        </svg>
        </div>
      </div>
    </div>
  );
};

export const quoridorPlugin: GamePlugin<QuoridorState, QuoridorState, QuoridorAction, QuoridorConfig> = {
  id: 'quoridor',
  name: 'Quoridor',
  tagline: 'Race across the 9×9 labyrinth while blocking rivals with BFS-checked walls',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'On your turn, either move your pawn 1 step (jump over adjacent rivals) or place a 2-tile wall.',
    'Walls can never fully seal any player off from reaching their goal edge (checked on Host via BFS).',
    'First pawn to reach its opposite goal edge wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🧱',
  accentColor: '#F59E0B',
  defaultConfig: DEFAULT_QUORIDOR_CONFIG,
  createInitialState: (players, config) => createInitialQuoridorState(players, config),
  reduce: (s, a, id) => reduceQuoridor(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const me = s.players.find((p) => p.id === botId);
    if (!me || s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const moves = getLegalMoves(s, botId);
    if (moves.length === 0) return null;
    moves.sort((a, b) => {
      const da =
        me.goalEdge === 'top' ? a.r : me.goalEdge === 'bottom' ? 8 - a.r : me.goalEdge === 'left' ? a.c : 8 - a.c;
      const db =
        me.goalEdge === 'top' ? b.r : me.goalEdge === 'bottom' ? 8 - b.r : me.goalEdge === 'left' ? b.c : 8 - b.c;
      return da - db;
    });
    return { type: 'MOVE', r: moves[0].r, c: moves[0].c };
  },
  getAutoMove: (s, id) => quoridorPlugin.getBotMove!(s, id),
  formatLog: formatQuoridorLog,
  renderBoard: QuoridorBoard,
  renderSettings: QuoridorSettings,
};
