import React, { useEffect, useRef, useState } from 'react';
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

const WbBoard: React.FC<GameBoardProps<WordBombState, WordBombAction>> = ({ view, myPlayerId, isHost, dispatch }) => {
  const [word, setWord] = useState('');
  const [remainingMs, setRemainingMs] = useState<number>(view.config.fuseSec * 1000);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const boomedSeqRef = useRef<number>(-1);
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const totalMs = Math.max(1000, view.config.fuseSec * 1000);

  // Smooth ticking bomb fuse countdown (and Host triggers BOOM when time runs out!)
  useEffect(() => {
    if (!view.fuseDeadline || view.winnerId) {
      setRemainingMs(0);
      return;
    }
    const deadline = view.fuseDeadline;
    const seq = view.seq;
    const tick = () => {
      const rem = Math.max(0, deadline - Date.now());
      setRemainingMs(rem);
      if (rem <= 0 && isHost && boomedSeqRef.current !== seq && isMyTurn) {
        boomedSeqRef.current = seq;
        dispatch({ type: 'BOOM' });
      }
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [view.fuseDeadline, view.seq, view.winnerId, isHost, isMyTurn, dispatch]);

  // Also ensure Host explodes a timed-out remote guest (wait: only host triggers via forceSkip/timer, or direct? Only active player can BOOM in reducer, so we use a dedicated effect if host owns turn; remote players trigger their own BOOM when their fuse hits 0!)
  useEffect(() => {
    if (!view.fuseDeadline || view.winnerId || !isMyTurn) return;
    const deadline = view.fuseDeadline;
    const seq = view.seq;
    const msLeft = deadline - Date.now();
    if (msLeft <= 0) {
      if (boomedSeqRef.current !== seq) {
        boomedSeqRef.current = seq;
        dispatch({ type: 'BOOM' });
      }
      return;
    }
    const t = setTimeout(() => {
      if (boomedSeqRef.current !== seq) {
        boomedSeqRef.current = seq;
        dispatch({ type: 'BOOM' });
      }
    }, msLeft + 20);
    return () => clearTimeout(t);
  }, [view.fuseDeadline, view.seq, view.winnerId, isMyTurn, dispatch]);

  // Keep input focused automatically whenever it becomes my turn!
  useEffect(() => {
    if (isMyTurn) {
      const t = requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => cancelAnimationFrame(t);
    }
  }, [isMyTurn, view.seq]);

  const remainingSec = Math.ceil(remainingMs / 1000);
  const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const urgent = remainingMs > 0 && remainingMs <= 3000;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className={`relative glass-panel rounded-3xl p-5 text-center space-y-2.5 border-2 ${
          urgent ? 'border-rose-400/50' : 'border-rose-500/45'
        }`}
      >
        {urgent && (
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-0.5 rounded-3xl border-2 border-rose-400 animate-pulse"
          />
        )}
        <div className="flex items-center justify-between text-[11px] uppercase font-bold tracking-widest">
          <span className="text-rose-300">💣 Beat the Fuse</span>
          <span className={`font-mono text-base font-black ${urgent ? 'text-rose-300' : 'text-amber-300'}`}>
            {view.winnerId ? 'DONE' : `${remainingSec}s`}
          </span>
        </div>

        {/* Live Shrinking Fuse Bar */}
        <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
              backgroundColor: urgent ? '#FB7185' : pct > 50 ? '#34D399' : '#FBBF24',
            }}
          />
        </div>

        <div className="text-4xl font-black text-amber-300 tracking-wide leading-tight pt-1">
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

      {/* Always-mounted input so focus is NEVER dropped between turns */}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isMyTurn || !word.trim()) return;
          dispatch({ type: 'SUBMIT', word });
          setWord('');
          inputRef.current?.focus();
        }}
      >
        <input
          ref={inputRef}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={word}
          onChange={(e) => setWord(e.target.value)}
          disabled={Boolean(view.winnerId)}
          placeholder={
            isMyTurn
              ? 'Type fast & hit Enter...'
              : active
                ? `Waiting for ${active.nickname} (type ahead!)`
                : 'Match finished'
          }
          className={`flex-1 rounded-xl bg-slate-950 border px-3 py-2.5 text-sm text-white transition focus:outline-none ${
            isMyTurn
              ? 'border-rose-400/80 focus:border-cyan-400'
              : 'border-slate-800 opacity-75'
          }`}
        />
        <button
          type="submit"
          disabled={!isMyTurn || !word.trim()}
          className="rounded-xl bg-rose-500 hover:bg-rose-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 text-sm font-black text-white cursor-pointer disabled:cursor-not-allowed transition"
        >
          Pass
        </button>
      </form>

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

