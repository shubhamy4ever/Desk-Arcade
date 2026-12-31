import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  DEFAULT_NPAT_CONFIG,
  createInitialNpatState,
  projectNpat,
  reduceNpat,
  type NpatAction,
  type NpatConfig,
  type NpatState,
} from './logic';

const NpatBoard: React.FC<GameBoardProps<ReturnType<typeof projectNpat>, NpatAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const alreadySubmitted = Boolean(view.myAnswers);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl p-3 flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Round {view.round}</div>
          <div className="text-3xl font-black text-cyan-300 leading-none">{view.letter}</div>
        </div>
        <div className="text-xs text-slate-300">
          {view.phase === 'typing'
            ? `${view.submittedIds.length}/${view.players.length} submitted`
            : 'Review & Reject'}
        </div>
      </div>

      {view.phase === 'typing' ? (
        <div className="glass-panel rounded-2xl p-4 space-y-2.5">
          {view.categories.map((cat) => (
            <div key={cat} className="space-y-1">
              <label className="text-xs font-bold text-slate-300">{cat}</label>
              <input
                type="text"
                disabled={alreadySubmitted}
                value={draft[cat] ?? ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, [cat]: e.target.value }))}
                placeholder={`${cat} starting with ${view.letter}...`}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm text-white"
              />
            </div>
          ))}
          <button
            type="button"
            disabled={alreadySubmitted}
            onClick={() => dispatch({ type: 'SUBMIT', answers: draft })}
            className="w-full rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-sm font-black text-slate-950 cursor-pointer"
          >
            {alreadySubmitted ? 'Submitted! Waiting for others...' : 'Submit Answers'}
          </button>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-3 space-y-3">
          {view.categories.map((cat) => (
            <div key={cat} className="space-y-1">
              <div className="text-xs font-bold text-amber-300">{cat}</div>
              {view.players.map((p) => {
                const ans = view.submissions[p.id]?.[cat] || '—';
                const rej = view.rejected[`${p.id}:${cat}`] || [];
                const iVoted = rej.includes(myPlayerId);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-slate-900/70 border border-slate-800 px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong style={{ color: p.color }}>{p.nickname}:</strong> {ans}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        dispatch({ type: 'TOGGLE_REJECT', targetPlayerId: p.id, category: cat })
                      }
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border cursor-pointer ${
                        iVoted
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      Reject ({rej.length})
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          {isHost && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'FINISH_REVIEW' })}
              className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 py-2.5 text-sm font-black text-slate-950 cursor-pointer"
            >
              Score & Next Round
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-1 text-xs">
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-white">{p.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const npatPlugin: GamePlugin<
  NpatState,
  ReturnType<typeof projectNpat>,
  NpatAction,
  NpatConfig
> = {
  id: 'npat',
  name: 'Name Place Animal Thing',
  tagline: 'Classic rapid-typing letter race with majority-reject review',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'Type a word starting with the round letter for each category.',
    'Unique valid answer = 10 pts, duplicate = 5 pts, blank/wrong/rejected = 0 pts.',
    'During review, majority Reject voids silly answers.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '✍️',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_NPAT_CONFIG,
  createInitialState: createInitialNpatState,
  reduce: (s, a, id) => reduceNpat(s, a, id),
  projectForPlayer: projectNpat,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'typing' && !s.submissions[botId]) {
      const answers: Record<string, string> = {};
      const bank: Record<string, string[]> = {
        Name: ['Aarav', 'Bela', 'Chirag', 'Diya', 'Esha', 'Farhan', 'Gauri', 'Harsh', 'Ira', 'Jay', 'Kiran', 'Lina', 'Maya', 'Nikhil', 'Om', 'Priya', 'Riya', 'Sam', 'Tara', 'Waqar'],
        Place: ['Agra', 'Boston', 'Cairo', 'Delhi', 'Egypt', 'France', 'Goa', 'Hanoi', 'India', 'Jaipur', 'Kochi', 'London', 'Mumbai', 'Nepal', 'Oslo', 'Paris', 'Rome', 'Sydney', 'Tokyo', 'Warsaw'],
        Animal: ['Ant', 'Bear', 'Cat', 'Deer', 'Eagle', 'Fox', 'Goat', 'Horse', 'Iguana', 'Jaguar', 'Koala', 'Lion', 'Monkey', 'Newt', 'Owl', 'Panda', 'Rabbit', 'Snake', 'Tiger', 'Wolf'],
        Thing: ['Apple', 'Book', 'Cup', 'Desk', 'Eraser', 'Fan', 'Glass', 'Hat', 'Iron', 'Jar', 'Key', 'Lamp', 'Mirror', 'Needle', 'Oar', 'Pen', 'Ring', 'Spoon', 'Table', 'Watch'],
      };
      for (const cat of s.categories) {
        const list = bank[cat] || bank.Thing;
        const match = list.find((w) => w.toUpperCase().startsWith(s.letter.toUpperCase()));
        answers[cat] = match || `${s.letter}item`;
      }
      return { type: 'SUBMIT', answers };
    }
    if (s.phase === 'review') {
      return { type: 'FINISH_REVIEW' };
    }
    return null;
  },
  getAutoMove: (s, pid) => {
    if (s.phase === 'typing' && !s.submissions[pid]) {
      return { type: 'SUBMIT', answers: {} };
    }
    if (s.phase === 'review') return { type: 'FINISH_REVIEW' };
    return null;
  },
  renderBoard: NpatBoard,
};
