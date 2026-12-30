import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  cardLabel,
  createInitialGopsState,
  formatGopsLog,
  getGopsBotMove,
  projectGopsForPlayer,
  reduceGops,
  type GopsAction,
  type GopsPublicView,
  type GopsState,
} from './logic';

const GopsBoard: React.FC<GameBoardProps<GopsPublicView, GopsAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const locked = view.myBid !== null;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
      {/* BIG Hero Prize Card */}
      <div className="glass-panel rounded-3xl p-4 flex items-center justify-between gap-4 border-2 border-amber-400/45">
        <div className="space-y-1 text-left min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
            Round {view.round}/13 · {view.remainingPrizes} left
          </div>
          <div className="text-lg font-black text-white">
            Pot: <span className="text-amber-300 font-mono">{view.potTotal} pts</span>
          </div>
          <div className="text-xs text-slate-300 leading-snug">{view.lastBanner}</div>
        </div>
        {view.currentPrize !== null && (
          <div
            key={`prize_${view.round}_${view.currentPrize}`}
            className="w-20 h-28 rounded-2xl bg-[#F8FAFC] border-4 border-rose-500 shadow-2xl flex flex-col items-center justify-center shrink-0 animate-pop-in"
          >
            <span className="text-xs font-black text-rose-600">♦</span>
            <span className="text-4xl font-black text-rose-600 leading-none">
              {cardLabel(view.currentPrize)}
            </span>
            <span className="text-[10px] font-bold text-slate-500 mt-1">
              {view.currentPrize} pts
            </span>
          </div>
        )}
      </div>

      {/* Last Reveal */}
      {view.lastReveal && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-2.5 space-y-1.5 text-center animate-pop-in">
          <div className="text-[11px] font-bold text-cyan-200">{view.lastReveal.banner}</div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {view.players.map((p) => (
              <span
                key={p.id}
                className={`rounded-lg border px-2 py-0.5 text-xs font-mono font-bold ${
                  view.lastReveal!.winnerId === p.id
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300'
                }`}
              >
                {p.emoji} {p.nickname}: {cardLabel(view.lastReveal!.bids[p.id] ?? 0)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Score Strip */}
      <div className="grid grid-cols-2 gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-2xl border px-3 py-2 flex items-center justify-between text-xs ${
              p.hasBid ? 'border-emerald-400/50 bg-emerald-500/10' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span className="font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname} {p.hasBid ? '✓' : ''}
            </span>
            <span className="font-mono font-black text-white">{p.score} pts</span>
          </div>
        ))}
      </div>

      {/* My Secret Bid Hand */}
      {!view.winnerId && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 font-bold uppercase tracking-wider">
            <span>{locked ? `Locked Bid: ${cardLabel(view.myBid!)} — waiting...` : 'Pick Your Secret Bid Card'}</span>
            <span>{view.myHand.length} left</span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
            {view.myHand.map((val) => {
              const selected = view.myBid === val;
              return (
                <button
                  key={val}
                  type="button"
                  disabled={locked || view.players.find((p) => p.id === myPlayerId)?.hasBid}
                  onClick={() => dispatch({ type: 'BID', card: val })}
                  className={`h-14 rounded-xl border-2 font-black text-lg transition flex flex-col items-center justify-center ${
                    selected
                      ? 'bg-cyan-400 text-slate-950 border-white scale-105'
                      : locked
                        ? 'bg-slate-900/50 border-slate-800 text-slate-500 opacity-45'
                        : 'bg-[#F8FAFC] border-slate-300 text-slate-900 hover:border-cyan-400 hover:-translate-y-1 cursor-pointer active:scale-95'
                  }`}
                >
                  <span className="leading-none">{cardLabel(val)}</span>
                  <span className="text-[9px] opacity-60">♠</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const gopsPlugin: GamePlugin<GopsState, GopsPublicView, GopsAction, Record<string, never>> = {
  id: 'gops',
  name: 'GOPS (Pure Strategy)',
  tagline: 'Classic blind-bid card duel for ♦A–K prize cards (ties stack pot!)',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Every round flips a ♦ Diamond Prize card worth 1 (A) to 13 (K) points.',
    'Everyone simultaneously bids 1 card secretly from their A–K hand.',
    'Highest unique bid wins the prize! Ties carry the entire pot to the next round.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '♠️',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialGopsState(players),
  reduce: (s, a, id) => reduceGops(s, a, id),
  projectForPlayer: projectGopsForPlayer,
  getWinnerId: (s) => s.winnerId,
  getBotMove: getGopsBotMove,
  getAutoMove: getGopsBotMove,
  formatLog: (events) => formatGopsLog(events),
  renderBoard: GopsBoard,
};

