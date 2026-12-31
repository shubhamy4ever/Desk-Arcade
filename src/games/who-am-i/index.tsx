import React, { useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialWhoAmIState,
  formatWhoAmILog,
  projectWhoAmI,
  reduceWhoAmI,
  type WhoAmIAction,
  type WhoAmIState,
} from './logic';

const WhoAmIBoard: React.FC<GameBoardProps<ReturnType<typeof projectWhoAmI>, WhoAmIAction>> = ({
  view,
  dispatch,
}) => {
  const [q, setQ] = useState('');
  const left = Math.max(0, view.maxQuestions - view.questions.length);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="glass-panel rounded-3xl p-4 text-center space-y-1.5 border-2"
        style={{ borderColor: `${view.guesserColor}88` }}
      >
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {view.isGuesser
            ? `Your Secret Identity (${left} Qs left)`
            : `${view.guesserEmoji} ${view.guesserName} IS —`}
        </div>
        <div className="text-3xl font-black text-purple-200 tracking-wide">
          {view.secretIdentity ?? '???'}
        </div>
        <div className="text-[11px] text-slate-400">{view.lastBanner}</div>
      </div>

      {view.isGuesser && !view.winnerId && left > 0 && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!q.trim()) return;
            playSfx('tap');
            dispatch({ type: 'ASK', text: q });
            setQ('');
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ask a Yes/No question..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 focus:border-purple-400 focus:outline-none px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-purple-400 hover:bg-purple-300 px-4 text-sm font-black text-slate-950 cursor-pointer"
          >
            Ask
          </button>
        </form>
      )}

      <div className="space-y-1.5 flex-1">
        {view.questions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
            No questions asked yet.
          </div>
        ) : (
          view.questions.map((item, idx) => (
            <div key={idx} className="glass-panel rounded-xl px-3 py-2 text-xs space-y-1.5">
              <div className="flex justify-between gap-2 items-center">
                <span className="text-slate-100">
                  <strong className="text-purple-300 mr-1">Q{idx + 1}.</strong>
                  {item.text}
                </span>
                {item.reply ? (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-black shrink-0 ${
                      item.reply === 'Yes'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : item.reply === 'No'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {item.reply}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-500 shrink-0">waiting…</span>
                )}
              </div>
              {!view.isGuesser && !item.reply && !view.winnerId && (
                <div className="flex gap-1.5">
                  {(['Yes', 'No', 'Maybe', 'Close'] as const).map((rep) => (
                    <button
                      key={rep}
                      type="button"
                      onClick={() => {
                        playSfx('tap');
                        dispatch({ type: 'REPLY', index: idx, reply: rep });
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[10px] font-bold text-slate-200 cursor-pointer"
                    >
                      {rep}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {!view.isGuesser && !view.winnerId && (
        <button
          type="button"
          onClick={() => {
            playSfx('winFanfare');
            dispatch({ type: 'SOLVED' });
          }}
          className="rounded-xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          ✅ They Guessed It!
        </button>
      )}
    </div>
  );
};

export const whoAmIPlugin: GamePlugin<
  WhoAmIState,
  ReturnType<typeof projectWhoAmI>,
  WhoAmIAction,
  Record<string, never>
> = {
  id: 'who-am-i',
  name: 'Who Am I?',
  tagline: 'Everyone sees the secret identity except the active Guesser',
  category: 'party',
  playStyle: 'both',
  avgMinutes: 3,
  passAndPlayReady: true,
  rulesSummary: [
    'Everyone except the active Guesser sees the secret celebrity, character, or role.',
    'Ask up to 20 Yes/No questions — others tap Yes / No / Maybe / Close chips.',
    'Hit "They Guessed It!" when the Guesser nails their identity.',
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
  formatLog: formatWhoAmILog,
  renderBoard: WhoAmIBoard,
};
