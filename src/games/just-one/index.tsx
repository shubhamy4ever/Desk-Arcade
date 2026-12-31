import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialJustOneState,
  projectJustOne,
  reduceJustOne,
  type JustOneAction,
  type JustOneState,
} from './logic';

const JustOneBoard: React.FC<GameBoardProps<ReturnType<typeof projectJustOne>, JustOneAction>> = ({ view, myPlayerId, dispatch }) => {
  const [text, setText] = useState('');
  const submitted = view.submittedIds.includes(myPlayerId);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-4 text-center space-y-1">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">
          Co-op Score: {view.coopScore}/{view.maxRounds} · Round {view.round}
        </div>
        {view.isGuesser ? (
          <div className="text-lg font-black text-cyan-300">You are the Guesser!</div>
        ) : (
          <div className="text-2xl font-black text-emerald-300">Word: {view.secretWord}</div>
        )}
      </div>

      {view.phase === 'clues' && !view.isGuesser && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; dispatch({ type: 'SUBMIT_CLUE', word: text }); setText(''); }}>
          <input disabled={submitted} value={text} onChange={(e) => setText(e.target.value)} placeholder="1-word clue (unique wins!)..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" disabled={submitted} className="rounded-xl bg-emerald-400 disabled:bg-slate-800 px-4 text-sm font-black text-slate-950 cursor-pointer">Send</button>
        </form>
      )}

      {view.phase === 'guess' && (
        <div className="glass-panel rounded-2xl p-4 space-y-3 text-center">
          <div className="text-xs text-slate-400">Unique Surviving Clues:</div>
          <div className="flex flex-wrap justify-center gap-2">
            {view.survivingClues.length > 0 ? view.survivingClues.map((c, i) => (
              <span key={i} className="rounded-xl bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-sm font-black text-cyan-100">{c}</span>
            )) : (
              <span className="text-xs text-rose-300">All clues matched & cancelled!</span>
            )}
          </div>
          {view.isGuesser && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; dispatch({ type: 'GUESS', word: text }); setText(''); }}>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Your guess..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
              <button type="submit" className="rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Guess</button>
              <button type="button" onClick={() => dispatch({ type: 'SKIP' })} className="rounded-xl bg-slate-800 px-3 text-xs font-bold text-slate-300 cursor-pointer">Skip</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export const justOnePlugin: GamePlugin<JustOneState, ReturnType<typeof projectJustOne>, JustOneAction, Record<string, never>> = {
  id: 'just-one',
  name: 'Just One',
  tagline: 'Co-op 1-word clues where duplicate clues cancel each other out!',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Rotating Guesser sits out while everyone else writes a secret 1-word clue.',
    'Duplicate clues automatically cancel before the Guesser sees them.',
    'Score together across 10 cards!',
  ],
  minPlayers: 3,
  maxPlayers: 8,
  icon: '1️⃣',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialJustOneState(players),
  reduce: (s, a, id) => reduceJustOne(s, a, id),
  projectForPlayer: projectJustOne,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    const guesser = s.players[s.guesserIndex];
    if (s.phase === 'clues') {
      if (botId === guesser.id || s.clues[botId]) return null;
      const hints = ['classic', 'bright', 'familiar', 'everyday', 'popular'];
      return { type: 'SUBMIT_CLUE', word: hints[(s.round + botId.length) % hints.length] };
    }
    if (s.phase === 'guess' && botId === guesser.id) {
      return { type: 'GUESS', word: s.round % 2 === 0 ? s.secretWord : 'skip' };
    }
    return null;
  },
  renderBoard: JustOneBoard,
};

