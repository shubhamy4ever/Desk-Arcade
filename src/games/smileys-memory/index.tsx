import React, { useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SMILEY_CONFIG,
  createInitialSmileyState,
  getSmileyBotAction,
  projectSmiley,
  reduceSmiley,
  type SmileyAction,
  type SmileyConfig,
  type SmileyShuffleState,
} from './logic';

const SmileySettings: React.FC<GameSettingsProps<SmileyConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Rounds</span>
    <div className="flex gap-1">
      {([3, 5] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ rounds: r })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.rounds === r ? 'border-violet-400 bg-violet-500/20 text-violet-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {r} Rounds
        </button>
      ))}
    </div>
  </div>
);

const SmileyBoard: React.FC<GameBoardProps<SmileyShuffleState, SmileyAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  useEffect(() => {
    if (!isHost) return;
    if (view.phase === 'show') {
      const t = setTimeout(() => dispatch({ type: 'START_SHUFFLE' }), 2500);
      return () => clearTimeout(t);
    }
    if (view.phase === 'shuffle') {
      const t = setTimeout(() => dispatch({ type: 'START_PICK' }), 900 + view.swaps.length * 140);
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

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 w-full py-4">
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
              className={`h-24 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 font-black transition-all ${
                view.phase === 'shuffle'
                  ? 'animate-pulse bg-slate-800 border-violet-400/60'
                  : pickedMine
                    ? 'bg-cyan-500/25 border-cyan-400 scale-105'
                    : isHidden
                      ? 'bg-slate-900 border-slate-700 hover:border-amber-400 cursor-pointer'
                      : 'bg-slate-900 border-slate-700'
              }`}
              style={
                !isHidden && owner
                  ? { borderColor: owner.color, backgroundColor: `${owner.color}28` }
                  : undefined
              }
            >
              <span className="text-3xl">{isHidden ? '⚪' : owner ? '😊' : '😶'}</span>
              <span className="text-[10px] font-mono text-slate-300">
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
  SmileyConfig
> = {
  id: 'smileys-memory',
  name: 'Smileys',
  tagline: 'Track your coloured smiley through escalating 7 / 11 / 15 shell swaps!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Memorize your coloured smiley for 2.5s before shells flip identical.',
    'Track through escalating swaps (7 / 11 / 15) and tap where yours landed!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '😊',
  accentColor: '#A855F7',
  defaultConfig: DEFAULT_SMILEY_CONFIG,
  createInitialState: (players, config) => createInitialSmileyState(players, config),
  reduce: (s, a, id) => reduceSmiley(s, a, id),
  projectForPlayer: projectSmiley,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSmileyBotAction,
  getBotMove: (s, id) => getSmileyBotAction(s, id, 'normal'),
  renderBoard: SmileyBoard,
  renderSettings: SmileySettings,
};
