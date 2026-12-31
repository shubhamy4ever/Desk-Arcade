import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialWordleState,
  projectWordle,
  reduceWordle,
  type TileColor,
  type WordleRaceAction,
  type WordleRaceState,
} from './logic';

const TILE_CLS: Record<TileColor, string> = {
  green: 'bg-emerald-500 border-emerald-400 text-white',
  yellow: 'bg-amber-500 border-amber-400 text-slate-950',
  gray: 'bg-slate-800 border-slate-700 text-slate-300',
};

const WordleBoard: React.FC<GameBoardProps<ReturnType<typeof projectWordle>, WordleRaceAction>> = ({ view, myPlayerId, dispatch }) => {
  const [word, setWord] = useState('');
  const me = view.players.find((p) => p.id === myPlayerId);
  const opponents = view.players.filter((p) => p.id !== myPlayerId);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-2">
        {opponents.map((opp) => (
          <div key={opp.id} className="glass-panel rounded-xl p-2 text-center">
            <div className="text-[10px] font-bold mb-1" style={{ color: opp.color }}>{opp.emoji} {opp.nickname}</div>
            <div className="space-y-0.5">
              {opp.rows.map((r, ri) => (
                <div key={ri} className="flex gap-0.5">
                  {r.colors.map((c, ci) => (
                    <span key={ci} className={`h-3 w-3 rounded-[2px] ${TILE_CLS[c]}`} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-4 space-y-1.5 flex flex-col items-center">
        {me?.rows.map((row, ri) => (
          <div key={ri} className="flex gap-1.5">
            {row.colors.map((c, ci) => (
              <div key={ci} className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center font-black uppercase text-lg ${TILE_CLS[c]}`}>
                {row.word?.[ci] ?? ''}
              </div>
            ))}
          </div>
        ))}
        {view.secret && (
          <div className="text-xs font-bold text-emerald-300 pt-2">
            Word was: <span className="uppercase">{view.secret}</span>
          </div>
        )}
      </div>

      {!me?.solved && !me?.failed && !view.winnerId && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (word.length !== 5) return; dispatch({ type: 'GUESS', word }); setWord(''); }}>
          <input maxLength={5} value={word} onChange={(e) => setWord(e.target.value)} placeholder="5-letter word..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm uppercase tracking-widest text-white" />
          <button type="submit" disabled={word.length !== 5} className="rounded-xl bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 text-sm font-black text-slate-950 cursor-pointer">Try</button>
        </form>
      )}
    </div>
  );
};

export const wordleRacePlugin: GamePlugin<WordleRaceState, ReturnType<typeof projectWordle>, WordleRaceAction, Record<string, never>> = {
  id: 'wordle-race',
  name: 'Wordle Race',
  tagline: 'Simultaneous 5-letter race — rivals see coloured tiles only',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'Everyone races to guess the same 5-letter word in 6 tries.',
    'Opponents only see coloured tiles (never your letters!).',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🟩',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialWordleState(players),
  reduce: (s, a, id) => reduceWordle(s, a, id),
  projectForPlayer: projectWordle,
  getWinnerId: (s) => s.winnerId,
  getBotAction: (s, botId, diff) => {
    if (s.winnerId) return null;
    const me = s.players.find((p) => p.id === botId);
    if (!me || me.solved || me.failed) return null;
    const fillers = ['crane', 'slate', 'audio', 'stone', 'brain', 'plant', 'light', 'spark'];
    const tryNum = me.guesses.length;
    const solveAt = diff === 'smart' ? 2 : diff === 'normal' ? 4 : 5;
    if (tryNum >= solveAt) return { type: 'GUESS', word: s.secret };
    return { type: 'GUESS', word: fillers[(tryNum + botId.length) % fillers.length] };
  },
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const me = s.players.find((p) => p.id === botId);
    if (!me || me.solved || me.failed) return null;
    const fillers = ['crane', 'slate', 'audio', 'stone', 'brain', 'plant'];
    return { type: 'GUESS', word: me.guesses.length >= 4 ? s.secret : fillers[me.guesses.length % fillers.length] };
  },
  renderBoard: WordleBoard,
};

