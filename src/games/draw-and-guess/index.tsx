import React, { useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialDrawState,
  projectDrawGuess,
  reduceDrawGuess,
  type DrawGuessAction,
  type DrawGuessState,
} from './logic';

const DrawBoard: React.FC<GameBoardProps<ReturnType<typeof projectDrawGuess>, DrawGuessAction>> = ({ view, isHost, dispatch }) => {
  const [guess, setGuess] = useState('');
  const activePts = useRef<Array<{ x: number; y: number }>>([]);
  const [previewPts, setPreviewPts] = useState<Array<{ x: number; y: number }>>([]);

  const toLocal = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * 320),
      y: Math.round(((e.clientY - rect.top) / rect.height) * 220),
    };
  };

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center justify-between text-xs">
        <span className="font-bold text-cyan-300 tracking-widest">
          {view.isDrawer ? `DRAW: ${view.secretWord}` : `WORD: ${view.secretWord}`}
        </span>
        <span className="font-mono text-slate-400">R{view.round}/{view.maxRounds}</span>
      </div>

      <div className="glass-panel rounded-2xl p-1.5 relative">
        <svg
          viewBox="0 0 320 220"
          className="w-full rounded-xl bg-slate-950 touch-none"
          onPointerDown={(e) => {
            if (!view.isDrawer) return;
            activePts.current = [toLocal(e)];
            setPreviewPts([...activePts.current]);
          }}
          onPointerMove={(e) => {
            if (!view.isDrawer || activePts.current.length === 0) return;
            activePts.current.push(toLocal(e));
            setPreviewPts([...activePts.current]);
          }}
          onPointerUp={() => {
            if (!view.isDrawer || activePts.current.length === 0) return;
            dispatch({ type: 'STROKE', stroke: { points: activePts.current, color: '#22D3EE' } });
            activePts.current = [];
            setPreviewPts([]);
          }}
        >
          {view.strokes.map((st, i) => (
            <polyline key={i} points={st.points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={st.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {previewPts.length > 1 && (
            <polyline points={previewPts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#22D3EE" strokeWidth={3} strokeLinecap="round" />
          )}
        </svg>
        {view.isDrawer && (
          <button type="button" onClick={() => dispatch({ type: 'CLEAR' })} className="mt-1.5 text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer">
            Clear Canvas
          </button>
        )}
      </div>

      {!view.isDrawer && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!guess.trim()) return; dispatch({ type: 'GUESS', text: guess }); setGuess(''); }}>
          <input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Type your guess..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Guess</button>
        </form>
      )}

      {isHost && (
        <button type="button" onClick={() => dispatch({ type: 'NEXT_ROUND' })} className="rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold text-slate-200 cursor-pointer">
          Next Drawer / Finish
        </button>
      )}

      <div className="flex flex-wrap gap-1.5 justify-center">
        {view.players.map((p) => (
          <div key={p.id} className="rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-1 text-xs">
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-amber-300">{p.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const drawAndGuessPlugin: GamePlugin<DrawGuessState, ReturnType<typeof projectDrawGuess>, DrawGuessAction, Record<string, never>> = {
  id: 'draw-and-guess',
  name: 'Draw & Guess',
  tagline: 'Live stroke-synced canvas sketching with secret word guessing',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'The drawer sketches the secret word on the shared canvas.',
    'Everyone else guesses in text — exact matches score +100 (masked so others stay guessing!).',
  ],
  minPlayers: 3,
  maxPlayers: 10,
  icon: '🖌️',
  accentColor: '#22D3EE',
  defaultConfig: {},
  createInitialState: (players) => createInitialDrawState(players),
  reduce: (s, a, id) => reduceDrawGuess(s, a, id),
  projectForPlayer: projectDrawGuess,
  getWinnerId: (s) => s.winnerId,
  getBotAction: (s, botId, diff) => {
    if (s.phase === 'finished') return null;
    const drawer = s.players[s.drawerIndex];
    if (drawer?.id === botId) {
      if (s.strokes.length < 2) {
        return {
          type: 'STROKE',
          stroke: {
            color: drawer.color,
            points: [
              { x: 60 + s.strokes.length * 40, y: 80 },
              { x: 160, y: 140 },
              { x: 220, y: 90 },
            ],
          },
        };
      }
      return { type: 'NEXT_ROUND' };
    }
    if (s.guessedIds.includes(botId)) return null;
    const solveChance = diff === 'smart' ? 0.5 : diff === 'normal' ? 0.28 : 0.12;
    const guess =
      Math.random() < solveChance
        ? s.secretWord
        : ['chair', 'apple', 'house', 'river'][s.guesses.length % 4];
    return { type: 'GUESS', text: guess };
  },
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    const drawer = s.players[s.drawerIndex];
    if (drawer?.id === botId) return { type: 'NEXT_ROUND' };
    if (s.guessedIds.includes(botId)) return null;
    return { type: 'GUESS', text: s.guesses.length >= 2 ? s.secretWord : 'table' };
  },
  renderBoard: DrawBoard,
};

