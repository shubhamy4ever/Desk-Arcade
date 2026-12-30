import React from 'react';
import { CardBack, CardFace } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialTeenPattiState,
  projectTeenPatti,
  reduceTeenPatti,
  type TeenPattiAction,
  type TeenPattiPublicView,
  type TeenPattiState,
} from './logic';

const TeenPattiBoard: React.FC<GameBoardProps<TeenPattiPublicView, TeenPattiAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const me = view.players.find((p) => p.id === myPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs flex flex-col items-center ${
              p.packed
                ? 'opacity-40 border-slate-800 bg-slate-900/40'
                : p.id === view.currentTurnPlayerId
                  ? 'border-amber-400/70 bg-slate-800'
                  : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <span className="font-bold">{p.emoji} {p.nickname}</span>
            <span className="text-[10px] font-mono text-amber-300">
              {p.packed ? 'PACKED' : `${p.chips}c · ${p.seen ? 'Seen' : 'Blind'}`}
            </span>
            {p.revealedHand && (
              <div className="flex gap-1 mt-1">
                {p.revealedHand.map((c) => (
                  <CardFace key={c.id} card={c} size="xs" />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-3xl p-4 w-full flex flex-col items-center gap-3">
        <div className="text-center">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Virtual Chips Only · Pot
          </div>
          <div className="text-3xl font-black text-amber-300">{view.pot}</div>
        </div>

        {view.lastBanner && (
          <div className="text-xs text-slate-200 bg-slate-900/80 border border-slate-700 rounded-full px-3 py-1">
            {view.lastBanner}
          </div>
        )}

        <div className="flex gap-2 py-1">
          {view.myHand ? (
            view.myHand.map((c) => <CardFace key={c.id} card={c} size="md" />)
          ) : (
            <>
              <CardBack size="md" />
              <CardBack size="md" />
              <CardBack size="md" />
            </>
          )}
        </div>

        {me && !me.seen && !me.packed && !view.winnerId && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'SEE' })}
            className="rounded-xl border border-cyan-400/60 bg-cyan-500/15 hover:bg-cyan-500/25 px-4 py-1.5 text-xs font-bold text-cyan-200 cursor-pointer"
          >
            See My Cards
          </button>
        )}

        {isMyTurn && (
          <div className="flex flex-wrap justify-center gap-2 w-full">
            <button
              type="button"
              onClick={() => dispatch({ type: 'CHAAL' })}
              className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
            >
              Chaal ({me?.seen ? view.currentStake * 2 : view.currentStake})
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'CHAAL', raise: true })}
              className="flex-1 rounded-xl bg-cyan-400 hover:bg-cyan-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
            >
              Raise (2×)
            </button>
            {view.canShow && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'SHOW' })}
                className="flex-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
              >
                Show
              </button>
            )}
            <button
              type="button"
              onClick={() => dispatch({ type: 'PACK' })}
              className="rounded-xl border border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/25 py-2.5 px-4 text-xs font-bold text-rose-200 cursor-pointer"
            >
              Pack
            </button>
          </div>
        )}

        {!isMyTurn && active && (
          <div className="text-xs font-semibold text-slate-400">
            Waiting for {active.nickname}...
          </div>
        )}
      </div>
    </div>
  );
};

export const teenPattiPlugin: GamePlugin<
  TeenPattiState,
  TeenPattiPublicView,
  TeenPattiAction,
  Record<string, never>
> = {
  id: 'teen-patti',
  name: 'Teen Patti (Virtual)',
  tagline: 'Classic 3-card Blind/Seen bluffing — virtual chips only, zero real money',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Virtual chips only — zero real money.',
    'Play Blind or tap See My Cards. Chaal (call/raise), Pack (fold), or Show when 2 remain.',
    'Trail > Pure Sequence > Sequence > Color > Pair > High Card.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '💰',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialTeenPattiState(players),
  reduce: (s, a, id) => reduceTeenPatti(s, a, id),
  projectForPlayer: projectTeenPatti,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.winnerId) return null;
    const alive = s.players.filter((x) => !x.packed).length;
    if (alive === 2 && Math.random() < 0.35) return { type: 'SHOW' };
    return Math.random() < 0.2 ? { type: 'PACK' } : { type: 'CHAAL' };
  },
  getAutoMove: () => ({ type: 'PACK' }),
  renderBoard: TeenPattiBoard,
};

