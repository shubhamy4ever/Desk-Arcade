import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_HC_CONFIG,
  createInitialHandCricketState,
  projectHandCricket,
  reduceHandCricket,
  type HandCricketAction,
  type HandCricketConfig,
  type HandCricketMode,
  type HandCricketPublicView,
  type HandCricketState,
} from './logic';

const HCSettings: React.FC<GameSettingsProps<HandCricketConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex flex-wrap gap-1.5">
    {(
      [
        ['1-wicket', '1 Wicket Blitz'],
        ['1-over', '1 Over'],
        ['2-overs', '2 Overs'],
        ['3-overs', '3 Overs'],
      ] as Array<[HandCricketMode, string]>
    ).map(([id, label]) => (
      <button
        key={id}
        type="button"
        disabled={disabled}
        onClick={() => onChange({ mode: id })}
        className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
          config.mode === id ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-slate-700 text-slate-400'
        }`}
      >
        {label}
      </button>
    ))}
  </div>
);

const HandCricketBoard: React.FC<GameBoardProps<HandCricketPublicView, HandCricketAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const isBatter = view.battingId === myPlayerId;
  const locked = view.myLockedPick !== null;

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-3xl p-4 w-full text-center space-y-2">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">
          Innings {view.innings} {view.target ? `· Target ${view.target}` : ''}
        </div>
        <div className="text-4xl font-black text-white">
          {view.score}/{view.wickets}
        </div>
        <div className="text-xs text-slate-400">
          Balls: {view.ballsBowled}/{view.maxBalls} · You are{' '}
          <span className={isBatter ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
            {isBatter ? 'BATTING 🏏' : 'BOWLING ⚾'}
          </span>
        </div>
      </div>

      {view.lastReveal && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-bold text-cyan-200 text-center w-full">
          {view.lastReveal.outcome}
        </div>
      )}

      {view.phase === 'toss' ? (
        <div className="glass-panel rounded-2xl p-4 w-full space-y-2 text-center">
          <div className="text-xs font-bold text-slate-200">Pick to start the match:</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => dispatch({ type: 'TOSS_CHOICE', choice: 'bat' })}
              className="flex-1 rounded-xl bg-emerald-400 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              Bat First
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'TOSS_CHOICE', choice: 'bowl' })}
              className="flex-1 rounded-xl bg-amber-400 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              Bowl First
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-4 w-full space-y-3">
          <div className="text-xs font-bold text-center text-slate-200">
            {locked
              ? `Locked: ${view.myLockedPick} — waiting for rival...`
              : 'Pick your secret number (1–6)'}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                disabled={locked}
                onClick={() => dispatch({ type: 'PICK', value: n })}
                className={`h-14 rounded-2xl border-2 text-xl font-black transition ${
                  view.myLockedPick === n
                    ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                    : 'border-slate-700 bg-slate-900 hover:border-cyan-400/60 text-white cursor-pointer disabled:opacity-40'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const handCricketPlugin: GamePlugin<
  HandCricketState,
  HandCricketPublicView,
  HandCricketAction,
  HandCricketConfig
> = {
  id: 'hand-cricket',
  name: 'Hand Cricket',
  tagline: 'Simultaneous secret 1–6 duel — match means OUT!',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'Both players secretly pick a number from 1 to 6 simultaneously.',
    'If both pick the same number: OUT! Otherwise the batter scores those runs.',
    'Chase the target in innings 2 to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🏏',
  accentColor: '#4ADE80',
  defaultConfig: DEFAULT_HC_CONFIG,
  createInitialState: createInitialHandCricketState,
  reduce: (s, a, id) => reduceHandCricket(s, a, id),
  projectForPlayer: projectHandCricket,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    if (s.phase === 'toss') {
      return { type: 'TOSS_CHOICE', choice: Math.random() < 0.5 ? 'bat' : 'bowl' };
    }
    if (s.pendingPicks[botId] !== undefined) return null;
    // Slight weighting toward safer mid/high numbers when batting
    const pool = s.battingId === botId ? [1, 2, 3, 4, 4, 5, 6, 6] : [1, 2, 3, 4, 5, 6];
    return { type: 'PICK', value: pool[Math.floor(Math.random() * pool.length)] };
  },
  renderBoard: HandCricketBoard,
  renderSettings: HCSettings,
};
