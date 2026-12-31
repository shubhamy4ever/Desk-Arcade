import React from 'react';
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

const FruitsBoard: React.FC<GameBoardProps<FruitsReflexState, FruitsAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => (
  <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
      {view.players.map((p) => (
        <div
          key={p.id}
          className="rounded-xl border px-2 py-1.5 text-center bg-slate-900/70"
          style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
        >
          <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
            {p.emoji} {p.nickname}
          </div>
          <div className="text-xs font-mono font-black text-white">
            {p.score}/{view.targetScore}
          </div>
        </div>
      ))}
    </div>

    {/* Big Target Banner */}
    <div className="w-full glass-panel rounded-3xl p-4 flex items-center justify-between border border-emerald-400/40">
      <div>
        <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
          Target Fruit (+2 pts)
        </div>
        <div className="text-xs text-slate-200 font-semibold mt-0.5">{view.lastBanner}</div>
      </div>
      <div className="text-5xl animate-pop-in">{view.targetFruit}</div>
    </div>

    <div className="grid grid-cols-3 gap-2.5 w-full">
      {view.board.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={Boolean(view.winnerId)}
          onClick={() => {
            playSfx(item.isBomb ? 'explosion' : 'score');
            dispatch({ type: 'GRAB', itemId: item.id });
          }}
          className={`aspect-square rounded-3xl border-2 text-5xl flex items-center justify-center transition active:scale-90 cursor-pointer ${
            item.isBomb
              ? 'border-rose-500/60 bg-rose-950/50 hover:bg-rose-900/60'
              : item.emoji === view.targetFruit
                ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
          }`}
        >
          {item.emoji}
        </button>
      ))}
    </div>
  </div>
);

export const fruitsReflexPlugin: GamePlugin<
  FruitsReflexState,
  FruitsReflexState,
  FruitsAction,
  Record<string, never>
> = {
  id: 'fruits-reflex',
  name: 'Fruit Dash',
  tagline: 'Slice the target fruit faster than rivals — avoid rotten bombs!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Target fruit scores +2 pts, other safe fruits score +1 pt.',
    'Hitting a 💣 bomb deducts −2 pts!',
    'First to 10 points wins.',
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

