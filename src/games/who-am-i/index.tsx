import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialWhoAmIState,
  projectWhoAmI,
  reduceWhoAmI,
  type WhoAmIAction,
  type WhoAmIState,
} from './logic';

const WhoAmIBoard: React.FC<GameBoardProps<ReturnType<typeof projectWhoAmI>, WhoAmIAction>> = ({ view, dispatch }) => {
  const [q, setQ] = useState('');

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-3xl p-4 text-center space-y-1">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">
          {view.isGuesser ? 'Your Identity' : 'Secret Identity'}
        </div>
        <div className="text-2xl font-black text-purple-300">
          {view.secretIdentity ?? '??? (Ask Yes/No!)'}
        </div>
      </div>

      {view.isGuesser && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!q.trim()) return; dispatch({ type: 'ASK', text: q }); setQ(''); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a Yes/No question..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-purple-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Ask</button>
        </form>
      )}

      <div className="space-y-1.5">
        {view.questions.map((item, idx) => (
          <div key={idx} className="glass-panel rounded-xl px-3 py-2 text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-100">{item.text}</span>
              {item.reply && <span className="font-bold text-cyan-300 shrink-0">{item.reply}</span>}
            </div>
            {!view.isGuesser && !item.reply && (
              <div className="flex gap-1">
                {(['Yes', 'No', 'Maybe', 'Close'] as const).map((rep) => (
                  <button key={rep} type="button" onClick={() => dispatch({ type: 'REPLY', index: idx, reply: rep })} className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-200 cursor-pointer">
                    {rep}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {!view.isGuesser && (
        <button type="button" onClick={() => dispatch({ type: 'SOLVED' })} className="rounded-xl bg-emerald-400 py-2.5 text-sm font-black text-slate-950 cursor-pointer">
          They Guessed It!
        </button>
      )}
    </div>
  );
};

export const whoAmIPlugin: GamePlugin<WhoAmIState, ReturnType<typeof projectWhoAmI>, WhoAmIAction, Record<string, never>> = {
  id: 'who-am-i',
  name: 'Who Am I?',
  tagline: 'Everyone sees the secret identity except the active Guesser',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Ask Yes/No questions to figure out your hidden celebrity, character, or role.',
    'Other players tap Yes / No / Maybe / Close chips silently or answer verbally.',
  ],
  minPlayers: 3,
  maxPlayers: 10,
  icon: '❓',
  accentColor: '#A855F7',
  defaultConfig: {},
  createInitialState: (players) => createInitialWhoAmIState(players),
  reduce: (s, a, id) => reduceWhoAmI(s, a, id),
  projectForPlayer: projectWhoAmI,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const guesser = s.players[s.guesserIndex];
    if (botId === guesser.id) {
      if (s.questions.length < 3) {
        const qs = ['Am I real?', 'Am I famous?', 'Am I from movies?'];
        return { type: 'ASK', text: qs[s.questions.length] };
      }
      return { type: 'SOLVED' };
    }
    const openIdx = s.questions.findIndex((q) => q.reply === null);
    if (openIdx !== -1) {
      return { type: 'REPLY', index: openIdx, reply: 'Yes' };
    }
    return null;
  },
  renderBoard: WhoAmIBoard,
};

