import React from 'react';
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

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="w-full space-y-2">
        <div
          className={`glass-panel rounded-2xl px-3.5 py-2 text-center text-xs font-bold border ${
            isSlap
              ? 'border-rose-400 bg-rose-500/20 text-rose-100 animate-pulse'
              : 'border-slate-800 text-amber-200'
          }`}
        >
          {view.lastBanner}
        </div>

        {/* Chant Strip */}
        <div className="flex items-center justify-center gap-1">
          {CHANT_WORDS.map((w) => {
            const active = view.nextChantWord === w && view.phase === 'play';
            return (
              <span
                key={w}
                className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                  active
                    ? 'bg-cyan-400 text-slate-950 scale-105'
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

      {/* Center Pile Card */}
      <div
        className={`w-48 h-56 rounded-3xl border-2 flex flex-col items-center justify-center gap-2 transition ${
          isSlap
            ? 'border-rose-400 bg-rose-500/20 shadow-[0_0_40px_rgba(244,63,94,0.35)] scale-105'
            : 'border-slate-700 bg-slate-900/80'
        }`}
      >
        {topMeta ? (
          <>
            <span className="text-7xl leading-none">{topMeta.emoji}</span>
            <span className="text-xl font-black text-white">{topMeta.label}</span>
            {view.spokenWord && (
              <span className="text-[11px] font-mono uppercase text-slate-400">
                Said: &ldquo;{view.spokenWord}&rdquo;
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-5xl opacity-50">🃏</span>
            <span className="text-xs font-bold text-slate-400">Center Pile Empty</span>
          </>
        )}
        <span className="text-[11px] font-mono text-amber-300 font-bold">
          {view.centerPileCount} card(s)
        </span>
      </div>

      {/* Reflex Buttons */}
      <div className="w-full space-y-2">
        <button
          type="button"
          disabled={view.mySlapped || view.phase === 'finished'}
          onClick={() => dispatch({ type: 'SLAP' })}
          className={`w-full rounded-3xl py-5 text-xl font-black uppercase tracking-wider transition active:scale-[0.96] cursor-pointer disabled:opacity-45 ${
            isSlap
              ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_0_32px_rgba(244,63,94,0.5)]'
              : 'border-2 border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200'
          }`}
        >
          {view.mySlapped
            ? '✓ Slapped! Safe!'
            : isSlap && topMeta
              ? `👋 ${topMeta.action}`
              : '👋 SLAP!'}
        </button>

        {isMyFlip && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'FLIP' })}
            className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
          >
            Flip Card &amp; Say &ldquo;{view.nextChantWord.toUpperCase()}&rdquo;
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

