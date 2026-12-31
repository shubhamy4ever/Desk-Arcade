import React from 'react';
import { CardBack, CardFace } from '../../engines/cards/CardUI';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_TEEN_PATTI_CONFIG,
  createInitialTeenPattiState,
  getTeenPattiBotMove,
  projectTeenPatti,
  reduceTeenPatti,
  type TeenPattiAction,
  type TeenPattiConfig,
  type TeenPattiPublicView,
  type TeenPattiState,
} from './logic';

const TeenPattiSettings: React.FC<GameSettingsProps<TeenPattiConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Boot Ante</span>
      <div className="flex gap-1">
        {([10, 20, 50] as const).map((b) => (
          <button
            key={b}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, bootAnte: b })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.bootAnte === b
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {b}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Starting Chips</span>
      <div className="flex gap-1">
        {([500, 1000, 2000] as const).map((c) => (
          <button
            key={c}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, startingChips: c })}
            className={`rounded-lg border px-2 py-1 font-bold cursor-pointer ${
              config.startingChips === c
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Side-Show Rule</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, sideShowEnabled: !config.sideShowEnabled })}
        className={`rounded-lg border px-3 py-1 font-bold cursor-pointer ${
          config.sideShowEnabled
            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
            : 'border-slate-700 text-slate-400'
        }`}
      >
        {config.sideShowEnabled ? 'ON' : 'OFF'}
      </button>
    </div>
  </div>
);

const TeenPattiBoard: React.FC<GameBoardProps<TeenPattiPublicView, TeenPattiAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const me = view.players.find((p) => p.id === myPlayerId);
  const pendingSS = view.pendingSideShow;
  const isRespondingSS = Boolean(pendingSS && pendingSS.targetId === myPlayerId && !view.winnerId);
  const ssRequester = pendingSS ? view.players.find((p) => p.id === pendingSS.requesterId) : undefined;
  const ssTarget = view.sideShowTargetId ? view.players.find((p) => p.id === view.sideShowTargetId) : undefined;
  const isMyTurn = !pendingSS && view.currentTurnPlayerId === myPlayerId && !view.winnerId;
  const chaalCost = Math.min(view.config.maxChaal, me?.seen ? view.currentStake * 2 : view.currentStake);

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
          <div className="text-xs text-center text-slate-200 bg-slate-900/80 border border-slate-700 rounded-2xl px-3 py-1.5">
            {view.lastBanner}
          </div>
        )}

        {/* Private Side-Show comparison result (visible ONLY to the 2 involved players) */}
        {view.mySideShowReveal && !view.winnerId && (
          <div className="w-full rounded-2xl border border-violet-400/40 bg-violet-500/10 p-2.5 text-center space-y-1.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-violet-200">
              Private Side-Show Result
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {Object.entries(view.mySideShowReveal.hands).map(([pid, hand]) => {
                const pl = view.players.find((x) => x.id === pid);
                const won = pid === view.mySideShowReveal!.winnerId;
                return (
                  <div key={pid} className="flex flex-col items-center gap-1">
                    <span className={`text-[10px] font-black ${won ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {pl?.nickname} {won ? '(Won)' : '(Packed)'}
                    </span>
                    <div className="flex gap-1">
                      {hand.map((c) => <CardFace key={c.id} card={c} size="xs" />)}
                    </div>
                  </div>
                );
              })}
            </div>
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
            👀 See My Cards
          </button>
        )}

        {/* Incoming Side-Show Request Prompt */}
        {isRespondingSS && (
          <div className="w-full rounded-2xl border-2 border-violet-400 bg-violet-500/20 p-3 text-center space-y-2">
            <div className="text-xs font-black text-white">
              🤝 {ssRequester?.nickname ?? 'Player'} asks for a Side-Show!
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'SIDE_SHOW_RESPOND', accept: true })}
                className="flex-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
              >
                Accept & Compare
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SIDE_SHOW_RESPOND', accept: false })}
                className="flex-1 rounded-xl border border-rose-400/60 bg-rose-500/20 hover:bg-rose-500/30 py-2.5 text-xs font-black text-rose-200 cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {isMyTurn && (
          <div className="w-full space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'CHAAL' })}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
              >
                Chaal ({chaalCost})
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'CHAAL', raise: true })}
                className="rounded-xl bg-cyan-400 hover:bg-cyan-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
              >
                Raise (2×)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {view.canShow ? (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'SHOW' })}
                  className="rounded-xl bg-emerald-400 hover:bg-emerald-300 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
                >
                  🏆 Show ({chaalCost})
                </button>
              ) : view.config.sideShowEnabled && view.aliveCount >= 3 ? (
                <button
                  type="button"
                  disabled={!view.canSideShow}
                  onClick={() => dispatch({ type: 'SIDE_SHOW_REQUEST' })}
                  title={
                    view.canSideShow
                      ? `Compare secretly with ${ssTarget?.nickname}`
                      : 'Both you & previous player must be Seen to request Side-Show'
                  }
                  className="rounded-xl bg-violet-400 hover:bg-violet-300 disabled:bg-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 py-2.5 px-3 text-xs font-black text-slate-950 cursor-pointer"
                >
                  🤝 Side-Show{ssTarget ? ` (${ssTarget.nickname})` : ''}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="rounded-xl border border-slate-700 bg-slate-800/60 py-2.5 px-3 text-[11px] font-bold text-slate-500"
                >
                  Show (at 2 left)
                </button>
              )}

              <button
                type="button"
                onClick={() => dispatch({ type: 'PACK' })}
                className="rounded-xl border border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/25 py-2.5 px-4 text-xs font-bold text-rose-200 cursor-pointer"
              >
                Pack (Fold)
              </button>
            </div>

            {!view.canShow && view.config.sideShowEnabled && view.aliveCount >= 3 && !view.canSideShow && (
              <div className="text-[10px] text-center text-slate-500">
                Side-Show unlocks when both you and the previous active player are Seen. Show unlocks at 2 players left.
              </div>
            )}
          </div>
        )}

        {!isMyTurn && !isRespondingSS && active && (
          <div className="text-xs font-semibold text-slate-400">
            {pendingSS
              ? `Waiting for ${active.nickname} to accept/decline Side-Show…`
              : `Waiting for ${active.nickname}…`}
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
  TeenPattiConfig
> = {
  id: 'teen-patti',
  name: 'Teen Patti (Virtual)',
  tagline: 'Classic 3-card Blind/Seen bluffing with Side-Show & Show — virtual chips only',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Virtual chips only — zero real money.',
    'Play Blind or tap See My Cards. Chaal (call/raise), Pack (fold), Side-Show (3+ left, both Seen), or Show (2 left).',
    'In Side-Show, losing hand packs privately; cards are only revealed to the 2 involved players.',
    'Trail > Pure Sequence > Sequence > Color > Pair > High Card.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '💰',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_TEEN_PATTI_CONFIG,
  createInitialState: (players, config) => createInitialTeenPattiState(players, config),
  reduce: (s, a, id) => reduceTeenPatti(s, a, id),
  projectForPlayer: projectTeenPatti,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId
      ? null
      : s.pendingSideShow
        ? s.pendingSideShow.targetId
        : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: getTeenPattiBotMove,
  getAutoMove: (s, id) =>
    s.pendingSideShow?.targetId === id
      ? { type: 'SIDE_SHOW_RESPOND', accept: false }
      : { type: 'PACK' },
  getRankings: (s) =>
    [...s.players]
      .sort((a, b) => Number(!a.packed) - Number(!b.packed) || b.chips - a.chips)
      .map((p) => p.id),
  describeAction: (_prev, action, next) => {
    switch (action.type) {
      case 'SEE':
        return { verb: 'looked at their cards (Seen)', tone: 'neutral' };
      case 'CHAAL':
        return { verb: action.raise ? 'raised the stake (2×)' : 'called Chaal', tone: action.raise ? 'special' : 'neutral' };
      case 'PACK':
        return { verb: 'packed (folded)', tone: 'danger' };
      case 'SIDE_SHOW_REQUEST':
        return { verb: 'requested a Side-Show!', tone: 'special' };
      case 'SIDE_SHOW_RESPOND':
        return {
          verb: action.accept ? 'accepted Side-Show!' : 'declined Side-Show',
          tone: action.accept ? 'special' : 'neutral',
        };
      case 'SHOW':
        return { verb: next.winnerId ? 'called SHOW — final reveal!' : 'called SHOW!', tone: 'good' };
      default:
        return null;
    }
  },
  renderBoard: TeenPattiBoard,
  renderSettings: TeenPattiSettings,
};
