import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SKULL_CONFIG,
  createInitialSkullState,
  formatSkullLog,
  getSkullBotMove,
  getSkullCurrentTurnPlayerId,
  projectSkullForPlayer,
  reduceSkull,
  type SkullAction,
  type SkullConfig,
  type SkullPublicView,
  type SkullState,
} from './logic';

const SkullSettings: React.FC<GameSettingsProps<SkullConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300 font-semibold">Rounds to Win</span>
    <div className="flex gap-1">
      {([2, 3] as const).map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ pointsToWin: n })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.pointsToWin === n
              ? 'border-rose-400 bg-rose-500/20 text-rose-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          First to {n}
        </button>
      ))}
    </div>
  </div>
);

const SkullBoard: React.FC<GameBoardProps<SkullPublicView, SkullAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [bidValue, setBidValue] = useState<number>(view.highestBid + 1);
  const me = view.players.find((p) => p.id === myPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId;
  const needPlaceFirst = view.phase === 'place-first' && me?.isAlive && me.stackCount === 0;
  const canPlaceMore = view.phase === 'place-or-bid' && isMyTurn && view.myHand.length > 0;
  const canBid = (view.phase === 'place-or-bid' || view.phase === 'bidding') && isMyTurn && view.totalPlaced > view.highestBid;
  const isChallenger = view.phase === 'flipping' && view.highestBidderId === myPlayerId;
  const mustFlipOwn = isChallenger && view.myStack.some((d) => !d.revealed);

  const effectiveBid = Math.max(view.highestBid + 1, Math.min(view.totalPlaced, bidValue));

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
      {/* BIG Priority Bid / Round Status */}
      <div className="glass-panel rounded-3xl p-3 flex items-center justify-between gap-3 border border-amber-400/35">
        <div className="text-left">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Round {view.round} · First to 2 pts
          </div>
          <div className="text-xs font-semibold text-rose-200">{view.lastBanner}</div>
        </div>
        <div className="text-center rounded-2xl bg-amber-500/15 border border-amber-400/60 px-3 py-1.5 shrink-0">
          <div className="text-[9px] uppercase font-bold tracking-wider text-amber-300 leading-none">
            {view.phase === 'flipping' ? 'Flipped' : 'Bid'}
          </div>
          <div className="text-2xl font-black font-mono text-white leading-tight">
            {view.phase === 'flipping'
              ? `${view.flippedRoses}/${view.highestBid}`
              : view.highestBid > 0
                ? `${view.highestBid}/${view.totalPlaced}`
                : `${view.totalPlaced}`}
          </div>
        </div>
      </div>

      {/* Players / Coaster Mats */}
      <div className="grid grid-cols-2 gap-2">
        {view.players.map((p) => {
          const isTurn = view.currentTurnPlayerId === p.id;
          const unrevealedCount = p.stackCount - p.revealedDiscs.length;
          const canFlipThis =
            isChallenger &&
            p.isAlive &&
            unrevealedCount > 0 &&
            (mustFlipOwn ? p.id === myPlayerId : true);

          return (
            <button
              key={p.id}
              type="button"
              disabled={!canFlipThis}
              onClick={() => dispatch({ type: 'FLIP_PLAYER', targetPlayerId: p.id })}
              className={`rounded-2xl border p-3 text-left transition ${
                !p.isAlive
                  ? 'border-slate-800 bg-slate-950/50 opacity-45'
                  : canFlipThis
                    ? 'border-amber-400 bg-amber-500/15 hover:bg-amber-500/25 cursor-pointer ring-1 ring-amber-400/50'
                    : isTurn
                      ? 'bg-slate-800/90'
                      : 'border-slate-800 bg-slate-900/60'
              }`}
              style={isTurn && p.isAlive && !canFlipThis ? { borderColor: p.color } : undefined}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold truncate" style={{ color: p.color }}>
                  {p.emoji} {p.nickname}
                </span>
                <span className="text-[11px] font-bold text-rose-300">
                  {'🌹'.repeat(p.points)}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1 font-mono">
                {p.isAlive ? `${p.totalDiscs} discs · ${p.stackCount} on mat` : 'ELIMINATED'}
              </div>
              <div className="flex flex-wrap gap-1 mt-2 min-h-[24px]">
                {Array.from({ length: unrevealedCount }).map((_, i) => (
                  <span
                    key={`u_${i}`}
                    className="h-6 w-6 rounded-full border border-slate-600 bg-slate-800 flex items-center justify-center text-[10px]"
                  >
                    ?
                  </span>
                ))}
                {p.revealedDiscs.map((d) => (
                  <span
                    key={d.id}
                    className="h-6 w-6 rounded-full border flex items-center justify-center text-xs"
                    style={{
                      borderColor: d.kind === 'rose' ? '#34D399' : '#FB7185',
                      backgroundColor: d.kind === 'rose' ? 'rgba(16,185,129,0.2)' : 'rgba(244,63,94,0.25)',
                    }}
                  >
                    {d.kind === 'rose' ? '🌹' : '💀'}
                  </span>
                ))}
              </div>
              {canFlipThis && (
                <div className="mt-1.5 text-[10px] font-black uppercase text-amber-300">
                  Tap to flip!
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Place Coaster Controls */}
      {(needPlaceFirst || canPlaceMore) && (
        <div className="glass-panel rounded-2xl p-3 space-y-2">
          <div className="text-xs font-bold text-center text-slate-200">
            {needPlaceFirst ? 'Place your opening coaster face-down:' : 'Place a coaster face-down:'}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!view.myHand.includes('rose')}
              onClick={() => dispatch({ type: 'PLACE_DISC', kind: 'rose' })}
              className="flex-1 rounded-xl border border-emerald-400/60 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-35 py-3 text-sm font-black text-emerald-200 cursor-pointer"
            >
              🌹 Rose ({view.myHand.filter((c) => c === 'rose').length})
            </button>
            <button
              type="button"
              disabled={!view.myHand.includes('skull')}
              onClick={() => dispatch({ type: 'PLACE_DISC', kind: 'skull' })}
              className="flex-1 rounded-xl border border-rose-400/60 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-35 py-3 text-sm font-black text-rose-200 cursor-pointer"
            >
              💀 Skull ({view.myHand.filter((c) => c === 'skull').length})
            </button>
          </div>
        </div>
      )}

      {/* Bid / Pass Controls */}
      {canBid && (
        <div className="glass-panel rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-amber-200">Bid Roses to flip:</span>
            <span className="font-mono font-black text-lg text-white">{effectiveBid}</span>
          </div>
          <input
            type="range"
            min={view.highestBid + 1}
            max={view.totalPlaced}
            value={effectiveBid}
            onChange={(e) => setBidValue(Number(e.target.value))}
            className="w-full accent-amber-400"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => dispatch({ type: 'BID', amount: effectiveBid })}
              className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
            >
              Bid {effectiveBid}
            </button>
            {view.phase === 'bidding' && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'PASS_BID' })}
                className="flex-1 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Pass
              </button>
            )}
          </div>
        </div>
      )}

      {/* Round Over Next Button */}
      {view.phase === 'round-over' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          Start Next Round
        </button>
      )}
    </div>
  );
};

export const skullAndRosesPlugin: GamePlugin<
  SkullState,
  SkullPublicView,
  SkullAction,
  SkullConfig
> = {
  id: 'skull-and-roses',
  name: 'Skull & Roses',
  tagline: 'Pure bluffing duel — hide your Skull, bid Roses & flip!',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Each player holds 3 Roses and 1 Skull. Everyone starts by placing 1 coaster face-down.',
    'On your turn, place another coaster OR bid how many Roses you can safely flip.',
    'Highest bidder must flip all of their own coasters first, then others until hitting the bid.',
    'Flip a Skull and lose 1 random disc permanently! First to 2 (or 3) rounds wins.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🌹',
  accentColor: '#FB7185',
  defaultConfig: DEFAULT_SKULL_CONFIG,
  createInitialState: (players, config) => createInitialSkullState(players, config),
  reduce: (s, a, id) => reduceSkull(s, a, id),
  projectForPlayer: projectSkullForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: getSkullCurrentTurnPlayerId,
  getBotMove: getSkullBotMove,
  getAutoMove: getSkullBotMove,
  getRankings: (s) =>
    [...s.players]
      .sort((a, b) => b.points - a.points || Number(b.isAlive) - Number(a.isAlive))
      .map((p) => p.id),
  describeAction: (_prev, action, next) => {
    switch (action.type) {
      case 'PLACE_DISC':
        return { verb: 'placed a coaster face-down', tone: 'neutral' };
      case 'BID':
        return { verb: `bid ${action.amount} Rose${action.amount === 1 ? '' : 's'}`, tone: 'special' };
      case 'PASS_BID':
        return { verb: 'passed bidding', tone: 'neutral' };
      case 'FLIP_PLAYER': {
        const target = next.players.find((p) => p.id === action.targetPlayerId)?.nickname ?? 'a disc';
        if (next.lastBanner.toLowerCase().includes('skull')) {
          return { verb: `flipped a SKULL on ${target}!`, tone: 'danger' };
        }
        return { verb: `flipped a Rose on ${target}`, tone: 'good' };
      }
      case 'NEXT_ROUND':
        return { verb: `started round ${next.round}`, tone: 'neutral' };
      default:
        return null;
    }
  },
  formatLog: (events) => formatSkullLog(events),
  renderBoard: SkullBoard,
  renderSettings: SkullSettings,
};

