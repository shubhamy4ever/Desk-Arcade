import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_WB_CONFIG,
  createInitialWordBombState,
  getWordBombBotMove,
  reduceWordBomb,
  type WordBombAction,
  type WordBombConfig,
  type WordBombMode,
  type WordBombState,
} from './logic';

const WbSettings: React.FC<GameSettingsProps<WordBombConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="grid grid-cols-3 gap-1.5">
      {(
        [
          ['substring', 'Easy Substring'],
          ['npat-category', 'NPAT Bomb'],
          ['atlas-bomb', 'Atlas Bomb'],
        ] as Array<[WordBombMode, string]>
      ).map(([id, label]) => (
        <button key={id} type="button" disabled={disabled} onClick={() => onChange({ ...config, mode: id })} className={`rounded-xl border py-1.5 font-bold ${config.mode === id ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-400'}`}>
          {label}
        </button>
      ))}
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300">Bomb Fuse</span>
      <div className="flex gap-1">
        {([8, 10, 12] as const).map((s) => (
          <button key={s} type="button" disabled={disabled} onClick={() => onChange({ ...config, fuseSec: s })} className={`rounded-lg border px-2 py-0.5 font-bold ${config.fuseSec === s ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
            {s}s
          </button>
        ))}
      </div>
    </div>
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-slate-300">Lenient Group Mode (accept unlisted/Hinglish words)</span>
      <input type="checkbox" disabled={disabled} checked={config.lenientGroupMode} onChange={(e) => onChange({ ...config, lenientGroupMode: e.target.checked })} className="accent-rose-400" />
    </label>
  </div>
);

const WbBoard: React.FC<GameBoardProps<WordBombState, WordBombAction>> = ({ view, myPlayerId, dispatch }) => {
  const [word, setWord] = useState('');
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-3xl p-6 text-center space-y-2 border-2 border-rose-500/45 shadow-[0_0_28px_rgba(244,63,94,0.18)]">
        <div className="text-[11px] uppercase font-bold tracking-widest text-rose-300">
          💣 Beat the Fuse
        </div>
        <div className="text-4xl font-black text-amber-300 tracking-wide leading-tight">
          {view.prompt}
        </div>
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
        {view.lastWord && (
          <div className="inline-block rounded-full bg-slate-800 border border-slate-700 px-3 py-0.5 text-[11px] font-bold text-cyan-200">
            Last: &ldquo;{view.lastWord}&rdquo;
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className={`rounded-full border px-2.5 py-1 text-xs ${p.eliminated ? 'opacity-35 line-through' : p.id === active?.id ? 'border-rose-400 bg-slate-800' : 'border-slate-800 bg-slate-900/60'}`}>
            {p.emoji} {p.nickname} {'❤️'.repeat(p.lives)}
          </div>
        ))}
      </div>

      {isMyTurn && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!word.trim()) return; dispatch({ type: 'SUBMIT', word }); setWord(''); }}>
          <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Type fast & pass the bomb..." className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-rose-500 px-4 text-sm font-black text-white cursor-pointer">Pass</button>
        </form>
      )}

      {view.lastWord && view.lastPlayerId !== myPlayerId && !view.winnerId && (
        <button type="button" onClick={() => dispatch({ type: 'DISPUTE' })} className="rounded-xl border border-amber-400/50 bg-amber-500/15 py-2 text-xs font-bold text-amber-200 cursor-pointer">
          Dispute &ldquo;{view.lastWord}&rdquo;
        </button>
      )}
    </div>
  );
};

export const wordBombPlugin: GamePlugin<WordBombState, WordBombState, WordBombAction, WordBombConfig> = {
  id: 'word-bomb',
  name: 'Easy Word Bomb',
  tagline: '3 friendly modes: Easy Substring, NPAT Category Bomb & Atlas Bomb',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Easy Substring: type any common word containing the 2-letter chunk (Lenient Mode on by default).',
    'NPAT Category Bomb: match the category + starting letter before the fuse pops.',
    'Atlas Bomb: chain real places from the offline Atlas list.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '💣',
  accentColor: '#F43F5E',
  defaultConfig: DEFAULT_WB_CONFIG,
  createInitialState: createInitialWordBombState,
  reduce: (s, a, id) => reduceWordBomb(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: getWordBombBotMove,
  getAutoMove: () => ({ type: 'BOOM' }),
  renderBoard: WbBoard,
  renderSettings: WbSettings,
};

