import React, { useState } from 'react';
import { UNDERCOVER_PACKS } from '../../data/party-packs/hiddenRolePacks';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_UC_CONFIG,
  createInitialUndercoverState,
  projectUndercover,
  reduceUndercover,
  type UndercoverAction,
  type UndercoverConfig,
  type UndercoverState,
} from './logic';

const UcSettings: React.FC<GameSettingsProps<UndercoverConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex flex-wrap gap-1.5">
      {Object.keys(UNDERCOVER_PACKS).map((name) => (
        <button key={name} type="button" disabled={disabled} onClick={() => onChange({ ...config, packName: name })} className={`rounded-lg border px-2 py-1 font-bold ${config.packName === name ? 'border-purple-400 bg-purple-500/20 text-purple-200' : 'border-slate-700 text-slate-400'}`}>
          {name}
        </button>
      ))}
    </div>
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-slate-300">Include Mr. White (blank word)</span>
      <input type="checkbox" disabled={disabled} checked={config.includeMrWhite} onChange={(e) => onChange({ ...config, includeMrWhite: e.target.checked })} className="accent-purple-400" />
    </label>
  </div>
);

const UcBoard: React.FC<GameBoardProps<ReturnType<typeof projectUndercover>, UndercoverAction>> = ({ view, myPlayerId, dispatch }) => {
  const [clue, setClue] = useState('');
  const me = view.players.find((p) => p.id === myPlayerId);
  const alreadyClued = (me?.clues.length ?? 0) >= view.clueRound;
  const alreadyVoted = view.votedIds.includes(myPlayerId);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-4 text-center space-y-1">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">Your Secret Word</div>
        <div className="text-2xl font-black text-purple-300">{view.myWord}</div>
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
      </div>

      {view.phase === 'clue' && !me?.eliminated && !alreadyClued && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!clue.trim()) return;
            dispatch({ type: 'SUBMIT_CLUE', word: clue });
            setClue('');
          }}
        >
          <input value={clue} onChange={(e) => setClue(e.target.value)} placeholder="1-word clue..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-purple-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Send</button>
        </form>
      )}

      <div className="space-y-2">
        {view.players.map((p) => (
          <div key={p.id} className={`glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs ${p.eliminated ? 'opacity-45' : ''}`}>
            <div>
              <span className="font-bold" style={{ color: p.color }}>{p.emoji} {p.nickname}</span>
              {p.role && <span className="ml-1.5 text-[10px] uppercase text-amber-300">({p.role})</span>}
              <div className="text-slate-400 mt-0.5">Clues: {p.clues.join(', ') || '—'}</div>
            </div>
            {view.phase === 'vote' && !p.eliminated && !alreadyVoted && !me?.eliminated && p.id !== myPlayerId && (
              <button type="button" onClick={() => dispatch({ type: 'VOTE', targetPlayerId: p.id })} className="rounded-lg bg-rose-500/80 hover:bg-rose-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer">
                Vote
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const silentUndercoverPlugin: GamePlugin<UndercoverState, ReturnType<typeof projectUndercover>, UndercoverAction, UndercoverConfig> = {
  id: 'silent-undercover',
  name: 'Silent Undercover',
  tagline: 'Spot who has the slightly different word via 1-word typed clues',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Civilians get word A; Undercover gets similar word B (optional Mr. White gets BLANK).',
    'Submit 2 rounds of 1-word typed clues, then vote out the Undercover.',
  ],
  minPlayers: 3,
  maxPlayers: 8,
  icon: '🕵️',
  accentColor: '#A855F7',
  defaultConfig: DEFAULT_UC_CONFIG,
  createInitialState: createInitialUndercoverState,
  reduce: (s, a, id) => reduceUndercover(s, a, id),
  projectForPlayer: projectUndercover,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    const me = s.players.find((p) => p.id === botId);
    if (!me || me.eliminated || s.phase === 'finished') return null;
    if (s.phase === 'clue') {
      const done = s.clues[botId]?.length ?? 0;
      if (done >= s.clueRound) return null;
      const cluePool = me.role === 'mr-white'
        ? ['daily', 'common', 'useful', 'classic']
        : me.role === 'undercover'
          ? ['similar', 'popular', 'modern', 'famous']
          : ['familiar', 'everyday', 'classic', 'simple'];
      return { type: 'SUBMIT_CLUE', word: cluePool[(done + botId.length) % cluePool.length] };
    }
    if (s.phase === 'vote' && !s.votes[botId]) {
      const targets = s.players.filter((p) => !p.eliminated && p.id !== botId);
      if (targets.length === 0) return null;
      return { type: 'VOTE', targetPlayerId: targets[(s.clueRound + botId.length) % targets.length].id };
    }
    return null;
  },
  getAutoMove: (s, pid) => {
    const me = s.players.find((p) => p.id === pid);
    if (!me || me.eliminated) return null;
    if (s.phase === 'clue') return { type: 'SUBMIT_CLUE', word: 'pass' };
    if (s.phase === 'vote') {
      const t = s.players.find((p) => !p.eliminated && p.id !== pid);
      return t ? { type: 'VOTE', targetPlayerId: t.id } : null;
    }
    return null;
  },
  describeAction: (prev, action, next) => {
    if (action.type === 'SUBMIT_CLUE') {
      return { verb: `gave clue "${action.word}"`, tone: 'special' };
    }
    if (action.type === 'VOTE') {
      if (prev.phase === 'vote' && next.phase !== 'vote') {
        return { verb: next.lastBanner || 'Vote tallied', tone: next.lastBanner?.includes('tied') ? 'special' : 'danger' };
      }
      return { verb: 'cast a vote', tone: 'neutral' };
    }
    return null;
  },
  renderBoard: UcBoard,
  renderSettings: UcSettings,
};

