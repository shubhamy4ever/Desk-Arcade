import React, { useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialFruitsState,
  getFruitsBotAction,
  projectFruits,
  reduceFruits,
  type FruitsAction,
  type FruitsReflexState,
} from './logic';

const FruitsBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectFruits>, FruitsAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  useEffect(() => {
    if (!isHost) return;
    if (view.phase === 'memorize') {
      const t = setTimeout(() => dispatch({ type: 'COVER_PLATES' }), 4000);
      return () => clearTimeout(t);
    }
    if (view.phase === 'reveal') {
      const t = setTimeout(() => dispatch({ type: 'NEXT_PROMPT' }), 1800);
      return () => clearTimeout(t);
    }
  }, [isHost, view.phase, view.promptIndex, dispatch]);

  const myDone =
    view.correctOrder.includes(myPlayerId) || view.lockedOut.includes(myPlayerId);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2 py-1 text-center"
            style={{ borderColor: p.id === myPlayerId ? p.color : undefined }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">{p.score} pt</div>
          </div>
        ))}
      </div>

      {/* Big Target Fruit Callout */}
      <div className="w-full glass-panel rounded-3xl p-4 flex items-center justify-between border border-emerald-400/40">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
            {view.phase === 'memorize'
              ? 'Memorize All 12 Plates!'
              : `Prompt ${view.promptIndex + 1}/${view.totalPrompts} — Find:`}
          </div>
          <div className="text-xs text-slate-200 font-semibold mt-0.5">{view.lastBanner}</div>
        </div>
        <div className="text-5xl animate-pop-in">
          {view.phase === 'memorize' ? '👀' : view.targetFruit}
        </div>
      </div>

      {/* 4x3 12-Plate Grid */}
      <div className="grid grid-cols-4 gap-2 w-full">
        {view.plates.map((fruit, idx) => {
          const isTargetReveal = view.phase === 'reveal' && idx === view.targetPlateIndex;
          return (
            <button
              key={idx}
              type="button"
              disabled={view.phase !== 'pick' || myDone}
              onClick={() => {
                playSfx('cardFlip');
                dispatch({ type: 'PICK_PLATE', index: idx });
              }}
              className={`aspect-square rounded-full border-2 text-3xl sm:text-4xl flex items-center justify-center transition active:scale-90 cursor-pointer disabled:cursor-default ${
                isTargetReveal
                  ? 'border-emerald-400 bg-emerald-500/25 scale-105 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                  : fruit
                    ? 'border-amber-400/60 bg-amber-500/10'
                    : view.phase === 'pick' && !myDone
                      ? 'border-slate-600 bg-slate-800 hover:border-cyan-400'
                      : 'border-slate-800 bg-slate-900'
              }`}
            >
              {fruit ?? '🍽️'}
            </button>
          );
        })}
      </div>

      {view.phase === 'reveal' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_PROMPT' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Fruit Prompt →
        </button>
      )}
    </div>
  );
};

export const fruitsReflexPlugin: GamePlugin<
  FruitsReflexState,
  ReturnType<typeof projectFruits>,
  FruitsAction,
  Record<string, never>
> = {
  id: 'fruits-reflex',
  name: 'Fruits (12-Plate Memory)',
  tagline: 'Memorize 12 fruit plates before cloches drop — race to lift the call!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Memorize all 12 distinct fruit plates during the 4s reveal.',
    'Once covered, race to tap the plate hiding the called fruit (+2 first, +1 others).',
    'Wrong tap locks you out for that prompt. 6 prompts total!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🍉',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialFruitsState(players),
  reduce: (s, a, id) => reduceFruits(s, a, id),
  projectForPlayer: projectFruits,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getFruitsBotAction,
  getBotMove: (s, id) => getFruitsBotAction(s, id, 'normal'),
  renderBoard: FruitsBoard,
};
