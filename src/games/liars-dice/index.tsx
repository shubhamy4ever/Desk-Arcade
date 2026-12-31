import React, { useEffect, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_LD_CONFIG,
  createInitialLdState,
  formatLdLog,
  getLdBotMove,
  projectLdForPlayer,
  reduceLd,
  type LdAction,
  type LdConfig,
  type LdPublicView,
  type LdState,
} from './logic';

const LdSettings: React.FC<GameSettingsProps<LdConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Starting Dice</span>
      <div className="flex gap-1">
        {([3, 5, 6] as const).map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, startingDice: n })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.startingDice === n
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Wild 1s</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, wildOnes: !config.wildOnes })}
        className={`rounded-lg border px-3 py-1 font-bold cursor-pointer ${
          config.wildOnes
            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
            : 'border-slate-700 text-slate-400'
        }`}
      >
        {config.wildOnes ? 'ON' : 'OFF'}
      </button>
    </div>
  </div>
);

const DIE_EMOJI: Record<number, string> = { 1: '⚀', 2: '⚁', 3: '⚂', 4: '⚃', 5: '⚄', 6: '⚅' };

const LdBoard: React.FC<GameBoardProps<LdPublicView, LdAction>> = ({ view, myPlayerId, isHost, dispatch }) => {
  const isMyTurn = view.phase === 'bidding' && view.currentTurnPlayerId === myPlayerId;
  const minQty = view.currentBid ? view.currentBid.quantity : 1;
  const [qty, setQty] = useState(minQty);
  const [face, setFace] = useState<2 | 3 | 4 | 5 | 6>(view.currentBid?.face ?? 4);

  useEffect(() => {
    if (view.currentBid) {
      setQty((prev) => Math.max(prev, view.currentBid!.quantity));
    } else {
      setQty(1);
    }
  }, [view.currentBid]);

  // Space shortcut to call LIAR!
  useEffect(() => {
    if (!isMyTurn || !view.currentBid) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'LIAR' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMyTurn, view.currentBid, dispatch]);

  const effectiveQty = Math.max(minQty, Math.min(view.totalDice, qty));

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      {/* BIG Current Bid Hero Banner */}
      <div className="glass-panel rounded-3xl p-4 text-center border-2 border-amber-400/45 space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
          Round {view.round} · {view.totalDice} Dice on Table · 1s are Wild
        </div>
        {view.currentBid ? (
          <div className="text-4xl font-black text-white font-mono flex items-center justify-center gap-2">
            <span>{view.currentBid.quantity}×</span>
            <span className="text-5xl leading-none">{DIE_EMOJI[view.currentBid.face]}</span>
            <span className="text-amber-300">({view.currentBid.face}s)</span>
          </div>
        ) : (
          <div className="text-xl font-black text-slate-300">Place the Opening Bid!</div>
        )}
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
      </div>

      {/* Cups */}
      <div className="grid grid-cols-2 gap-2">
        {view.players.map((p) => {
          const revealed = view.lastReveal?.allDice[p.id];
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-2.5 text-xs ${
                p.diceCount === 0 && !revealed
                  ? 'opacity-40 line-through border-slate-800 bg-slate-950/60'
                  : view.currentTurnPlayerId === p.id
                    ? 'bg-slate-800/90'
                    : 'border-slate-800 bg-slate-900/60'
              }`}
              style={view.currentTurnPlayerId === p.id ? { borderColor: p.color } : undefined}
            >
              <div className="font-bold truncate" style={{ color: p.color }}>{p.emoji} {p.nickname}</div>
              <div className="text-lg tracking-wider mt-0.5">
                {revealed
                  ? revealed.map((d, i) => (
                      <span key={i} className={d === view.lastReveal?.bid.face || d === 1 ? 'text-amber-300' : 'text-slate-500'}>
                        {DIE_EMOJI[d]}
                      </span>
                    ))
                  : '🎲'.repeat(p.diceCount)}
              </div>
            </div>
          );
        })}
      </div>

      {/* My Secret Dice Cup */}
      {view.myDice.length > 0 && view.phase === 'bidding' && (
        <div className="glass-panel rounded-2xl p-3 text-center space-y-1 border border-cyan-500/35">
          <div className="text-[10px] uppercase font-bold tracking-widest text-cyan-300">Your Secret Cup</div>
          <div className="text-4xl tracking-widest text-white">
            {view.myDice.map((d, i) => (
              <span key={i} className={d === 1 ? 'text-amber-300' : ''}>{DIE_EMOJI[d]}</span>
            ))}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">({view.myDice.join(', ')})</div>
        </div>
      )}

      {/* Bid / LIAR Controls */}
      {isMyTurn && (
        <div className="glass-panel rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300">Quantity:</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setQty(Math.max(minQty, effectiveQty - 1))} className="h-8 w-8 rounded-lg bg-slate-800 font-black cursor-pointer">−</button>
              <span className="font-mono font-black text-xl text-white w-8 text-center">{effectiveQty}</span>
              <button type="button" onClick={() => setQty(Math.min(view.totalDice, effectiveQty + 1))} className="h-8 w-8 rounded-lg bg-slate-800 font-black cursor-pointer">+</button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {([2, 3, 4, 5, 6] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFace(f)}
                className={`rounded-xl border py-2 text-2xl transition cursor-pointer ${
                  face === f ? 'border-amber-400 bg-amber-500/25' : 'border-slate-800 bg-slate-900'
                }`}
              >
                {DIE_EMOJI[f]}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => dispatch({ type: 'BID', quantity: effectiveQty, face })}
              className="flex-1 rounded-xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              Bid {effectiveQty}× {DIE_EMOJI[face]}
            </button>
            {view.currentBid && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'LIAR' })}
                className="flex-1 rounded-xl bg-rose-500 hover:bg-rose-400 py-3 text-sm font-black text-white cursor-pointer"
              >
                🚨 LIAR! <kbd className="hidden sm:inline-block ml-1 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
              </button>
            )}
          </div>
        </div>
      )}

      {view.phase === 'reveal' && isHost && (
        <button type="button" onClick={() => dispatch({ type: 'NEXT_ROUND' })} className="w-full rounded-2xl bg-cyan-400 py-3 text-sm font-black text-slate-950 cursor-pointer">
          Roll Next Round
        </button>
      )}
    </div>
  );
};

export const liarsDicePlugin: GamePlugin<LdState, LdPublicView, LdAction, LdConfig> = {
  id: 'liars-dice',
  name: "Liar's Dice",
  tagline: 'Secret dice cups, wild 1s toggle & dramatic LIAR! reveals',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Every player secretly rolls starting dice (3/5/6). Wild 1s can be toggled ON/OFF.',
    'Take turns raising the bid (quantity or face value) or calling LIAR!',
    'Everyone lifts their cup — whoever was wrong loses 1 die! Last with dice wins.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🎲',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_LD_CONFIG,
  createInitialState: (players, config) => createInitialLdState(players, config),
  reduce: (s, a, id) => reduceLd(s, a, id),
  projectForPlayer: projectLdForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'bidding' ? s.players[s.currentTurnIndex]?.id ?? null : null,
  getBotMove: getLdBotMove,
  getAutoMove: getLdBotMove,
  getRankings: (s) =>
    [...s.players].sort((a, b) => b.dice.length - a.dice.length).map((p) => p.id),
  describeAction: (_prev, action, next) => {
    if (action.type === 'BID') {
      return { verb: `bid ${action.quantity}× ${action.face}s`, tone: 'special' };
    }
    if (action.type === 'LIAR') {
      return { verb: 'called LIAR!', tone: 'danger' };
    }
    if (action.type === 'NEXT_ROUND') {
      return { verb: `started round ${next.round}`, tone: 'neutral' };
    }
    return null;
  },
  formatLog: (events) => formatLdLog(events),
  renderBoard: LdBoard,
  renderSettings: LdSettings,
};

