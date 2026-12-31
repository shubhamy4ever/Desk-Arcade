import React, { useMemo, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_PHASE10_CONFIG,
  canGroupMatchKind,
  createInitialPhase10State,
  findValidPhaseGroups,
  formatPhase10Log,
  getPhase10BotAction,
  getPhaseList,
  projectPhase10,
  reducePhase10,
  type Phase10Action,
  type Phase10Card,
  type Phase10Color,
  type Phase10Config,
  type Phase10PublicView,
  type Phase10State,
} from './logic';

const CARD_BG: Record<Phase10Color | 'wild' | 'skip', string> = {
  red: 'bg-rose-600 border-rose-300/70 text-white',
  blue: 'bg-blue-600 border-blue-300/70 text-white',
  green: 'bg-emerald-600 border-emerald-300/70 text-white',
  yellow: 'bg-amber-400 border-amber-100 text-slate-950',
  wild: 'bg-gradient-to-br from-rose-500 via-amber-400 to-cyan-500 border-white text-slate-950',
  skip: 'bg-slate-800 border-rose-400 text-rose-300',
};

function cardLabel(c: Phase10Card): string {
  if (c.kind === 'wild') return '★';
  if (c.kind === 'skip') return '⊘';
  return String(c.value);
}

function cardStyle(c: Phase10Card): string {
  if (c.kind === 'wild') return CARD_BG.wild;
  if (c.kind === 'skip') return CARD_BG.skip;
  return CARD_BG[c.color];
}

const Phase10Settings: React.FC<GameSettingsProps<Phase10Config>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Match Length</span>
    <div className="flex gap-1">
      {([
        { id: 'quick-5', label: 'Quick 5 Phases' },
        { id: 'classic-10', label: 'Classic 10' },
      ] as const).map((m) => (
        <button
          key={m.id}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ mode: m.id })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.mode === m.id
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  </div>
);

const Phase10Board: React.FC<GameBoardProps<Phase10PublicView, Phase10Action>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [skipPickerFor, setSkipPickerFor] = useState<string | null>(null);
  const me = view.players.find((p) => p.id === myPlayerId);
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId && !view.roundOver;
  const phases = useMemo(() => getPhaseList(view.config), [view.config]);
  const myPhaseReq = me ? phases[Math.min(phases.length - 1, me.phaseNumber - 1)] : null;
  const autoGroups = useMemo(
    () => (me && !me.laidPhase && myPhaseReq ? findValidPhaseGroups(view.myHand, myPhaseReq) : null),
    [me, myPhaseReq, view.myHand]
  );

  const selectedCard =
    selectedIds.length === 1 ? view.myHand.find((c) => c.id === selectedIds[0]) ?? null : null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDiscard = () => {
    if (!selectedCard) return;
    if (selectedCard.kind === 'skip') {
      setSkipPickerFor(selectedCard.id);
      return;
    }
    playSfx('cardPlace');
    dispatch({ type: 'DISCARD', cardId: selectedCard.id });
    setSelectedIds([]);
  };

  return (
    <div className="flex-1 flex flex-col gap-2.5 px-3 pb-4 w-full max-w-xl mx-auto">
      {/* Players & Phase Progress */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1.5 text-xs ${
              p.id === view.currentTurnPlayerId ? 'border-cyan-400 bg-slate-800' : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between gap-1 font-bold" style={{ color: p.color }}>
              <span className="truncate">{p.emoji} {p.nickname}</span>
              <span className="font-mono text-white shrink-0">P{p.phaseNumber}/{view.totalPhases}</span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
              <span>{p.laidPhase ? '✓ Laid' : `${p.cardCount} cards`}</span>
              <span className="font-mono">{p.score} pt</span>
            </div>
          </div>
        ))}
      </div>

      {/* Turn & Banner */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-center space-y-0.5">
        <div className="text-xs font-black uppercase tracking-wide" style={{ color: active?.color || '#22D3EE' }}>
          {view.roundOver
            ? `Round ${view.round} Complete!`
            : isMyTurn
              ? view.turnPhase === 'draw'
                ? 'YOUR TURN — Draw a Card'
                : 'YOUR TURN — Lay Phase / Hit / Discard'
              : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </div>
        <div className="text-[11px] text-slate-300">{view.lastBanner}</div>
        {myPhaseReq && (
          <div className="text-[11px] font-bold text-amber-300">
            Your Goal (P{me?.phaseNumber}): {myPhaseReq.label} {me?.laidPhase ? '✓ DONE' : ''}
          </div>
        )}
      </div>

      {/* Round Over Screen */}
      {view.roundOver ? (
        <div className="glass-panel rounded-3xl p-5 text-center space-y-3">
          <div className="text-base font-black text-amber-300">Scores Updated</div>
          <div className="text-xs text-slate-300">{view.lastRoundSummary}</div>
          {isHost && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'NEXT_ROUND' })}
              className="rounded-2xl bg-cyan-400 hover:bg-cyan-300 px-6 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              Start Round {view.round + 1} →
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Draw & Discard Piles */}
          <div className="flex items-center justify-center gap-5 py-1">
            <button
              type="button"
              disabled={!isMyTurn || view.turnPhase !== 'draw'}
              onClick={() => { playSfx('cardFlip'); dispatch({ type: 'DRAW_DECK' }); }}
              className="w-20 h-26 rounded-2xl border-2 border-slate-600 bg-slate-900 hover:border-cyan-400 disabled:opacity-45 font-black text-xs text-slate-200 cursor-pointer disabled:cursor-default transition"
            >
              DECK
              <div className="font-mono text-base text-cyan-300">{view.deckCount}</div>
            </button>

            <button
              type="button"
              disabled={!isMyTurn || view.turnPhase !== 'draw' || !view.topDiscard || view.topDiscard.kind === 'skip'}
              onClick={() => { playSfx('cardFlip'); dispatch({ type: 'DRAW_DISCARD' }); }}
              className={`w-20 h-26 rounded-2xl border-4 flex flex-col items-center justify-center font-black shadow-xl transition disabled:opacity-55 ${
                view.topDiscard ? cardStyle(view.topDiscard) : 'bg-slate-900 border-slate-700'
              }`}
            >
              <span className="text-3xl leading-none">{view.topDiscard ? cardLabel(view.topDiscard) : '—'}</span>
              <span className="text-[9px] uppercase mt-1 opacity-85">Discard</span>
            </button>
          </div>

          {/* Tabled Phases (clickable to HIT when eligible!) */}
          {view.players.some((p) => p.tabledGroups.length > 0) && (
            <div className="glass-panel rounded-2xl p-2.5 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tabled Phases {me?.laidPhase && selectedCard ? '— Tap a glowing group to HIT!' : ''}
              </div>
              {view.players
                .filter((p) => p.tabledGroups.length > 0)
                .map((p) => (
                  <div key={p.id} className="space-y-1">
                    <div className="text-[10px] font-bold" style={{ color: p.color }}>
                      {p.emoji} {p.nickname}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {p.tabledGroups.map((g) => {
                        const canHit = Boolean(
                          isMyTurn &&
                            view.turnPhase === 'play' &&
                            me?.laidPhase &&
                            selectedCard &&
                            canGroupMatchKind([...g.cards, selectedCard], g.kind, g.cards.length + 1)
                        );
                        return (
                          <button
                            key={g.id}
                            type="button"
                            disabled={!canHit}
                            onClick={() => {
                              if (!selectedCard) return;
                              playSfx('score');
                              dispatch({
                                type: 'HIT',
                                cardId: selectedCard.id,
                                targetPlayerId: p.id,
                                groupId: g.id,
                              });
                              setSelectedIds([]);
                            }}
                            className={`flex items-center gap-0.5 rounded-xl border p-1 transition ${
                              canHit
                                ? 'border-emerald-400 bg-emerald-500/20 cursor-pointer ring-2 ring-emerald-400/50'
                                : 'border-slate-800 bg-slate-950/60 cursor-default'
                            }`}
                          >
                            {g.cards.map((c) => (
                              <span
                                key={c.id}
                                className={`h-7 w-5 rounded border flex items-center justify-center text-[10px] font-black ${cardStyle(c)}`}
                              >
                                {cardLabel(c)}
                              </span>
                            ))}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* Skip Target Picker */}
          {skipPickerFor && (
            <div className="rounded-2xl border border-rose-400/60 bg-rose-500/15 p-2.5 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="font-bold text-rose-200">Skip who?</span>
              {view.players
                .filter((p) => p.id !== myPlayerId)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playSfx('buzzer');
                      dispatch({ type: 'DISCARD', cardId: skipPickerFor, skipTargetId: p.id });
                      setSkipPickerFor(null);
                      setSelectedIds([]);
                    }}
                    className="rounded-xl border border-rose-400/50 bg-slate-900 px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    {p.emoji} {p.nickname}
                  </button>
                ))}
            </div>
          )}

          {/* Action Strip */}
          {isMyTurn && view.turnPhase === 'play' && (
            <div className="flex flex-wrap gap-2 justify-center">
              {autoGroups && !me?.laidPhase && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('winFanfare');
                    dispatch({ type: 'LAY_PHASE', groups: autoGroups });
                    setSelectedIds([]);
                  }}
                  className="rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
                >
                  ✨ Lay Phase {me?.phaseNumber}!
                </button>
              )}
              <button
                type="button"
                disabled={!selectedCard}
                onClick={handleDiscard}
                className="rounded-xl bg-rose-500 hover:bg-rose-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-black text-white cursor-pointer disabled:cursor-not-allowed"
              >
                {selectedCard ? `Discard ${cardLabel(selectedCard)}` : 'Select 1 card to Discard / Hit'}
              </button>
            </div>
          )}

          {/* My Hand */}
          <div className="flex gap-1.5 overflow-x-auto pt-2 pb-2 px-1">
            {view.myHand.map((card) => {
              const selected = selectedIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => toggleSelect(card.id)}
                  className={`shrink-0 w-12 h-18 rounded-xl border-2 flex flex-col items-center justify-center font-black transition cursor-pointer ${cardStyle(card)} ${
                    selected ? '-translate-y-2.5 ring-2 ring-cyan-300 shadow-lg' : 'opacity-95'
                  }`}
                >
                  <span className="text-lg leading-none">{cardLabel(card)}</span>
                  {card.kind === 'wild' && <span className="text-[8px] font-black">WILD</span>}
                  {card.kind === 'skip' && <span className="text-[8px] font-black">SKIP</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export const phase10Plugin: GamePlugin<
  Phase10State,
  Phase10PublicView,
  Phase10Action,
  Phase10Config
> = {
  id: 'phase-10',
  name: 'Phase 10',
  tagline: 'Rummy-style phase race — build sets, runs & colour flushes to win!',
  category: 'cards',
  playStyle: 'silent',
  avgMinutes: 6,
  passAndPlayReady: true,
  partyCupEligible: false,
  rulesSummary: [
    'Draw 1 card (Deck or Discard), then optionally lay your current Phase or Hit onto tabled Phases.',
    'Discard 1 card to end your turn (Skip cards make a rival miss their turn; Wilds substitute anything).',
    'Complete your Phase to advance; lowest penalty score among players finishing the final Phase wins!',
    'Modes: Quick 5 Phases (fast desk play) or Classic 10 Phases.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🔟',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_PHASE10_CONFIG,
  createInitialState: createInitialPhase10State,
  reduce: (s, a, id) => reducePhase10(s, a, id),
  projectForPlayer: projectPhase10,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId || s.roundOver ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotAction: getPhase10BotAction,
  getBotMove: (s, id) => getPhase10BotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getPhase10BotAction(s, id, 'normal'),
  formatLog: (events) => formatPhase10Log(events),
  renderBoard: Phase10Board,
  renderSettings: Phase10Settings,
};

