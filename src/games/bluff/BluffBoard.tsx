import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, ShieldAlert, SkipForward } from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  RANKS,
  SUIT_SYMBOL,
  type BluffAction,
  type BluffPublicView,
  type CardRank,
  type PlayingCard,
} from './logic';

function isRedSuit(suit: PlayingCard['suit']): boolean {
  return suit === 'H' || suit === 'D';
}

const CardFace: React.FC<{
  card: PlayingCard;
  selected?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md';
  highlight?: 'match' | 'lie' | 'none';
  flipDelayMs?: number;
}> = ({ card, selected, onClick, size = 'md', highlight = 'none', flipDelayMs }) => {
  const red = isRedSuit(card.suit);
  const symbol = SUIT_SYMBOL[card.suit];

  const borderClass =
    highlight === 'lie'
      ? 'border-rose-500 ring-2 ring-rose-500/50'
      : highlight === 'match'
        ? 'border-emerald-400 ring-2 ring-emerald-400/50'
        : selected
          ? 'border-cyan-400 ring-2 ring-cyan-400/40 -translate-y-2.5 shadow-[0_10px_24px_rgba(34,211,238,0.28)]'
          : 'border-slate-300/20 hover:border-slate-300/50';

  const dims =
    size === 'sm'
      ? 'w-14 h-20 rounded-xl text-xs p-1.5'
      : 'w-[58px] h-[84px] rounded-xl text-sm p-1.5';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative shrink-0 bg-[#F8FAFC] border-2 flex flex-col justify-between transition-all duration-150 select-none ${dims} ${borderClass} ${
        flipDelayMs !== undefined ? 'animate-card-reveal' : ''
      } ${onClick ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
      style={flipDelayMs !== undefined ? { animationDelay: `${flipDelayMs}ms` } : undefined}
    >
      <div className={`flex flex-col items-start leading-none font-black ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        <span>{card.rank}</span>
        <span className="text-[11px]">{symbol}</span>
      </div>
      <div
        className={`self-center text-2xl leading-none ${red ? 'text-rose-600' : 'text-slate-900'}`}
      >
        {symbol}
      </div>
      <div className={`self-end text-[10px] leading-none font-bold opacity-60 ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </div>
    </button>
  );
};

export const BluffBoard: React.FC<GameBoardProps<BluffPublicView, BluffAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
  events,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickedRank, setPickedRank] = useState<CardRank>('A');
  const [burnBanner, setBurnBanner] = useState<string | null>(null);
  const [trustedDropKey, setTrustedDropKey] = useState<string | null>(null);
  const lastTurnAlertRef = useRef<string | null>(null);
  const lastBurnEventRef = useRef<string | null>(null);

  const currentDropKey = view.lastDropSummary
    ? `${view.roundNumber}_${view.centerPileCount}_${view.lastDropSummary.playerId}_${view.lastDropSummary.declaredRank}`
    : null;
  const hasTrustedCurrentDrop = currentDropKey !== null && trustedDropKey === currentDropKey;

  const playerMap = useMemo(
    () => new Map(view.players.map((p) => [p.id, p])),
    [view.players]
  );

  const currentPlayer = view.currentTurnPlayerId
    ? playerMap.get(view.currentTurnPlayerId) || null
    : null;
  const lastDropper = view.lastDropSummary
    ? playerMap.get(view.lastDropSummary.playerId) || null
    : null;
  const isMyTurn = view.phase === 'playing' && view.currentTurnPlayerId === myPlayerId;
  const isNewRound = view.activeDeclaredRank === null;

  // Prune any selected cardIds that left my hand
  useEffect(() => {
    const valid = new Set(view.myHand.map((c) => c.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [view.myHand]);

  // Subtle vibration on turn
  useEffect(() => {
    const key = `${view.roundNumber}_${view.centerPileCount}_${view.currentTurnPlayerId}`;
    if (isMyTurn && lastTurnAlertRef.current !== key) {
      lastTurnAlertRef.current = key;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
    }
  }, [isMyTurn, view.roundNumber, view.centerPileCount, view.currentTurnPlayerId]);

  // Auto-burn toast banner
  useEffect(() => {
    const burnEvt = events.find((e) => e.type === 'BLUFF_BURN');
    if (burnEvt && burnEvt.id !== lastBurnEventRef.current) {
      lastBurnEventRef.current = burnEvt.id;
      const payload = burnEvt.payload as { count?: number } | undefined;
      setBurnBanner(`All passed — ${payload?.count ?? 0} cards burned!`);
      const t = setTimeout(() => setBurnBanner(null), 2600);
      return () => clearTimeout(t);
    }
  }, [events]);

  // Host auto-advances reveal phase after 3.2s when enabled
  useEffect(() => {
    if (view.phase !== 'reveal' || !isHost || !view.autoAdvanceReveal) return;
    const t = setTimeout(() => {
      dispatch({ type: 'ADVANCE_AFTER_REVEAL' });
    }, 3200);
    return () => clearTimeout(t);
  }, [view.phase, view.revealInfo, view.autoAdvanceReveal, isHost, dispatch]);

  const toggleCard = (id: string) => {
    if (!isMyTurn || view.awaitingChallengeOnly) return;
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleDrop = () => {
    if (!isMyTurn || selectedIds.length === 0) return;
    dispatch({
      type: 'DROP_CARDS',
      cardIds: selectedIds,
      declaredRank: isNewRound ? pickedRank : undefined,
    });
    setSelectedIds([]);
  };

  const handlePass = () => {
    if (!isMyTurn || isNewRound) return;
    setSelectedIds([]);
    dispatch({ type: 'PASS' });
  };

  const handleCallBluff = () => {
    if (!view.canCallBluff) return;
    setSelectedIds([]);
    dispatch({ type: 'CALL_BLUFF' });
  };

  const opponents = view.players.filter((p) => p.id !== myPlayerId);
  const myInfo = playerMap.get(myPlayerId);

  return (
    <div className="flex flex-1 flex-col justify-between gap-3 w-full max-w-2xl mx-auto px-2.5 pb-4 overflow-y-auto">
      {/* Opponents Row */}
      <div className="flex gap-2 overflow-x-auto pb-1 justify-center flex-wrap">
        {opponents.map((opp) => {
          const active = opp.id === view.currentTurnPlayerId && view.phase === 'playing';
          const isLastDropper = view.lastDropSummary?.playerId === opp.id;
          return (
            <div
              key={opp.id}
              className={`glass-panel rounded-2xl px-3 py-2 flex items-center gap-2 border transition min-w-[112px] ${
                active ? 'scale-[1.03]' : 'opacity-85'
              }`}
              style={{
                borderColor: active ? `${opp.color}aa` : undefined,
                boxShadow: active ? `0 0 18px ${opp.color}28` : undefined,
              }}
            >
              <span className="text-lg">{opp.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold truncate">{opp.nickname}</span>
                  {opp.hasPassed && (
                    <span className="text-[9px] uppercase px-1 py-0.5 rounded bg-slate-800 text-slate-400">
                      pass
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="font-mono font-bold text-slate-200">
                    {opp.cardCount}
                  </span>
                  <span>{opp.cardCount === 1 ? 'card' : 'cards'}</span>
                  {isLastDropper && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Last dropper" />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Center Table Arena */}
      <div className="relative flex-1 flex flex-col items-center justify-center gap-3 rounded-3xl glass-panel p-4 min-h-[210px]">
        {burnBanner && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/50 px-3.5 py-1 text-xs font-bold text-amber-200 shadow-lg">
            <Flame className="h-3.5 w-3.5" />
            {burnBanner}
          </div>
        )}

        {view.phase === 'reveal' && view.revealInfo ? (
          <div className="flex flex-col items-center gap-3 w-full text-center">
            <div
              className={`rounded-2xl px-4 py-1.5 text-sm sm:text-base font-black tracking-wide uppercase border ${
                view.revealInfo.wasBluff
                  ? 'bg-rose-500/20 border-rose-500/70 text-rose-300 shadow-[0_0_28px_rgba(244,63,94,0.35)]'
                  : 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-[0_0_28px_rgba(16,185,129,0.35)]'
              }`}
            >
              {view.revealInfo.wasBluff ? 'CAUGHT BLUFFING!' : 'HONEST PLAY!'}
            </div>

            <div className="text-xs text-slate-300">
              <span className="font-semibold text-white">
                {playerMap.get(view.revealInfo.dropperId)?.nickname}
              </span>{' '}
              claimed{' '}
              <span className="font-black text-cyan-300">
                {view.revealInfo.revealedCards.length}× {view.revealInfo.declaredRank}
              </span>
              {' · '}
              <span className="font-semibold text-white">
                {playerMap.get(view.revealInfo.challengerId)?.nickname}
              </span>{' '}
              called bluff
            </div>

            <div className="card-flip-scene flex flex-wrap justify-center gap-2 py-1">
              {view.revealInfo.revealedCards.map((card, i) => {
                const isMatch = card.rank === view.revealInfo!.declaredRank;
                return (
                  <CardFace
                    key={card.id}
                    card={card}
                    size="sm"
                    highlight={isMatch ? 'match' : 'lie'}
                    flipDelayMs={i * 95}
                  />
                );
              })}
            </div>

            <div className="text-xs text-slate-300">
              <span className="font-semibold text-white">
                {playerMap.get(view.revealInfo.loserId)?.nickname}
              </span>{' '}
              takes the pile ({view.revealInfo.pileSize} cards).
            </div>

            {isHost && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'ADVANCE_AFTER_REVEAL' })}
                className="rounded-xl border border-slate-600 bg-slate-800/80 hover:bg-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition"
              >
                {view.revealInfo.pendingWinnerId ? 'Show Winner' : 'Next Round Now'}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Declared Rank & Center Pile */}
            <div className="flex items-center gap-5">
              <div className="relative h-24 w-16 flex items-center justify-center">
                {view.centerPileCount > 0 ? (
                  <>
                    <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-xl bg-slate-800 border border-slate-600/60" />
                    <div className="relative h-full w-full rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 border-2 border-slate-500/70 flex flex-col items-center justify-center shadow-xl">
                      <span className="text-xl font-black text-white">
                        {view.centerPileCount}
                      </span>
                      <span className="text-[9px] uppercase tracking-wider text-slate-400">
                        Pile
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="h-full w-full rounded-xl border-2 border-dashed border-slate-700 flex items-center justify-center text-[10px] uppercase tracking-wider text-slate-500">
                    Empty
                  </div>
                )}
              </div>

              <div className="space-y-1 text-left">
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Round #{view.roundNumber} · Claimed Rank
                </div>
                {view.activeDeclaredRank ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-5xl font-black text-cyan-300 leading-none drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]">
                        {view.activeDeclaredRank}
                      </span>
                      {lastDropper && view.lastDropSummary && (
                        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs leading-tight">
                          <div className="font-bold text-white">{lastDropper.nickname} claimed</div>
                          <div className="font-black text-amber-300">
                            {view.lastDropSummary.count}× {view.activeDeclaredRank}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-slate-200">
                    Fresh round — pick any rank
                  </div>
                )}
                {view.burnedCount > 0 && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Flame className="h-3 w-3 text-amber-500/70" />
                    {view.burnedCount} burned
                  </div>
                )}
              </div>
            </div>

            {/* Active Turn / Challenge Status */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {currentPlayer && (
                <div
                  className="rounded-full px-3 py-1 text-xs font-semibold border"
                  style={{
                    color: currentPlayer.color,
                    borderColor: `${currentPlayer.color}66`,
                    backgroundColor: `${currentPlayer.color}14`,
                  }}
                >
                  {isMyTurn ? 'YOUR TURN' : `${currentPlayer.emoji} ${currentPlayer.nickname}'s turn`}
                </div>
              )}

              {view.awaitingChallengeOnly && lastDropper && (
                <div className="rounded-full px-3 py-1 text-xs font-bold bg-amber-500/20 border border-amber-400/50 text-amber-200">
                  {lastDropper.nickname} played their last cards! Challenge or Pass
                </div>
              )}
            </div>

            {/* Challenge Controls for NON-TURN players (active turn player has all 3 options unified below) */}
            {view.canCallBluff && !isMyTurn && (
              hasTrustedCurrentDrop ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Trusted — waiting for {currentPlayer?.nickname ?? 'turn'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCallBluff}
                    className="rounded-full border border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1 text-xs font-bold text-rose-300 transition cursor-pointer"
                  >
                    Call Bluff
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCallBluff}
                    className="flex items-center gap-2 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-95 px-5 py-2.5 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(244,63,94,0.4)] transition cursor-pointer"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Call Bluff!
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrustedDropKey(currentDropKey)}
                    className="flex items-center gap-1.5 rounded-2xl border border-slate-600 bg-slate-800/90 hover:bg-slate-700 active:scale-95 px-4 py-2.5 text-sm font-bold text-slate-200 transition cursor-pointer"
                  >
                    <Check className="h-4 w-4 text-emerald-400" />
                    Don&apos;t Call
                  </button>
                </div>
              )
            )}
          </>
        )}
      </div>

      {/* My Controls + Hand */}
      <div className="space-y-2.5 shrink-0">
        {isMyTurn && view.phase === 'playing' && (
          <div className="glass-panel rounded-2xl p-3 space-y-2.5 border border-cyan-400/35 shadow-[0_0_24px_rgba(34,211,238,0.1)]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-cyan-300">
                {view.awaitingChallengeOnly && lastDropper
                  ? `${lastDropper.nickname} played their last cards!`
                  : isNewRound
                    ? 'Your turn — start a new round'
                    : `Your turn — respond to ${lastDropper?.nickname ?? 'last drop'}`}
              </span>
              {!view.awaitingChallengeOnly && (
                <span className="text-[11px] text-slate-400 shrink-0">
                  {selectedIds.length > 0
                    ? `${selectedIds.length}/4 picked`
                    : 'Tap cards below'}
                </span>
              )}
            </div>

            {isNewRound && !view.awaitingChallengeOnly && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                  Claim:
                </span>
                {RANKS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPickedRank(r)}
                    className={`h-8 min-w-[32px] px-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                      pickedRank === r
                        ? 'bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!view.awaitingChallengeOnly && (
                <button
                  type="button"
                  onClick={handleDrop}
                  disabled={selectedIds.length === 0}
                  className="flex-1 min-w-[140px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800/90 disabled:text-slate-400 disabled:border disabled:border-slate-700 py-2.5 px-3 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed"
                >
                  {selectedIds.length === 0
                    ? isNewRound
                      ? 'Pick 1–4 Cards Below'
                      : `Pick Cards to Add as ${view.activeDeclaredRank}`
                    : isNewRound
                      ? `Drop ${selectedIds.length} as ${pickedRank}`
                      : `Add ${selectedIds.length} as ${view.activeDeclaredRank}`}
                </button>
              )}

              {!isNewRound && (
                <button
                  type="button"
                  onClick={handlePass}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800/90 hover:bg-slate-700 py-2.5 px-3.5 text-sm font-bold text-slate-200 transition active:scale-95 cursor-pointer ${
                    view.awaitingChallengeOnly ? 'flex-1' : ''
                  }`}
                >
                  <SkipForward className="h-4 w-4" />
                  {view.awaitingChallengeOnly
                    ? 'Trust & Pass'
                    : view.willBurnOnPass
                      ? 'Pass (Burn)'
                      : 'Pass'}
                </button>
              )}

              {view.canCallBluff && (
                <button
                  type="button"
                  onClick={handleCallBluff}
                  className={`flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 py-2.5 px-4 text-sm font-black text-white shadow-[0_0_20px_rgba(244,63,94,0.35)] transition cursor-pointer ${
                    view.awaitingChallengeOnly ? 'flex-1' : ''
                  }`}
                >
                  <ShieldAlert className="h-4 w-4" />
                  Call Bluff!
                </button>
              )}
            </div>
          </div>
        )}

        {/* My Hand */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
            <span>
              Your Hand ({view.myHand.length}) {myInfo ? `· ${myInfo.emoji}` : ''}
            </span>
            {selectedIds.length > 0 && (
              <span className="text-cyan-300 font-semibold">
                {selectedIds.length}/4 selected
              </span>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pt-3 pb-2 px-1">
            {view.myHand.length === 0 ? (
              <div className="w-full py-5 text-center text-sm font-semibold text-emerald-300">
                Hand empty — survive the challenge to win!
              </div>
            ) : (
              view.myHand.map((card) => (
                <CardFace
                  key={card.id}
                  card={card}
                  selected={selectedIds.includes(card.id)}
                  onClick={
                    isMyTurn && !view.awaitingChallengeOnly
                      ? () => toggleCard(card.id)
                      : undefined
                  }
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
