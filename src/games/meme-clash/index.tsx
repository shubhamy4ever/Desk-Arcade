import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialMemeState,
  projectMeme,
  reduceMeme,
  type MemeClashAction,
  type MemeClashState,
} from './logic';

const MemeBoard: React.FC<GameBoardProps<ReturnType<typeof projectMeme>, MemeClashAction>> = ({ view, myPlayerId, dispatch }) => {
  const [text, setText] = useState('');
  const submitted = view.submittedIds.includes(myPlayerId);
  const voted = view.votedIds.includes(myPlayerId);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className={`rounded-3xl p-5 text-center border border-slate-700 bg-gradient-to-br ${view.prompt.bg}`}>
        <div className="text-[10px] uppercase tracking-widest text-slate-300">Round {view.round}/3</div>
        <div className="text-xl font-black text-white mt-1">{view.prompt.title}</div>
        <div className="text-xs text-slate-300 mt-1">{view.prompt.subtitle}</div>
      </div>

      {view.phase === 'caption' ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            dispatch({ type: 'SUBMIT', text });
            setText('');
          }}
        >
          <textarea
            disabled={submitted}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            placeholder="Write the funniest caption..."
            className="w-full rounded-2xl bg-slate-950 border border-slate-700 p-3 text-sm text-white"
          />
          <button type="submit" disabled={submitted || !text.trim()} className="w-full rounded-xl bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-sm font-black text-slate-950 cursor-pointer">
            {submitted ? `Submitted (${view.submittedIds.length}/${view.players.length})` : 'Submit Caption'}
          </button>
        </form>
      ) : (
        <div className="space-y-2">
          {view.blindEntries.map((entry, idx) => (
            <div key={idx} className="glass-panel rounded-2xl p-3 flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-100">{entry.text}</span>
              {!entry.isMine && !voted && (
                <button type="button" onClick={() => dispatch({ type: 'VOTE', authorId: entry.authorId })} className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 shrink-0 cursor-pointer">
                  Vote
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs">
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-amber-300">{p.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const memeClashPlugin: GamePlugin<MemeClashState, ReturnType<typeof projectMeme>, MemeClashAction, Record<string, never>> = {
  id: 'meme-clash',
  name: 'Caption / Meme Clash',
  tagline: 'Office/college prompts, blind shuffled captions & group vote',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Write a funny caption for the prompt.',
    'All captions are shuffled anonymously — vote for the best (no self-votes).',
    'Highest score after 3 rounds wins!',
  ],
  minPlayers: 3,
  maxPlayers: 8,
  icon: '😂',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialMemeState(players),
  reduce: (s, a, id) => reduceMeme(s, a, id),
  projectForPlayer: projectMeme,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'caption' && !s.captions[botId]) {
      const lines = [
        'When Wi-Fi drops right before Save',
        'Me pretending to read the long email',
        'Just one quick meeting they said',
        'Deploying on Friday like a legend',
      ];
      return { type: 'SUBMIT', text: lines[(s.round + botId.length) % lines.length] };
    }
    if (s.phase === 'vote' && !s.votes[botId]) {
      const choices = s.shuffledOrder.filter((id) => id !== botId);
      if (choices.length === 0) return null;
      return { type: 'VOTE', authorId: choices[(s.round + botId.length) % choices.length] };
    }
    return null;
  },
  renderBoard: MemeBoard,
};

