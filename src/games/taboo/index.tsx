import React, { useEffect, useState } from 'react';
import { TABOO_PACKS } from '../../data/party-packs/partyPacks';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_TABOO_CONFIG,
  createInitialTabooState,
  projectTaboo,
  reduceTaboo,
  type TabooAction,
  type TabooConfig,
  type TabooState,
} from './logic';

const TabooSettings: React.FC<GameSettingsProps<TabooConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(['silent', 'voice'] as const).map((m) => (
        <button key={m} type="button" disabled={disabled} onClick={() => onChange({ ...config, mode: m })} className={`flex-1 rounded-xl border py-1.5 font-bold ${config.mode === m ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-400'}`}>
          {m === 'silent' ? 'Silent (Text)' : 'Hangout (Voice)'}
        </button>
      ))}
    </div>
    <div className="flex flex-wrap gap-1">
      {Object.keys(TABOO_PACKS).map((p) => (
        <button key={p} type="button" disabled={disabled} onClick={() => onChange({ ...config, packName: p })} className={`rounded-lg border px-2 py-1 font-bold ${config.packName === p ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
          {p}
        </button>
      ))}
    </div>
  </div>
);

const TabooBoard: React.FC<GameBoardProps<ReturnType<typeof projectTaboo>, TabooAction>> = ({ view, myPlayerId, dispatch }) => {
  const [clue, setClue] = useState('');
  const isGiver = view.giverId === myPlayerId;
  const me = view.players.find((p) => p.id === myPlayerId);
  const isOpponent = Boolean(me && me.team !== view.giverTeam);

  useEffect(() => {
    if (!isOpponent) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'BUZZ' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpponent, dispatch]);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex gap-2 text-xs font-bold justify-center">
        <span className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-cyan-200">Team A: {view.scores[0]}</span>
        <span className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-rose-200">Team B: {view.scores[1]}</span>
      </div>

      {view.canSeeCard && view.currentCard ? (
        <div className="glass-panel rounded-3xl p-5 border-2 border-rose-500/50 text-center space-y-3">
          <div className="text-3xl font-black text-white uppercase tracking-wide">{view.currentCard.word}</div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {view.currentCard.forbidden.map((f) => (
              <span key={f} className="rounded-xl bg-rose-500/20 border border-rose-500/50 px-2.5 py-1 text-xs font-black text-rose-200">{f}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-5 text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-slate-400">Your teammate is giving clues</div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {view.clues.map((c, i) => (
              <span key={i} className="rounded-xl bg-slate-800 px-3 py-1 text-sm font-bold text-cyan-200">{c}</span>
            ))}
          </div>
        </div>
      )}

      {isGiver && view.config.mode === 'silent' && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!clue.trim()) return; dispatch({ type: 'SEND_CLUE', text: clue }); setClue(''); }}>
          <input value={clue} onChange={(e) => setClue(e.target.value)} placeholder="Type clue (no forbidden words)..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Send</button>
        </form>
      )}

      <div className="flex gap-2">
        {isOpponent && (
          <button type="button" onClick={() => dispatch({ type: 'BUZZ' })} className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-500 py-3 text-sm font-black text-white cursor-pointer">
            🚨 BUZZ! (−1) <kbd className="hidden sm:inline-block ml-1 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
          </button>
        )}
        <button type="button" onClick={() => dispatch({ type: 'GOT_IT' })} className="flex-1 rounded-xl bg-emerald-400 py-3 text-sm font-black text-slate-950 cursor-pointer">Got It (+1)</button>
        <button type="button" onClick={() => dispatch({ type: 'PASS' })} className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-200 cursor-pointer">Pass</button>
      </div>
    </div>
  );
};

export const tabooPlugin: GamePlugin<TabooState, ReturnType<typeof projectTaboo>, TabooAction, TabooConfig> = {
  id: 'taboo',
  name: 'Taboo',
  tagline: 'Describe the word without forbidden clues — Silent Text or Voice!',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Clue-giver and opposing team see the target word + 5 forbidden words.',
    'Silent mode auto-checks typed clues against forbidden words & target root.',
    'Opponents can hit BUZZ! (−1) for spoken/slang/typo slips. First team to 10 wins.',
  ],
  minPlayers: 4,
  maxPlayers: 10,
  icon: '🚫',
  accentColor: '#F43F5E',
  defaultConfig: DEFAULT_TABOO_CONFIG,
  createInitialState: createInitialTabooState,
  reduce: (s, a, id) => reduceTaboo(s, a, id),
  projectForPlayer: projectTaboo,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const giver = s.players[s.giverIndex];
    if (giver.id === botId) {
      return s.clues.length === 0
        ? { type: 'SEND_CLUE', text: 'think everyday object or concept' }
        : { type: 'GOT_IT' };
    }
    const me = s.players.find((p) => p.id === botId);
    if (me && me.team === giver.team) return { type: 'GOT_IT' };
    return null;
  },
  getAutoMove: (s) => (s.winnerId ? null : { type: 'PASS' }),
  renderBoard: TabooBoard,
  renderSettings: TabooSettings,
};

