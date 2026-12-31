import React, { useEffect, useMemo, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_EK_CONFIG,
  EK_CARD_META,
  createInitialEkState,
  formatEkLog,
  getEkBotMove,
  getEkCurrentTurnPlayerId,
  projectEkForPlayer,
  reduceEk,
  type EkAction,
  type EkCard,
  type EkConfig,
  type EkPublicView,
  type EkState,
} from './logic';

const EkSettings: React.FC<GameSettingsProps<EkConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Nope Cards</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, includeNope: !config.includeNope })}
        className={`rounded-xl border px-3 py-1 font-bold transition ${
          config.includeNope
            ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
            : 'border-slate-700 bg-slate-900/60 text-slate-400'
        } ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
      >
        {config.includeNope ? 'Included' : 'Off (Faster)'}
      </button>
    </div>

    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300 font-semibold">Starting Hand (+1 Defuse)</span>
      <div className="flex gap-1">
        {([5, 7] as const).map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, startingCards: n })}
            className={`rounded-lg border px-2.5 py-1 font-bold transition ${
              config.startingCards === n
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            } ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
          >
            {n} cards
          </button>
        ))}
      </div>
    </div>
  </div>
);

const EkBoard: React.FC<GameBoardProps<EkPublicView, EkAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingTargetFor, setPendingTargetFor] = useState<
    | { mode: 'favor'; cardId: string }
    | { mode: 'cat-pair'; cardIds: [string, string] }
    | null
  >(null);

  const isMyTurn = view.phase === 'turn' && view.currentTurnPlayerId === myPlayerId;
  const me = view.players.find((p) => p.id === myPlayerId);
  const aliveTargets = useMemo(
    () => view.players.filter((p) => p.isAlive && p.id !== myPlayerId && p.cardCount > 0),
    [view.players, myPlayerId]
  );

  const dangerPct =
    view.drawPileCount > 0
      ? Math.round((view.kittenCount / view.drawPileCount) * 100)
      : 0;

  const selectedCards = useMemo(
    () => view.myHand.filter((c) => selectedIds.includes(c.id)),
    [view.myHand, selectedIds]
  );

  const canPlaySelectedCatPair =
    isMyTurn &&
    selectedCards.length === 2 &&
    selectedCards[0].kind === selectedCards[1].kind &&
    EK_CARD_META[selectedCards[0].kind].isCat &&
    aliveTargets.length > 0;

  // Keyboard shortcuts: Space/Enter = Draw on turn, N = Nope!, P = Pass Nope
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (view.phase === 'nope-window' && view.canINope && !view.haveIPassedNope) {
        if (e.key.toLowerCase() === 'n' || e.code === 'Space') {
          e.preventDefault();
          dispatch({ type: 'NOPE' });
        } else if (e.key.toLowerCase() === 'p') {
          e.preventDefault();
          dispatch({ type: 'PASS_NOPE' });
        }
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && isMyTurn) {
        e.preventDefault();
        dispatch({ type: 'DRAW' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, isMyTurn, view.phase, view.canINope, view.haveIPassedNope]);

  const handleCardTap = (card: EkCard) => {
    // If giving a Favor card
    if (view.phase === 'favor-give' && view.favorTargetId === myPlayerId) {
      dispatch({ type: 'GIVE_FAVOR_CARD', cardId: card.id });
      return;
    }

    if (!isMyTurn) return;

    const meta = EK_CARD_META[card.kind];
    if (meta.isCat) {
      setPendingTargetFor(null);
      setSelectedIds((prev) => {
        if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
        // If picking a different cat kind, restart selection
        const firstCard = view.myHand.find((c) => c.id === prev[0]);
        if (firstCard && firstCard.kind !== card.kind) return [card.id];
        if (prev.length >= 2) return [prev[1], card.id];
        return [...prev, card.id];
      });
      return;
    }

    if (card.kind === 'defuse' || card.kind === 'nope' || card.kind === 'explode') {
      return;
    }

    if (card.kind === 'favor') {
      if (aliveTargets.length === 0) return;
      if (aliveTargets.length === 1) {
        dispatch({ type: 'PLAY_CARD', cardId: card.id, targetPlayerId: aliveTargets[0].id });
        setSelectedIds([]);
        setPendingTargetFor(null);
      } else {
        setPendingTargetFor({ mode: 'favor', cardId: card.id });
      }
      return;
    }

    // Immediate action cards: attack, skip, shuffle, future
    setSelectedIds([]);
    setPendingTargetFor(null);
    dispatch({ type: 'PLAY_CARD', cardId: card.id });
  };

  const handleCatPairPlay = () => {
    if (!canPlaySelectedCatPair) return;
    const ids: [string, string] = [selectedCards[0].id, selectedCards[1].id];
    if (aliveTargets.length === 1) {
      dispatch({ type: 'PLAY_CAT_PAIR', cardIds: ids, targetPlayerId: aliveTargets[0].id });
      setSelectedIds([]);
      setPendingTargetFor(null);
    } else {
      setPendingTargetFor({ mode: 'cat-pair', cardIds: ids });
    }
  };

  const handlePickTarget = (targetId: string) => {
    if (!pendingTargetFor) return;
    if (pendingTargetFor.mode === 'favor') {
      dispatch({ type: 'PLAY_CARD', cardId: pendingTargetFor.cardId, targetPlayerId: targetId });
    } else {
      dispatch({
        type: 'PLAY_CAT_PAIR',
        cardIds: pendingTargetFor.cardIds,
        targetPlayerId: targetId,
      });
    }
    setPendingTargetFor(null);
    setSelectedIds([]);
  };

  const insertPositions = [
    { label: 'Top (Next!)', pos: 0 },
    { label: '2nd', pos: Math.min(1, view.drawPileCount) },
    { label: '3rd', pos: Math.min(2, view.drawPileCount) },
    { label: 'Middle', pos: Math.floor(view.drawPileCount / 2) },
    { label: 'Bottom', pos: view.drawPileCount },
    { label: 'Random', pos: Math.floor(Math.random() * (view.drawPileCount + 1)) },
  ];

  const sortedHand = useMemo(() => {
    const order = (kind: EkCard['kind']) => {
      if (kind === 'defuse') return 0;
      if (kind === 'nope') return 1;
      if (kind === 'attack' || kind === 'skip' || kind === 'shuffle' || kind === 'future' || kind === 'favor') return 2;
      return 3;
    };
    return [...view.myHand].sort((a, b) => {
      const d = order(a.kind) - order(b.kind);
      return d !== 0 ? d : a.kind.localeCompare(b.kind);
    });
  }, [view.myHand]);

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
      {/* Status Banner */}
      <div className="glass-panel rounded-2xl px-3.5 py-2 text-center text-xs font-bold text-amber-200 border border-amber-500/25">
        {view.lastBanner}
      </div>

      {/* Players Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {view.players.map((p) => {
          const active = view.currentTurnPlayerId === p.id && view.phase !== 'finished';
          return (
            <div
              key={p.id}
              className={`shrink-0 rounded-2xl border px-2.5 py-1.5 text-[11px] transition ${
                !p.isAlive
                  ? 'border-slate-800 bg-slate-950/60 opacity-45 line-through'
                  : active
                    ? 'bg-slate-800/90 shadow-lg'
                    : 'border-slate-800 bg-slate-900/60'
              }`}
              style={
                active && p.isAlive
                  ? { borderColor: p.color, boxShadow: `0 0 14px ${p.color}33` }
                  : undefined
              }
            >
              <div className="flex items-center gap-1 font-bold" style={{ color: p.isAlive ? p.color : '#64748b' }}>
                <span>{p.isAlive ? p.emoji : '💥'}</span>
                <span className="max-w-[82px] truncate">{p.nickname}</span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono">
                {p.isAlive ? `${p.cardCount} cards` : 'OUT'}
                {active && view.turnsRemaining > 1 ? ` · ×${view.turnsRemaining}` : ''}
              </div>
            </div>
          );
        })}
      </div>

      {/* Table Center: Draw Pile & Discard */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={() => dispatch({ type: 'DRAW' })}
          className={`rounded-3xl border-2 p-4 flex flex-col items-center justify-center gap-1 transition active:scale-[0.98] ${
            isMyTurn
              ? 'border-rose-400/80 bg-gradient-to-br from-rose-500/20 to-amber-500/15 hover:from-rose-500/30 shadow-[0_0_24px_rgba(244,63,94,0.22)] cursor-pointer'
              : 'border-slate-800 bg-slate-900/60 opacity-75 cursor-default'
          }`}
        >
          <span className="text-3xl">💣</span>
          <span className="text-xs font-black uppercase tracking-wider text-white">
            {isMyTurn ? 'Tap to Draw' : 'Draw Pile'}
          </span>
          <span className="text-[11px] font-mono text-slate-300">
            {view.drawPileCount} cards · {view.kittenCount} 💣
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              dangerPct >= 40
                ? 'bg-rose-500/25 text-rose-200'
                : dangerPct >= 20
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {dangerPct}% Boom Risk
          </span>
        </button>

        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col items-center justify-center gap-1 text-center">
          <span className="text-3xl">
            {view.topDiscard ? EK_CARD_META[view.topDiscard.kind].emoji : '🃏'}
          </span>
          <span className="text-xs font-bold text-slate-200">
            {view.topDiscard ? EK_CARD_META[view.topDiscard.kind].label : 'Discard Pile'}
          </span>
          <span className="text-[11px] font-mono text-slate-400">
            {view.discardCount} played
          </span>
        </div>
      </div>

      {/* Private See the Future Peek */}
      {view.myFutureCards && view.myFutureCards.length > 0 && (
        <div className="rounded-2xl border border-fuchsia-500/50 bg-fuchsia-500/10 p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-200 text-center">
            🔮 Secret Future (Top → Down)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {view.myFutureCards.map((c, idx) => {
              const meta = EK_CARD_META[c.kind];
              return (
                <div
                  key={c.id}
                  className="rounded-xl border px-2 py-2 text-center"
                  style={{ borderColor: meta.color, backgroundColor: meta.bg }}
                >
                  <div className="text-[9px] text-slate-300 font-mono">#{idx + 1}</div>
                  <div className="text-xl">{meta.emoji}</div>
                  <div className="text-[10px] font-bold text-white leading-tight">{meta.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Nope Window Prompt */}
      {view.phase === 'nope-window' && view.pendingAction && (
        <div className="rounded-3xl border-2 border-rose-400 bg-rose-500/20 shadow-[0_0_28px_rgba(244,63,94,0.3)] p-3.5 space-y-2.5 text-center">
          <div className="text-base font-black text-white">
            {view.pendingAction.isCanceled
              ? `CANCELED: ${view.pendingAction.label}`
              : `PLAYED: ${view.pendingAction.label}`}
          </div>
          {view.canINope && !view.haveIPassedNope ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'NOPE' })}
                className="flex-1 rounded-xl bg-rose-500 hover:bg-rose-400 py-3 text-sm font-black text-white cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>🛑 {view.pendingAction.isCanceled ? 'YUP!' : 'NOPE!'}</span>
                <kbd className="hidden sm:inline-block rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'PASS_NOPE' })}
                className="flex-1 rounded-xl border border-slate-600 bg-slate-800 py-3 text-sm font-bold text-slate-200 cursor-pointer"
              >
                Allow [P]
              </button>
            </div>
          ) : (
            <div className="text-[11px] text-rose-200/80">
              Waiting for Nope responses...
            </div>
          )}
        </div>
      )}

      {/* Defuse Kitten Re-insert Prompt */}
      {view.phase === 'insert-kitten' && (
        <div className="rounded-2xl border border-emerald-400/60 bg-emerald-500/10 p-3 space-y-2 text-center">
          {view.insertPlayerId === myPlayerId ? (
            <>
              <div className="text-xs font-black text-emerald-200">
                🧯 Defused! Where should the Exploding Kitten hide?
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {insertPositions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => dispatch({ type: 'INSERT_KITTEN', position: opt.pos })}
                    className="rounded-xl border border-emerald-400/50 bg-slate-900/80 hover:bg-emerald-500/20 py-2 text-[11px] font-bold text-emerald-100 cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="text-xs text-emerald-200 font-semibold">
              A player is secretly re-burying the Exploding Kitten...
            </div>
          )}
        </div>
      )}

      {/* Favor Give Prompt */}
      {view.phase === 'favor-give' && (
        <div className="rounded-2xl border border-orange-400/60 bg-orange-500/15 p-2.5 text-center text-xs font-bold text-orange-100">
          {view.favorTargetId === myPlayerId
            ? '🤝 Tap any card in your hand below to hand it over!'
            : '🤝 Waiting for target player to give a card...'}
        </div>
      )}

      {/* Target Picker for Favor / Cat Pair */}
      {pendingTargetFor && (
        <div className="rounded-2xl border border-amber-400/60 bg-slate-900/95 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-200">
            <span>
              Pick a target for {pendingTargetFor.mode === 'favor' ? 'Favor' : 'Cat Pair Steal'}
            </span>
            <button
              type="button"
              onClick={() => setPendingTargetFor(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {aliveTargets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handlePickTarget(t.id)}
                className="rounded-xl border px-3 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 cursor-pointer"
                style={{ borderColor: t.color, color: t.color }}
              >
                {t.emoji} {t.nickname} ({t.cardCount})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cat Pair Action Button */}
      {canPlaySelectedCatPair && (
        <button
          type="button"
          onClick={handleCatPairPlay}
          className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
        >
          Play {EK_CARD_META[selectedCards[0].kind].label} Pair → Steal Random Card
        </button>
      )}

      {/* My Hand */}
      {me?.isAlive ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="font-bold uppercase tracking-wider">
              Your Hand ({view.myHand.length})
            </span>
            <span>
              {isMyTurn
                ? view.turnsRemaining > 1
                  ? `Your turn (${view.turnsRemaining} left!)`
                  : 'Tap an action card or Draw'
                : 'Select 2 matching cats on your turn'}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            {sortedHand.map((card) => {
              const meta = EK_CARD_META[card.kind];
              const isSelected = selectedIds.includes(card.id);
              const isFavorGive =
                view.phase === 'favor-give' && view.favorTargetId === myPlayerId;
              const isPlayableAction =
                isMyTurn &&
                (meta.isCat ||
                  card.kind === 'attack' ||
                  card.kind === 'skip' ||
                  card.kind === 'shuffle' ||
                  card.kind === 'future' ||
                  card.kind === 'favor');
              const clickable = isFavorGive || isPlayableAction;

              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => handleCardTap(card)}
                  className={`rounded-2xl border p-2 text-left flex flex-col justify-between min-h-[78px] transition ${
                    isSelected
                      ? 'ring-2 ring-amber-300 scale-[1.03]'
                      : clickable
                        ? 'hover:brightness-125 active:scale-[0.97] cursor-pointer'
                        : 'opacity-70 cursor-default'
                  }`}
                  style={{
                    borderColor: isSelected ? '#FCD34D' : `${meta.color}88`,
                    backgroundColor: meta.bg,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xl leading-none">{meta.emoji}</span>
                    {meta.isCat && (
                      <span className="text-[9px] font-bold uppercase text-slate-300">
                        Pair
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] font-black text-white leading-tight">
                      {meta.label}
                    </div>
                    <div className="text-[9px] text-slate-300/85 leading-tight line-clamp-2 mt-0.5">
                      {meta.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-4 text-center text-sm font-bold text-rose-300">
          💥 You exploded! Watching the survivors...
        </div>
      )}
    </div>
  );
};

export const explodingKittensPlugin: GamePlugin<
  EkState,
  EkPublicView,
  EkAction,
  EkConfig
> = {
  id: 'exploding-kittens',
  name: 'Exploding Kittens',
  tagline: 'Russian roulette with cats, Defuse, Nope & See the Future',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Play action cards or matching Cat Pairs, then draw to end your turn.',
    'Draw an Exploding Kitten without a Defuse and you are out!',
    'Use Defuse to secretly re-bury the Kitten anywhere in the deck.',
    'Attack stacks 2 turns onto the next player; Skip cancels 1 turn.',
    'Nope cancels almost any action — and you can Nope a Nope!',
    'Last player surviving wins.',
  ],
  minPlayers: 2,
  maxPlayers: 5,
  icon: '💣',
  accentColor: '#FB7185',
  defaultConfig: DEFAULT_EK_CONFIG,
  createInitialState: (players, config) => createInitialEkState(players, config),
  reduce: (s, a, id) => reduceEk(s, a, id),
  projectForPlayer: projectEkForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: getEkCurrentTurnPlayerId,
  getBotMove: getEkBotMove,
  getAutoMove: getEkBotMove,
  getRankings: (s) =>
    [...s.players]
      .sort((a, b) => Number(b.isAlive) - Number(a.isAlive) || b.hand.length - a.hand.length)
      .map((p) => p.id),
  describeAction: (prev, action, next) => {
    switch (action.type) {
      case 'PLAY_CARD': {
        const card = prev.players
          .flatMap((p) => p.hand)
          .find((c) => c.id === action.cardId);
        return { verb: `played ${card?.kind ?? 'card'}`, tone: card?.kind === 'attack' ? 'danger' : 'special' };
      }
      case 'PLAY_CAT_PAIR':
        return { verb: 'played Cat Pair steal!', tone: 'special' };
      case 'DRAW': {
        const exploded = next.players.some((p) => !p.isAlive && prev.players.find((o) => o.id === p.id)?.isAlive);
        if (exploded) return { verb: 'drew an Exploding Kitten!', tone: 'danger' };
        if (next.phase === 'insert-kitten') return { verb: 'DEFUSED a Kitten!', tone: 'good' };
        return { verb: 'drew a card', tone: 'neutral' };
      }
      case 'NOPE':
        return { verb: 'played NOPE!', tone: 'danger' };
      case 'PASS_NOPE':
        return { verb: 'passed Nope', tone: 'neutral' };
      case 'RESOLVE_PENDING':
        return { verb: 'resolved action', tone: 'neutral' };
      case 'GIVE_FAVOR_CARD':
        return { verb: 'handed over a card', tone: 'neutral' };
      case 'INSERT_KITTEN':
        return { verb: 're-buried the Kitten', tone: 'special' };
      default:
        return null;
    }
  },
  formatLog: (events) => formatEkLog(events),
  renderBoard: EkBoard,
  renderSettings: EkSettings,
};

