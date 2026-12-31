import React, { useMemo, useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  COUP_META,
  createInitialCoupState,
  formatCoupLog,
  getCoupBotMove,
  getCoupCurrentTurnPlayerId,
  projectCoupForPlayer,
  reduceCoup,
  type CoupAction,
  type CoupActionKind,
  type CoupPublicView,
  type CoupRole,
  type CoupState,
} from './logic';

const BLOCK_MAP: Partial<Record<CoupActionKind, CoupRole[]>> = {
  'foreign-aid': ['duke'],
  assassinate: ['contessa'],
  steal: ['captain', 'ambassador'],
};

const CoupBoard: React.FC<GameBoardProps<CoupPublicView, CoupAction>> = ({ view, myPlayerId, dispatch }) => {
  const [pendingTargetAction, setPendingTargetAction] = useState<CoupActionKind | null>(null);
  const me = view.players.find((p) => p.id === myPlayerId);
  const isMyTurn = view.phase === 'turn' && view.currentTurnPlayerId === myPlayerId;
  const targets = useMemo(() => view.players.filter((p) => p.id !== myPlayerId && p.aliveCount > 0), [view.players, myPlayerId]);

  const p = view.pending;
  const canRespond =
    view.phase === 'response' &&
    p &&
    (me?.aliveCount ?? 0) > 0 &&
    !p.passedIds.includes(myPlayerId) &&
    p.actorId !== myPlayerId &&
    p.blockerId !== myPlayerId;

  const canBlock =
    canRespond &&
    p!.stage === 'action-response' &&
    Boolean(BLOCK_MAP[p!.kind]) &&
    (p!.kind === 'foreign-aid' || p!.targetId === myPlayerId);

  const act = (kind: CoupActionKind) => {
    if (kind === 'coup' || kind === 'assassinate' || kind === 'steal') {
      if (targets.length === 1) {
        dispatch({ type: 'ACT', kind, targetPlayerId: targets[0].id });
      } else {
        setPendingTargetAction(kind);
      }
      return;
    }
    dispatch({ type: 'ACT', kind });
  };

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl px-3.5 py-2.5 text-center text-xs font-bold text-amber-200 border border-amber-500/30">
        {view.lastBanner}
      </div>

      {/* Players */}
      <div className="grid grid-cols-2 gap-2">
        {view.players.map((pl) => {
          const active = view.currentTurnPlayerId === pl.id;
          return (
            <div
              key={pl.id}
              className={`rounded-2xl border p-2.5 text-xs ${
                pl.aliveCount === 0
                  ? 'border-slate-800 bg-slate-950/50 opacity-40 line-through'
                  : active
                    ? 'bg-slate-800/90'
                    : 'border-slate-800 bg-slate-900/60'
              }`}
              style={active && pl.aliveCount > 0 ? { borderColor: pl.color } : undefined}
            >
              <div className="flex items-center justify-between font-bold">
                <span className="truncate" style={{ color: pl.color }}>{pl.emoji} {pl.nickname}</span>
                <span className="font-mono text-amber-300">🪙{pl.coins}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {pl.aliveCount} hidden · {pl.revealedRoles.map((r) => COUP_META[r].emoji).join(' ') || 'none lost'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Response Prompt */}
      {canRespond && p && (
        <div className="rounded-3xl border-2 border-rose-400 bg-rose-500/15 p-3.5 space-y-2 text-center">
          <div className="text-sm font-black text-white">
            {p.stage === 'block-response'
              ? `Block Claim: ${COUP_META[p.blockerRole!].emoji} ${COUP_META[p.blockerRole!].label}`
              : `Action: ${p.label}${p.claimedRole ? ` (${COUP_META[p.claimedRole].label})` : ''}`}
          </div>
          <div className="flex flex-wrap gap-1.5 justify-center">
            <button type="button" onClick={() => dispatch({ type: 'ALLOW' })} className="rounded-xl bg-slate-800 border border-slate-600 px-3 py-2 text-xs font-bold text-slate-100 cursor-pointer">
              Allow
            </button>
            {(p.claimedRole || p.stage === 'block-response') && (
              <button type="button" onClick={() => dispatch({ type: 'CHALLENGE' })} className="rounded-xl bg-rose-500 hover:bg-rose-400 px-3 py-2 text-xs font-black text-white cursor-pointer">
                🚨 Challenge Bluff!
              </button>
            )}
            {canBlock &&
              (BLOCK_MAP[p.kind] ?? []).map((role) => (
                <button key={role} type="button" onClick={() => dispatch({ type: 'BLOCK', role })} className="rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 cursor-pointer">
                  Block ({COUP_META[role].label})
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Target Picker */}
      {pendingTargetAction && (
        <div className="glass-panel rounded-2xl p-3 space-y-2 border border-amber-400/60">
          <div className="flex justify-between text-xs font-bold text-amber-200">
            <span>Target for {pendingTargetAction.toUpperCase()}</span>
            <button type="button" onClick={() => setPendingTargetAction(null)} className="text-slate-400 cursor-pointer">Cancel</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {targets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  dispatch({ type: 'ACT', kind: pendingTargetAction, targetPlayerId: t.id });
                  setPendingTargetAction(null);
                }}
                className="rounded-xl border px-3 py-2 text-xs font-bold bg-slate-800 cursor-pointer"
                style={{ borderColor: t.color, color: t.color }}
              >
                {t.emoji} {t.nickname} (🪙{t.coins})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action Menu */}
      {isMyTurn && (
        <div className="grid grid-cols-2 gap-1.5">
          {(me?.coins ?? 0) < 10 && (
            <>
              <button type="button" onClick={() => act('income')} className="rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-500 py-2 text-xs font-bold cursor-pointer">Income (+1)</button>
              <button type="button" onClick={() => act('foreign-aid')} className="rounded-xl border border-slate-700 bg-slate-900 hover:border-slate-500 py-2 text-xs font-bold cursor-pointer">Foreign Aid (+2)</button>
              <button type="button" onClick={() => act('tax')} className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 py-2 text-xs font-bold text-fuchsia-200 cursor-pointer">👑 Tax (+3)</button>
              <button type="button" onClick={() => act('steal')} className="rounded-xl border border-sky-500/40 bg-sky-500/15 py-2 text-xs font-bold text-sky-200 cursor-pointer">⚓ Steal (2)</button>
              <button type="button" onClick={() => act('exchange')} className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 text-xs font-bold text-emerald-200 cursor-pointer">📜 Exchange</button>
              <button type="button" disabled={(me?.coins ?? 0) < 3} onClick={() => act('assassinate')} className="rounded-xl border border-rose-500/40 bg-rose-500/15 disabled:opacity-35 py-2 text-xs font-bold text-rose-200 cursor-pointer">🗡️ Assassinate (3)</button>
            </>
          )}
          <button type="button" disabled={(me?.coins ?? 0) < 7} onClick={() => act('coup')} className="col-span-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-xs font-black text-slate-950 cursor-pointer">
            💥 Coup (7 coins — unblockable)
          </button>
        </div>
      )}

      {/* My Secret Influence Cards */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
          {view.phase === 'lose-card' && view.loseCardPlayerId === myPlayerId
            ? '⚠️ Tap an influence card to lose it:'
            : 'Your Secret Influence'}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {view.myCards.map((c) => {
            const meta = COUP_META[c.role];
            const mustLose = view.phase === 'lose-card' && view.loseCardPlayerId === myPlayerId && !c.revealed;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!mustLose}
                onClick={() => dispatch({ type: 'LOSE_CARD', cardId: c.id })}
                className={`rounded-2xl border p-3 text-left transition ${
                  c.revealed
                    ? 'opacity-40 line-through border-slate-800 bg-slate-950/60'
                    : mustLose
                      ? 'border-rose-400 bg-rose-500/20 cursor-pointer ring-2 ring-rose-400'
                      : 'bg-slate-900/80'
                }`}
                style={!c.revealed && !mustLose ? { borderColor: `${meta.color}88` } : undefined}
              >
                <div className="text-xl">{meta.emoji}</div>
                <div className="text-sm font-black text-white">{meta.label}</div>
                <div className="text-[10px] text-slate-400 leading-snug">{meta.power}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const coupPlugin: GamePlugin<CoupState, CoupPublicView, CoupAction, Record<string, never>> = {
  id: 'coup',
  name: 'Coup',
  tagline: 'Bluff roles, steal coins & challenge lies in the court!',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Start with 2 secret influence cards and 2 coins.',
    'Claim ANY role (Duke, Assassin, Captain, Ambassador) — even if you are bluffing!',
    'Opponents can Challenge your bluff or Block you. Lose both cards and you are out!',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🗡️',
  accentColor: '#E879F9',
  defaultConfig: {},
  createInitialState: (players) => createInitialCoupState(players),
  reduce: (s, a, id) => reduceCoup(s, a, id),
  projectForPlayer: projectCoupForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: getCoupCurrentTurnPlayerId,
  getBotMove: getCoupBotMove,
  getAutoMove: getCoupBotMove,
  getRankings: (s) =>
    [...s.players]
      .sort((a, b) => {
        const aliveA = a.cards.filter((c) => !c.revealed).length;
        const aliveB = b.cards.filter((c) => !c.revealed).length;
        return aliveB - aliveA || b.coins - a.coins;
      })
      .map((p) => p.id),
  describeAction: (_prev, action, next) => {
    switch (action.type) {
      case 'ACT': {
        const target = action.targetPlayerId
          ? next.players.find((p) => p.id === action.targetPlayerId)?.nickname
          : undefined;
        const label =
          action.kind === 'foreign-aid'
            ? 'claimed Foreign Aid (+2)'
            : action.kind === 'tax'
              ? 'claimed Duke — Tax (+3)'
              : action.kind === 'exchange'
                ? 'claimed Ambassador — Exchange'
                : action.kind === 'steal'
                  ? `steals from ${target ?? 'rival'}`
                  : action.kind === 'assassinate'
                    ? `assassinates ${target ?? 'rival'}`
                    : action.kind === 'coup'
                      ? `couped ${target ?? 'rival'}!`
                      : 'took Income (+1)';
        const tone =
          action.kind === 'coup' || action.kind === 'assassinate'
            ? 'danger'
            : action.kind === 'income'
              ? 'neutral'
              : 'special';
        return { verb: label, tone };
      }
      case 'BLOCK':
        return { verb: `blocked with ${action.role}`, tone: 'special' };
      case 'CHALLENGE':
        return {
          verb: next.lastBanner.includes('CAUGHT') ? 'challenged — CAUGHT!' : 'challenged!',
          tone: next.lastBanner.includes('CAUGHT') ? 'danger' : 'special',
        };
      case 'ALLOW':
        return { verb: 'allowed action', tone: 'neutral' };
      case 'LOSE_CARD':
        return { verb: 'lost an influence card', tone: 'danger' };
      default:
        return null;
    }
  },
  formatLog: (events) => formatCoupLog(events),
  renderBoard: CoupBoard,
};

