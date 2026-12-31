import React, { useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SQUARES_CONFIG,
  createInitialSquaresState,
  getSquaresAutoAction,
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
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Difficulty</span>
      <div className="flex gap-1">
        {(['hard', 'insane'] as const).map((c) => (
          <button
            key={c}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, complexity: c })}
            className={`rounded-lg border px-2.5 py-1 font-bold capitalize cursor-pointer ${
              config.complexity === c
                ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {c === 'insane' ? 'Insane (0.5–1.9%)' : 'Hard (1.2–3.8%)'}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Rounds</span>
      <div className="flex gap-1">
        {([5, 7, 10] as const).map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, rounds: r })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.rounds === r
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Reveal Hold</span>
      <div className="flex gap-1">
        {([4, 5, 7] as const).map((sec) => (
          <button
            key={sec}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, revealSeconds: sec })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.revealSeconds === sec
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sec}s
          </button>
        ))}
      </div>
    </div>
  </div>
);

const SquaresBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectSquaresArea>, SquaresAreaAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  const [secsLeft, setSecsLeft] = useState<number>(view.config.guessSeconds);
  const [revealSecsLeft, setRevealSecsLeft] = useState<number>(view.config.revealSeconds);
  const myPicked = view.myPick !== null;

  useEffect(() => {
    if (view.phase === 'guessing') {
      const tick = () => {
        setSecsLeft(Math.max(0, Math.ceil((view.deadlineAt - Date.now()) / 1000)));
      };
      tick();
      const id = setInterval(tick, 200);
      return () => clearInterval(id);
    }
    if (view.phase === 'reveal') {
      const tick = () => {
        setRevealSecsLeft(Math.max(0, Math.ceil((view.revealUntilAt - Date.now()) / 1000)));
      };
      tick();
      const id = setInterval(tick, 150);
      return () => clearInterval(id);
    }
  }, [view.phase, view.deadlineAt, view.revealUntilAt]);

  useEffect(() => {
    if (!isHost) return;
    if (view.phase === 'guessing') {
      const rem = Math.max(200, view.deadlineAt - Date.now());
      const t = setTimeout(() => dispatch({ type: 'TIMEOUT_REVEAL' }), rem);
      return () => clearTimeout(t);
    }
    if (view.phase === 'reveal') {
      playSfx('score');
      const holdMs = Math.max(2500, view.config.revealSeconds * 1000);
      const t = setTimeout(() => dispatch({ type: 'NEXT_ROUND' }), holdMs);
      return () => clearTimeout(t);
    }
  }, [isHost, view.phase, view.round, view.deadlineAt, view.config.revealSeconds, dispatch]);

  // Sort revealed regions largest -> smallest for instant visual clarity!
  const rankedReveal =
    view.phase !== 'guessing' && view.layout.areas
      ? [0, 1, 2, 3]
          .map((idx) => ({ idx, name: REGION_NAMES[idx], color: REGION_COLORS[idx], pct: view.layout.areas![idx] }))
          .sort((a, b) => b.pct - a.pct)
      : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="flex flex-wrap gap-1.5 justify-center w-full shrink-0">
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
        <span className="truncate">
          R{view.round}/{view.config.rounds} · {view.lastBanner}
        </span>
        {view.phase === 'guessing' && (
          <span className={`font-mono shrink-0 ml-2 ${secsLeft <= 2 ? 'text-rose-300' : 'text-amber-300'}`}>
            {secsLeft}s
          </span>
        )}
        {view.phase === 'reveal' && (
          <span className="font-mono shrink-0 ml-2 text-emerald-300">
            next {revealSecsLeft}s
          </span>
        )}
      </div>

      {/* 400x400 HiDPI Procedural Polygon Canvas */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={400}
          logicalHeight={400}
          className="rounded-3xl border-2 border-slate-700 bg-slate-950"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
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
              const px = Math.max(54, Math.min(346, c.x));
              const py = Math.max(30, Math.min(370, c.y));
              ctx.fillStyle = isWin ? 'rgba(11,14,20,0.92)' : 'rgba(11,14,20,0.78)';
              ctx.beginPath();
              ctx.roundRect(px - 44, py - 20, 88, 40, 12);
              ctx.fill();
              if (isWin) {
                ctx.strokeStyle = '#FACC15';
                ctx.lineWidth = 2.5;
                ctx.stroke();
              }
              ctx.fillStyle = isWin ? '#FACC15' : '#FFFFFF';
              ctx.font = '900 18px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${view.layout.areas[idx].toFixed(1)}%`, px, py);
            }
          });
        }}
      />
      </div>

      {/* Ranked Percentage Breakdown during Reveal/Finished */}
      {rankedReveal && (
        <div className="w-full rounded-2xl border border-slate-700 bg-slate-900/90 p-2.5 grid grid-cols-2 gap-1.5">
          {rankedReveal.map((item, rank) => {
            const isWinner = rank === 0;
            const myPickMatch = view.myPick === item.idx;
            return (
              <div
                key={item.name}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs ${
                  isWinner
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <span className="flex items-center gap-1.5 font-black text-white">
                  <span className="font-mono text-[10px] text-slate-400">#{rank + 1}</span>
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span>{item.name}</span>
                  {myPickMatch && <span className="text-[10px]">{isWinner ? '✓' : '×'}</span>}
                </span>
                <span className={`font-mono font-black ${isWinner ? 'text-amber-300' : 'text-slate-200'}`}>
                  {item.pct.toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 4 Colour Choice Buttons */}
      {view.phase === 'guessing' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full shrink-0">
          {REGION_NAMES.map((name, idx) => {
            const picked = view.myPick === idx;
            return (
              <button
                key={name}
                type="button"
                disabled={myPicked}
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
      )}

      {view.phase === 'reveal' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Round ({revealSecsLeft}s) →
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
  tagline: 'Optical-illusion polygons with razor-thin margins & full percentage reveal!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    '5 deceptive cut families: star quads, offset slices, slanted strips, concave L-notches & pinched diamonds!',
    'Insane mode uses razor-thin 0.5%–1.9% area margins. Fastest correct pick gets +2 pts; others get +1.',
    'Full ranked percentage breakdown stays on screen after every round so everyone can verify the winner.',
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
  getAutoMove: (s, id) => getSquaresAutoAction(s, id),
  getRankings: (s) =>
    [...s.players].sort((a, b) => b.score - a.score).map((p) => p.id),
  renderBoard: SquaresBoard,
  renderSettings: SquaresSettings,
};
