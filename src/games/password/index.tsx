import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialPasswordState,
  projectPassword,
  reducePassword,
  type PasswordAction,
  type PasswordState,
} from './logic';

const PasswordBoard: React.FC<GameBoardProps<ReturnType<typeof projectPassword>, PasswordAction>> = ({ view, myPlayerId, dispatch }) => {
  const [text, setText] = useState('');
  const me = view.players.find((p) => p.id === myPlayerId);
  const myTeamTurn = me?.team === view.activeTeam;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex gap-2 text-xs font-bold justify-center">
        <span className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-cyan-200">Team A: {view.scores[0]}</span>
        <span className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-rose-200">Team B: {view.scores[1]}</span>
      </div>

      <div className="glass-panel rounded-3xl p-5 text-center space-y-1">
        <div className="text-[11px] uppercase text-slate-400">Worth {view.pointsAvailable} pts</div>
        {view.secretWord && <div className="text-2xl font-black text-amber-300">{view.secretWord}</div>}
        {view.lastClue && <div className="text-lg font-bold text-cyan-200">Clue: &ldquo;{view.lastClue}&rdquo;</div>}
      </div>

      {myTeamTurn && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            dispatch({ type: view.phase === 'clue' ? 'CLUE' : 'GUESS', word: text });
            setText('');
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={view.phase === 'clue' ? '1-word clue...' : 'Guess password...'} className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-amber-400 px-4 text-sm font-black text-slate-950 cursor-pointer">
            {view.phase === 'clue' ? 'Clue' : 'Guess'}
          </button>
        </form>
      )}
    </div>
  );
};

export const passwordPlugin: GamePlugin<PasswordState, ReturnType<typeof projectPassword>, PasswordAction, Record<string, never>> = {
  id: 'password',
  name: 'Password',
  tagline: '2-team shrinking-point 1-word clue duel (10 → 8 → 6…)',
  category: 'party',
  playStyle: 'both',
  rulesSummary: [
    'Both clue-givers see the secret word and alternate giving strict 1-word clues.',
    'Value drops 10 → 8 → 6 → 4 → 2 after each missed guess. First team to 20 wins!',
  ],
  minPlayers: 4,
  maxPlayers: 8,
  icon: '🔑',
  accentColor: '#F59E0B',
  defaultConfig: {},
  createInitialState: (players) => createInitialPasswordState(players),
  reduce: (s, a, id) => reducePassword(s, a, id),
  projectForPlayer: projectPassword,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    const sender = s.players.find((p) => p.id === botId);
    if (!sender || sender.team !== s.activeTeam) return null;
    if (s.phase === 'clue') {
      const safeClue = s.secretWord.toLowerCase() === 'hint' ? 'clue' : 'hint';
      return { type: 'CLUE', word: safeClue };
    }
    return { type: 'GUESS', word: s.pointsAvailable <= 6 ? s.secretWord : 'guess' };
  },
  renderBoard: PasswordBoard,
};

