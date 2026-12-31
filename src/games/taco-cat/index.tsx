import React, { useEffect } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  CHANT_WORDS,
  TCG_META,
  createInitialTcgState,
  formatTcgLog,
  getTcgBotMove,
  projectTcgForPlayer,
  reduceTcg,
  type TcgAction,
  type TcgPublicView,
  type TcgState,
} from './logic';

const TcgBoard: React.FC<GameBoardProps<TcgPublicView, TcgAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const isMyFlip = view.phase === 'play' && view.currentTurnPlayerId === myPlayerId;
  const isSlap = view.phase === 'slap-window';
  const topMeta = view.topCard ? TCG_META[view.topCard] : null;
  const spokenMeta = view.spokenWord ? TCG_META[view.spokenWord] : null;

  // Keyboard shortcuts: Space = SLAP!, Enter / F = Flip Card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!view.mySlapped && view.phase !== 'finished') {
          dispatch({ type: 'SLAP' });
        }
      } else if ((e.code === 'Enter' || e.key.toLowerCase() === 'f') && isMyFlip) {
        e.preventDefault();
        dispatch({ type: 'FLIP' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch, view.mySlapped, view.phase, isMyFlip]);

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-2.5 w-full max-w-md mx-auto px-3 pb-4">
      <div className="w-full space-y-2">
        {/* BIG Priority Spoken Callout Banner */}
        <div
          className={`relative rounded-3xl border-2 px-4 py-2.5 text-center ${
            isSlap
              ? 'border-rose-400/60 bg-rose-500/25'
              : 'border-slate-800 bg-slate-900/80'
          }`}
        >
          {isSlap && (
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-0.5 rounded-3xl border-2 border-rose-400 animate-pulse"
            />
          )}
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {isSlap
              ? '🚨 Reflex Call — Hit Space or Tap!'
              : view.spokenWord
                ? 'Current Word Said'
                : 'Waiting for First Flip'}
          </div>
          <div
            className="text-4xl sm:text-5xl font-black uppercase tracking-wide leading-tight"
            style={{
              color: isSlap ? '#FFF' : spokenMeta?.color || '#64748B',
            }}
          >
            {view.spokenWord ? `${view.spokenWord}!` : '—'}
          </div>
          {isSlap && topMeta && (
            <div className="text-xs font-black uppercase tracking-wider text-amber-200 mt-0.5">
              {topMeta.emoji} {topMeta.label} → {topMeta.action}
            </div>
          )}
        </div>

        {/* Chant Sequence Strip — highlights the CURRENT spoken word, not the next one */}
        <div className="flex items-center justify-center gap-1">
          {CHANT_WORDS.map((w) => {
            const isCurrent = view.spokenWord === w;
            return (
              <span
                key={w}
                className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase transition ${
                  isCurrent
                    ? 'bg-cyan-400 text-slate-950 scale-110 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                    : 'bg-slate-900/70 text-slate-500 border border-slate-800'
                }`}
              >
                {w}
              </span>
            );
          })}
        </div>

        {/* Player Deck Counts */}
        <div className="flex flex-wrap justify-center gap-1.5">
          {view.players.map((p) => {
            const active = view.currentTurnPlayerId === p.id;
            const slapped = view.slapOrder.includes(p.id);
            return (
              <div
                key={p.id}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                  slapped
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                    : active
                      ? 'bg-slate-800'
                      : 'border-slate-800 bg-slate-900/60'
                }`}
                style={active && !slapped ? { borderColor: p.color, color: p.color } : undefined}
              >
                {p.emoji} {p.nickname}: <span className="font-mono font-bold text-white">{p.cardCount}</span>
                {slapped ? ' ✓' : ''}
              </div>
            );
          })}
        </div>
      </div>

      {/* GIANT Center Pile Card */}
      <div
        key={`tcg_card_${view.centerPileCount}_${view.topCard ?? 'empty'}`}
        className={`w-56 h-60 rounded-3xl border-2 flex flex-col items-center justify-center gap-1.5 transition-transform duration-150 animate-pop-in ${
          isSlap
            ? 'border-rose-400 bg-rose-500/20 shadow-[0_0_46px_rgba(244,63,94,0.45)] scale-105'
            : 'border-slate-700 bg-slate-900/90'
        }`}
      >
        {topMeta ? (
          <>
            <span className="text-8xl leading-none">{topMeta.emoji}</span>
            <span className="text-2xl font-black uppercase text-white tracking-wide">
              {topMeta.label}
            </span>
          </>
        ) : (
          <>
            <span className="text-5xl opacity-50">🃏</span>
            <span className="text-xs font-bold text-slate-400">Center Pile Empty</span>
          </>
        )}
        <span className="text-[11px] font-mono text-amber-300 font-bold">
          {view.centerPileCount} card(s) in pile
        </span>
      </div>

      {/* Reflex Buttons with Keyboard Hints */}
      <div className="w-full space-y-2">
        <button
          type="button"
          disabled={view.mySlapped || view.phase === 'finished'}
          onClick={() => dispatch({ type: 'SLAP' })}
          className={`w-full rounded-3xl py-5 px-4 flex items-center justify-center gap-2 text-xl font-black uppercase tracking-wider transition active:scale-[0.96] cursor-pointer disabled:opacity-45 ${
            isSlap
              ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_0_36px_rgba(244,63,94,0.55)]'
              : 'border-2 border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200'
          }`}
        >
          <span>
            {view.mySlapped
              ? '✓ Slapped! Safe!'
              : isSlap && topMeta
                ? `👋 ${topMeta.action}`
                : '👋 SLAP!'}
          </span>
          {!view.mySlapped && view.phase !== 'finished' && (
            <kbd className="hidden sm:inline-block rounded-md bg-black/35 border border-white/25 px-2 py-0.5 text-[10px] font-mono tracking-normal">
              SPACE
            </kbd>
          )}
        </button>

        {isMyFlip && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'FLIP' })}
            className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 px-4 flex items-center justify-center gap-2 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
          >
            <span>Flip Card &amp; Call &ldquo;{view.nextChantWord.toUpperCase()}&rdquo;</span>
            <kbd className="hidden sm:inline-block rounded-md bg-slate-950/20 border border-slate-950/30 px-1.5 py-0.5 text-[10px] font-mono">
              ENTER
            </kbd>
          </button>
        )}
      </div>
    </div>
  );
};

export const tacoCatPlugin: GamePlugin<
  TcgState,
  TcgPublicView,
  TcgAction,
  Record<string, never>
> = {
  id: 'taco-cat',
  name: 'Taco Cat Goat Cheese Pizza',
  tagline: 'Fast reflex slap race — match the chant & don’t be last!',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'Take turns flipping a card while chanting: Taco → Cat → Goat → Cheese → Pizza.',
    'When the card matches the spoken word (or a Gorilla/Groundhog/Narwhal appears), everyone slaps!',
    'The slowest player (or anyone who flinches early) takes the whole center pile.',
    'First player to empty their deck wins!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🌮',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialTcgState(players),
  reduce: (s, a, id) => reduceTcg(s, a, id),
  projectForPlayer: projectTcgForPlayer,
  getWinnerId: (s) => s.winnerId,
  getBotMove: getTcgBotMove,
  getAutoMove: getTcgBotMove,
  formatLog: (events) => formatTcgLog(events),
  renderBoard: TcgBoard,
};

