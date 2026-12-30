import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_RMCS_CONFIG,
  createInitialRmcsState,
  projectRmcs,
  reduceRmcs,
  type RmcsAction,
  type RmcsConfig,
  type RmcsState,
} from './logic';

const RmcsSettings: React.FC<GameSettingsProps<RmcsConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Rounds</span>
    <div className="flex gap-1">
      {([5, 10] as const).map((r) => (
        <button key={r} type="button" disabled={disabled} onClick={() => onChange({ rounds: r })} className={`rounded-lg border px-2.5 py-1 font-bold ${config.rounds === r ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
          Best of {r}
        </button>
      ))}
    </div>
  </div>
);

const RmcsBoard: React.FC<GameBoardProps<ReturnType<typeof projectRmcs>, RmcsAction>> = ({ view, myPlayerId, isHost, dispatch }) => (
  <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
    <div className="glass-panel rounded-2xl p-4 w-full text-center space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">Round {view.round}/{view.config.rounds}</div>
      <div className="text-2xl font-black text-amber-300">Your Chit: {view.myRole}</div>
      <div className="text-xs text-slate-300">{view.lastBanner}</div>
    </div>

    <div className="grid grid-cols-2 gap-2 w-full">
      {view.players.map((p) => {
        const known = view.revealedRoles[p.id];
        const canGuess = view.phase === 'mantri-guess' && view.myRole === 'Mantri' && p.id !== myPlayerId && known !== 'Raja';
        return (
          <button
            key={p.id}
            type="button"
            disabled={!canGuess}
            onClick={() => dispatch({ type: 'MANTRI_GUESS', targetPlayerId: p.id })}
            className={`glass-panel rounded-2xl p-3 text-left border transition ${canGuess ? 'border-rose-400/70 hover:bg-rose-500/15 cursor-pointer' : 'border-slate-800 cursor-default'}`}
          >
            <div className="font-bold text-sm" style={{ color: p.color }}>{p.emoji} {p.nickname}</div>
            <div className="text-xs text-slate-300">{known ? `Role: ${known}` : 'Role: Hidden'}</div>
            <div className="text-[11px] font-mono text-amber-300 mt-1">{p.score} pts</div>
          </button>
        );
      })}
    </div>

    {view.phase === 'raja-reveal' && view.myRole === 'Raja' && (
      <button type="button" onClick={() => dispatch({ type: 'RAJA_REVEAL' })} className="w-full rounded-2xl bg-amber-400 py-3 text-sm font-black text-slate-950 cursor-pointer">
        👑 Reveal Myself as Raja!
      </button>
    )}
    {view.phase === 'round-result' && isHost && (
      <button type="button" onClick={() => dispatch({ type: 'NEXT_ROUND' })} className="w-full rounded-2xl bg-cyan-400 py-3 text-sm font-black text-slate-950 cursor-pointer">
        {view.round >= view.config.rounds ? 'Finish Match' : 'Deal Next Chits'}
      </button>
    )}
  </div>
);

export const rajaMantriPlugin: GamePlugin<RmcsState, ReturnType<typeof projectRmcs>, RmcsAction, RmcsConfig> = {
  id: 'raja-mantri',
  name: 'Raja Mantri Chor Sipahi',
  tagline: 'Classic 4-player secret chit guessing game (1000/800/500/0)',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Secret chits: Raja (1000), Mantri (800), Sipahi (500), Chor (0).',
    'Raja triggers reveal; Mantri taps who they think is the Chor.',
    'Wrong guess swaps Mantri and Chor points!',
  ],
  minPlayers: 4,
  maxPlayers: 4,
  icon: '👑',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_RMCS_CONFIG,
  createInitialState: createInitialRmcsState,
  reduce: (s, a, id) => reduceRmcs(s, a, id),
  projectForPlayer: projectRmcs,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    const role = s.roles[botId];
    if (s.phase === 'raja-reveal' && role === 'Raja') {
      return { type: 'RAJA_REVEAL' };
    }
    if (s.phase === 'mantri-guess' && role === 'Mantri') {
      const candidates = s.players.filter((p) => p.id !== botId && s.roles[p.id] !== 'Raja');
      if (candidates.length === 0) return null;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      return { type: 'MANTRI_GUESS', targetPlayerId: pick.id };
    }
    return null;
  },
  renderBoard: RmcsBoard,
  renderSettings: RmcsSettings,
};

