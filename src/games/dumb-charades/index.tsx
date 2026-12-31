import React, { useState } from 'react';
import { CHARADES_PACKS } from '../../data/party-packs/partyPacks';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_CHARADES_CONFIG,
  createInitialCharadesState,
  projectCharades,
  reduceCharades,
  type CharadesAction,
  type CharadesConfig,
  type CharadesState,
} from './logic';

const CharadesSettings: React.FC<GameSettingsProps<CharadesConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(['emoji', 'acting'] as const).map((m) => (
        <button key={m} type="button" disabled={disabled} onClick={() => onChange({ ...config, mode: m })} className={`flex-1 rounded-xl border py-1.5 font-bold ${config.mode === m ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
          {m === 'emoji' ? 'Silent (Emoji)' : 'Hangout (Acting)'}
        </button>
      ))}
    </div>
    <div className="flex flex-wrap gap-1">
      {Object.keys(CHARADES_PACKS).map((p) => (
        <button key={p} type="button" disabled={disabled} onClick={() => onChange({ ...config, packName: p })} className={`rounded-lg border px-2 py-1 font-bold ${config.packName === p ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>
          {p}
        </button>
      ))}
    </div>
  </div>
);

const CharadesBoard: React.FC<GameBoardProps<ReturnType<typeof projectCharades>, CharadesAction>> = ({ view, dispatch }) => {
  const [input, setInput] = useState('');

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex gap-2 text-xs font-bold justify-center">
        <span className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-cyan-200">Team A: {view.scores[0]}</span>
        <span className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-rose-200">Team B: {view.scores[1]}</span>
      </div>

      <div className="glass-panel rounded-3xl p-5 text-center space-y-2">
        {view.isActor && view.secretTitle ? (
          <>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Your Title</div>
            <div className="text-2xl font-black text-amber-300">{view.secretTitle}</div>
          </>
        ) : (
          <div className="text-sm font-bold text-slate-300">Guess the movie / action!</div>
        )}
        {view.emojiClues.length > 0 && (
          <div className="text-3xl pt-1">{view.emojiClues.join(' ')}</div>
        )}
      </div>

      {view.isActor ? (
        <div className="space-y-2">
          {view.config.mode === 'emoji' && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!input.trim()) return; dispatch({ type: 'SEND_EMOJI', emojis: input }); setInput(''); }}>
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Emojis only (max ${view.config.emojiCap})...`} className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-lg" />
              <button type="submit" className="rounded-xl bg-amber-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Send</button>
            </form>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => dispatch({ type: 'CORRECT' })} className="flex-1 rounded-xl bg-emerald-400 py-2.5 text-sm font-black text-slate-950 cursor-pointer">Correct (+1)</button>
            <button type="button" onClick={() => dispatch({ type: 'SKIP' })} className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-200 cursor-pointer">Skip</button>
          </div>
        </div>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!input.trim()) return; dispatch({ type: 'GUESS', text: input }); setInput(''); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your guess..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Guess</button>
        </form>
      )}
    </div>
  );
};

export const dumbCharadesPlugin: GamePlugin<CharadesState, ReturnType<typeof projectCharades>, CharadesAction, CharadesConfig> = {
  id: 'dumb-charades',
  name: 'Dumb Charades',
  tagline: 'Act it out or play Silent Emoji Charades with Bollywood/Hollywood packs',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Silent Emoji mode strictly blocks letters & numbers (5 / 8 / 12 emoji cap).',
    'Acting mode gives the actor a secret title from 6 offline packs.',
    'First team to 7 points wins!',
  ],
  minPlayers: 4,
  maxPlayers: 12,
  icon: '🎭',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_CHARADES_CONFIG,
  createInitialState: createInitialCharadesState,
  reduce: (s, a, id) => reduceCharades(s, a, id),
  projectForPlayer: projectCharades,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const actor = s.players[s.actorIndex];
    if (actor.id === botId) {
      if (s.config.mode === 'emoji' && s.emojiClues.length === 0) {
        return { type: 'SEND_EMOJI', emojis: '🎬🔥✨' };
      }
      return { type: 'CORRECT' };
    }
    return { type: 'GUESS', text: s.guesses.length >= 1 ? s.secretTitle : 'Sholay' };
  },
  getAutoMove: (s) => (s.winnerId ? null : { type: 'SKIP' }),
  renderBoard: CharadesBoard,
  renderSettings: CharadesSettings,
};

