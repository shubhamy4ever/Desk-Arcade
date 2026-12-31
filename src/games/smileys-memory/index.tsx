import React, { useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialSmileyState,
  getSmileyBotAction,
  projectSmiley,
  reduceSmiley,
  type SmileyAction,
  type SmileyShuffleState,
} from './logic';

const SmileyBoard: React.FC<GameBoardProps<SmileyShuffleState, SmileyAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  useEffect(() => {
    if (!isHost) return;
    if (view.phase === 'show') {
      const t = setTimeout(() => dispatch({ type: 'START_SHUFFLE' }), 2000);
      return () => clearTimeout(t);
    }
    if (view.phase === 'shuffle') {
      const t = setTimeout(() => dispatch({ type: 'START_PICK' }), 1400 + view.swaps.length * 160);
      return () => clearTimeout(t);
    }
  }, [isHost, view.phase, view.round, view.swaps.length, dispatch]);

  const myPicked = view.picks[myPlayerId] !== undefined;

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

      <div className="w-full rounded-2xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-center text-xs font-bold text-violet-100">
        Round {view.round}/{view.maxRounds} · {view.lastBanner}
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 w-full py-6">
        {view.cupOrder.map((ownerId, slot) => {
          const owner = ownerId ? view.players.find((p) => p.id === ownerId) : null;
          const isHidden = view.phase === 'shuffle' || view.phase === 'pick';
          const pickedMine = view.picks[myPlayerId] === slot;
          return (
            <button
              key={slot}
              type="button"
              disabled={view.phase !== 'pick' || myPicked}
              onClick={() => {
                playSfx('cardFlip');
                dispatch({ type: 'PICK', slot });
              }}
              className={`h-24 rounded-3xl border-2 flex flex-col items-center justify-center gap-1 font-black transition-all ${
                view.phase === 'shuffle'
                  ? 'animate-pulse bg-slate-800 border-violet-400/60'
                  : pickedMine
                    ? 'bg-cyan-500/25 border-cyan-400 scale-105'
                    : isHidden
                      ? 'bg-slate-900 border-slate-700 hover:border-amber-400 cursor-pointer'
                      : 'bg-slate-900 border-slate-700'
              }`}
              style={!isHidden && owner ? { borderColor: owner.color, backgroundColor: `${owner.color}22` } : undefined}
            >
              <span className="text-3xl">{isHidden ? '🥤' : owner ? owner.emoji : '·'}</span>
              <span className="text-[10px] font-mono text-slate-400">
                #{slot + 1} {!isHidden && owner ? owner.nickname : ''}
              </span>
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
          Next Shuffle Round →
        </button>
      )}
    </div>
  );
};

export const smileysMemoryPlugin: GamePlugin<
  SmileyShuffleState,
  SmileyShuffleState,
  SmileyAction,
  Record<string, never>
> = {
  id: 'smileys-memory',
  name: 'Smiley Shuffle',
  tagline: 'Track your smiley under rapidly swapping cups across 5 rounds!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Memorize where your player smiley sits before the cups flip and swap.',
    'Once shuffling stops, tap the cup hiding your smiley colour.',
    'Highest score after 5 rounds wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '😊',
  accentColor: '#A855F7',
  defaultConfig: {},
  createInitialState: (players) => createInitialSmileyState(players),
  reduce: (s, a, id) => reduceSmiley(s, a, id),
  projectForPlayer: projectSmiley,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSmileyBotAction,
  getBotMove: (s, id) => getSmileyBotAction(s, id, 'normal'),
  renderBoard: SmileyBoard,
};

