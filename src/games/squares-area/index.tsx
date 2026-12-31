import React from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SQUARES_CONFIG,
  createInitialSquaresState,
  getSquaresBotAction,
  projectSquaresArea,
  reduceSquaresArea,
  type SquaresAreaAction,
  type SquaresAreaState,
  type SquaresConfig,
} from './logic';

const REGION_COLORS = ['#22D3EE', '#F43F5E', '#FBBF24', '#A855F7'];
const REGION_LABELS = ['Cyan', 'Rose', 'Amber', 'Violet'];

const SquaresSettings: React.FC<GameSettingsProps<SquaresConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Rounds</span>
    <div className="flex gap-1">
      {([5, 7] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ rounds: r })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.rounds === r
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {r} Rounds
        </button>
      ))}
    </div>
  </div>
);

const SquaresBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectSquaresArea>, SquaresAreaAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  const { splitX, splitYLeft, splitYRight, areas, largestIndex } = view.layout;
  const x = splitX * 100;
  const yl = splitYLeft * 100;
  const yr = splitYRight * 100;
  const disabled =
    view.phase !== 'guessing' ||
    view.correctOrder.includes(myPlayerId) ||
    view.lockedOut.includes(myPlayerId);

  const rects = [
    { left: 0, top: 0, width: x, height: yl },
    { left: x, top: 0, width: 100 - x, height: yr },
    { left: 0, top: yl, width: x, height: 100 - yl },
    { left: x, top: yr, width: 100 - x, height: 100 - yr },
  ];

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs font-bold"
            style={{ color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-center text-xs font-bold text-cyan-100">
        Round {view.round}/{view.config.rounds} · {view.lastBanner}
      </div>

      {/* Partitioned Interactive Arena */}
      <div className="relative w-full aspect-square max-h-[340px] rounded-3xl overflow-hidden border-2 border-slate-700 bg-slate-950">
        {rects.map((r, idx) => {
          const isLargest = view.phase !== 'guessing' && idx === largestIndex;
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => {
                playSfx('tap');
                dispatch({ type: 'PICK', index: idx });
              }}
              className="absolute flex flex-col items-center justify-center font-black transition-all active:brightness-125 cursor-pointer disabled:cursor-default border-2 border-[#0B0E14]"
              style={{
                left: `${r.left}%`,
                top: `${r.top}%`,
                width: `${r.width}%`,
                height: `${r.height}%`,
                backgroundColor: REGION_COLORS[idx],
                boxShadow: isLargest ? 'inset 0 0 0 4px #FFFFFF' : undefined,
              }}
            >
              <span className="text-sm sm:text-base text-slate-950 drop-shadow">
                {REGION_LABELS[idx]}
              </span>
              {areas && (
                <span className="text-xs font-mono text-slate-950 bg-white/80 rounded-full px-2 py-0.5 mt-1">
                  {areas[idx].toFixed(1)}% {isLargest ? '👑' : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {view.phase === 'reveal' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Round →
        </button>
      )}
    </div>
  );
};

export const squaresAreaPlugin: GamePlugin<
  SquaresAreaState,
  ReturnType<typeof projectSquaresArea>,
  SquaresAreaAction,
  SquaresConfig
> = {
  id: 'squares-area',
  name: 'Biggest Square',
  tagline: 'Spot which coloured region has the largest geometric area fastest!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Each round splits the board into 4 coloured rectangles with subtle size differences.',
    'Tap the biggest region fast: +3 for 1st, +2 for 2nd, +1 for 3rd.',
    'Wrong taps lock you out until the next round.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '📐',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_SQUARES_CONFIG,
  createInitialState: createInitialSquaresState,
  reduce: (s, a, id) => reduceSquaresArea(s, a, id),
  projectForPlayer: projectSquaresArea,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSquaresBotAction,
  getBotMove: (s, id) => getSquaresBotAction(s, id, 'normal'),
  renderBoard: SquaresBoard,
  renderSettings: SquaresSettings,
};

