import React, { useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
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

const REGION_COLORS = ['#EF4444', '#3B82F6', '#22C55E', '#EAB308'];
const REGION_NAMES = ['Red', 'Blue', 'Green', 'Yellow'];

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
  const [secsLeft, setSecsLeft] = useState(6);
  const myPicked = view.myPick !== null;

  useEffect(() => {
    if (view.phase !== 'guessing') return;
    const tick = () => {
      setSecsLeft(Math.max(0, Math.ceil((view.deadlineAt - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [view.phase, view.deadlineAt]);

  useEffect(() => {
    if (!isHost) return;
    if (view.phase === 'guessing') {
      const rem = Math.max(200, view.deadlineAt - Date.now());
      const t = setTimeout(() => dispatch({ type: 'TIMEOUT_REVEAL' }), rem);
      return () => clearTimeout(t);
    }
    if (view.phase === 'reveal') {
      playSfx('score');
      const t = setTimeout(() => dispatch({ type: 'NEXT_ROUND' }), 3400);
      return () => clearTimeout(t);
    }
  }, [isHost, view.phase, view.round, view.deadlineAt, dispatch]);

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs font-bold"
            style={{ color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.score}</span>
            {view.phase === 'guessing' && view.pickedIds.includes(p.id) ? ' ✓' : ''}
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 flex items-center justify-between text-xs font-bold text-cyan-100">
        <span>Round {view.round}/{view.config.rounds} · {view.lastBanner}</span>
        {view.phase === 'guessing' && (
          <span className={`font-mono ${secsLeft <= 2 ? 'text-rose-300' : 'text-amber-300'}`}>
            {secsLeft}s
          </span>
        )}
      </div>

      {/* 400x400 HiDPI Procedural Polygon Canvas */}
      <ArcadeCanvas
        logicalWidth={400}
        logicalHeight={400}
        className="w-full max-w-[330px] aspect-square rounded-3xl border-2 border-slate-700 bg-slate-950"
        onFrame={({ ctx }) => {
          ctx.clearRect(0, 0, 400, 400);
          view.layout.polygons.forEach((poly, idx) => {
            ctx.beginPath();
            ctx.moveTo(poly[0].x, poly[0].y);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
            ctx.closePath();
            ctx.fillStyle = REGION_COLORS[idx];
            ctx.fill();
            const isWin = view.phase !== 'guessing' && idx === view.layout.largestIndex;
            ctx.strokeStyle = isWin ? '#FFFFFF' : '#0B0E14';
            ctx.lineWidth = isWin ? 8 : 5;
            ctx.stroke();

            if (view.layout.areas) {
              const c = view.layout.centroids[idx];
              ctx.fillStyle = 'rgba(11,14,20,0.78)';
              ctx.beginPath();
              ctx.roundRect(c.x - 42, c.y - 18, 84, 36, 12);
              ctx.fill();
              ctx.fillStyle = isWin ? '#FACC15' : '#FFFFFF';
              ctx.font = '900 18px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${view.layout.areas[idx].toFixed(1)}%`, c.x, c.y);
            }
          });
        }}
      />

      {/* 4 Colour Choice Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
        {REGION_NAMES.map((name, idx) => {
          const picked = view.myPick === idx;
          return (
            <button
              key={name}
              type="button"
              disabled={view.phase !== 'guessing' || myPicked}
              onClick={() => {
                playSfx('tap');
                dispatch({ type: 'PICK', index: idx });
              }}
              className={`rounded-2xl border-2 py-3 text-sm font-black text-slate-950 transition active:scale-95 cursor-pointer disabled:opacity-60 ${
                picked ? 'border-white scale-105' : 'border-transparent'
              }`}
              style={{ backgroundColor: REGION_COLORS[idx] }}
            >
              {name} {picked ? '✓' : ''}
            </button>
          );
        })}
      </div>

      {view.phase === 'reveal' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Round →
        </button>
      )}
      {myPlayerId && view.phase === 'guessing' && myPicked && (
        <div className="text-[11px] text-slate-500">Pick locked — waiting for rivals to estimate…</div>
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
  name: 'Squares (Biggest Area)',
  tagline: 'Exact Shoelace-calibrated polygonal partitions — spot the biggest!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tricky optical-illusion cuts (star quads, offset slices & slanted strips) with razor-thin 1.2%–3.8% margins!',
    'Fastest correct pick earns +2 pts; other correct picks earn +1 pt.',
    'Exact percentages reveal on every region centroid after 6s or all lock in.',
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
