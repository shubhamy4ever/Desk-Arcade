import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialTwoTruthsState,
  projectTwoTruths,
  reduceTwoTruths,
  type TwoTruthsAction,
  type TwoTruthsState,
} from './logic';

const TwoTruthsBoard: React.FC<GameBoardProps<ReturnType<typeof projectTwoTruths>, TwoTruthsAction>> = ({ view, myPlayerId, isHost, dispatch }) => {
  const [s0, setS0] = useState('');
  const [s1, setS1] = useState('');
  const [s2, setS2] = useState('');
  const [lieIdx, setLieIdx] = useState(0);
  const voted = view.votedIds.includes(myPlayerId);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className={`rounded-full border px-2.5 py-1 text-xs ${p.id === view.authorId ? 'border-amber-400 bg-slate-800' : 'border-slate-800 bg-slate-900/60'}`}>
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-amber-300">{p.score}</span>
          </div>
        ))}
      </div>

      {view.phase === 'submit' ? (
        view.isAuthor ? (
          <div className="glass-panel rounded-2xl p-4 space-y-2">
            <div className="text-xs font-bold text-cyan-300">Write 2 truths & 1 lie (tap which is the lie):</div>
            {[[s0, setS0], [s1, setS1], [s2, setS2]].map(([val, setVal], i) => (
              <div key={i} className="flex gap-1.5 items-center">
                <button type="button" onClick={() => setLieIdx(i)} className={`rounded-lg px-2 py-2 text-[10px] font-black border cursor-pointer ${lieIdx === i ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-400'}`}>
                  {lieIdx === i ? 'LIE' : 'TRUE'}
                </button>
                <input value={val as string} onChange={(e) => (setVal as (v: string) => void)(e.target.value)} placeholder={`Statement ${i + 1}...`} className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
              </div>
            ))}
            <button type="button" onClick={() => dispatch({ type: 'SUBMIT', statements: [s0, s1, s2], lieIndex: lieIdx })} className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-black text-slate-950 cursor-pointer">
              Publish Statements
            </button>
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-6 text-center text-sm text-slate-300">
            Waiting for author to write 2 truths & 1 lie...
          </div>
        )
      ) : (
        <div className="space-y-2">
          {view.statements.map((st, i) => {
            const isLie = view.lieIndex === i;
            return (
              <button
                key={i}
                type="button"
                disabled={view.phase !== 'vote' || view.isAuthor || voted}
                onClick={() => dispatch({ type: 'VOTE', index: i })}
                className={`w-full glass-panel rounded-2xl p-3 text-left text-sm border transition ${
                  view.phase === 'reveal'
                    ? isLie
                      ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-slate-700 hover:border-amber-400 cursor-pointer'
                }`}
              >
                {i + 1}. {st} {view.phase === 'reveal' ? (isLie ? ' — THE LIE!' : ' — True') : ''}
              </button>
            );
          })}
          {view.phase === 'reveal' && isHost && (
            <button type="button" onClick={() => dispatch({ type: 'NEXT' })} className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-black text-slate-950 cursor-pointer">
              Next Author / Finish
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const twoTruthsLiePlugin: GamePlugin<TwoTruthsState, ReturnType<typeof projectTwoTruths>, TwoTruthsAction, Record<string, never>> = {
  id: 'two-truths-lie',
  name: 'Two Truths & a Lie',
  tagline: 'Spot the fake statement — earn points for catching lies & fooling friends',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Author submits 3 statements and secretly tags the lie.',
    'Catch the lie for +10 pts; each player fooled gives the author +5 pts!',
  ],
  minPlayers: 3,
  maxPlayers: 10,
  icon: '🤥',
  accentColor: '#F43F5E',
  defaultConfig: {},
  createInitialState: (players) => createInitialTwoTruthsState(players),
  reduce: (s, a, id) => reduceTwoTruths(s, a, id),
  projectForPlayer: projectTwoTruths,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    const author = s.players[s.authorIndex];
    if (s.phase === 'submit' && botId === author.id) {
      return {
        type: 'SUBMIT',
        statements: [
          'I once solved a Rubik’s cube under a minute.',
          'I own three pet turtles on my desk.',
          'I love spicy midnight Maggi.',
        ],
        lieIndex: 1,
      };
    }
    if (s.phase === 'vote' && botId !== author.id && s.votes[botId] === undefined) {
      return { type: 'VOTE', index: (botId.length + s.authorIndex) % 3 };
    }
    if (s.phase === 'reveal') {
      return { type: 'NEXT' };
    }
    return null;
  },
  renderBoard: TwoTruthsBoard,
};

