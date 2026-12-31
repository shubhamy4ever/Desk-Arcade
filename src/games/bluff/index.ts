import type { GameLogEntry } from '../../types/protocol';
import type { GamePlugin } from '../types';
import {
  DEFAULT_BLUFF_CONFIG,
  SUIT_SYMBOL,
  createInitialBluffState,
  projectBluffForPlayer,
  reduceBluff,
  type BluffAction,
  type BluffConfig,
  type BluffPublicView,
  type BluffRevealInfo,
  type BluffState,
} from './logic';
import { BluffBoard } from './BluffBoard';
import { BluffSettings } from './BluffSettings';

export const bluffPlugin: GamePlugin<
  BluffState,
  BluffPublicView,
  BluffAction,
  BluffConfig
> = {
  id: 'bluff',
  name: 'Bluff',
  tagline: 'Drop cards face-down, poker-face your claim, catch liars',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Start a round by dropping 1–4 cards face-down and claiming any rank.',
    'On your turn, add 1–4 cards claiming the same rank, Pass, or Call Bluff.',
    'Caught bluffing = bluffer picks up the pile; honest play = challenger takes it.',
    'If all other players pass, the pile burns. Empty your hand & survive a call to win.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🃏',
  accentColor: '#F43F5E',
  defaultConfig: DEFAULT_BLUFF_CONFIG,
  createInitialState: createInitialBluffState,
  reduce: (state, action, senderPlayerId) =>
    reduceBluff(state, action, senderPlayerId),
  projectForPlayer: projectBluffForPlayer,
  getWinnerId: (state) => state.winnerId,
  getCurrentTurnPlayerId: (state) =>
    state.phase === 'playing' ? state.players[state.currentTurnIndex]?.id ?? null : null,
  getBotMove: (state, botPlayerId) => {
    if (state.phase === 'reveal') return null;
    const active = state.players[state.currentTurnIndex];
    if (!active || active.id !== botPlayerId || active.hand.length === 0) return null;
    if (state.activeDeclaredRank === null) {
      const card = active.hand[0];
      return { type: 'DROP_CARDS', cardIds: [card.id], declaredRank: card.rank };
    }
    const lastDropper = state.lastDrop
      ? state.players.find((p) => p.id === state.lastDrop!.playerId)
      : null;
    if (lastDropper && lastDropper.hand.length === 0) {
      return Math.random() < 0.5 ? { type: 'CALL_BLUFF' } : { type: 'PASS' };
    }
    const matching = active.hand.filter((c) => c.rank === state.activeDeclaredRank);
    if (matching.length > 0) {
      return { type: 'DROP_CARDS', cardIds: matching.slice(0, 2).map((c) => c.id) };
    }
    if (state.lastDrop && state.lastDrop.playerId !== botPlayerId && Math.random() < 0.25) {
      return { type: 'CALL_BLUFF' };
    }
    return { type: 'PASS' };
  },
  getAutoMove: (state, playerId) => {
    if (state.phase !== 'playing') return null;
    const active = state.players[state.currentTurnIndex];
    if (!active || active.id !== playerId) return null;
    if (state.activeDeclaredRank !== null) {
      return { type: 'PASS' };
    }
    if (active.hand.length > 0) {
      return { type: 'DROP_CARDS', cardIds: [active.hand[0].id], declaredRank: active.hand[0].rank };
    }
    return null;
  },
  getRankings: (state) =>
    [...state.players]
      .sort((a, b) => a.hand.length - b.hand.length)
      .map((p) => p.id),
  describeAction: (prev, action, next) => {
    if (action.type === 'DROP_CARDS') {
      const rank = action.declaredRank ?? prev.activeDeclaredRank ?? next.activeDeclaredRank ?? '?';
      const n = action.cardIds.length;
      const dropper = next.lastDrop
        ? next.players.find((p) => p.id === next.lastDrop!.playerId)
        : undefined;
      const isFinal = Boolean(dropper && dropper.hand.length === 0);
      return {
        verb: `claimed ${n}× ${rank}${isFinal ? ' (final!)' : ''}`,
        tone: isFinal ? 'special' : 'neutral',
      };
    }
    if (action.type === 'CALL_BLUFF') {
      if (next.revealInfo) {
        return next.revealInfo.wasBluff
          ? { verb: 'called BLUFF — CAUGHT!', tone: 'danger' }
          : { verb: 'called BLUFF — HONEST!', tone: 'good' };
      }
      return { verb: 'called BLUFF!', tone: 'special' };
    }
    if (action.type === 'PASS') {
      if (prev.centerPile.length > 0 && next.centerPile.length === 0) {
        return { verb: 'passed — pile burned!', tone: 'special' };
      }
      return { verb: 'passed', tone: 'neutral' };
    }
    if (action.type === 'ADVANCE_AFTER_REVEAL') {
      return { verb: 'started next round', tone: 'neutral' };
    }
    return null;
  },
  formatLog: (events, state) => {
    const entries: GameLogEntry[] = [];
    const byId = new Map(state.players.map((p) => [p.id, p]));
    for (const evt of events) {
      if (evt.type === 'BLUFF_DROP') {
        const p = evt.payload as
          | { playerId?: string; count?: number; declaredRank?: string; isFinalDrop?: boolean }
          | undefined;
        const actor = p?.playerId ? byId.get(p.playerId) : undefined;
        const count = p?.count ?? 1;
        entries.push({
          id: `log_${evt.id}`,
          text: `${actor?.nickname ?? 'Player'} dropped ${count} card${count === 1 ? '' : 's'} as ${p?.declaredRank ?? '?'}${p?.isFinalDrop ? ' (final drop!)' : ''}`,
          tone: p?.isFinalDrop ? 'warning' : 'neutral',
          actorName: actor?.nickname,
          actorColor: actor?.color,
          timestamp: evt.timestamp,
        });
      } else if (evt.type === 'BLUFF_PASS') {
        const p = evt.payload as { playerId?: string } | undefined;
        const actor = p?.playerId ? byId.get(p.playerId) : undefined;
        entries.push({
          id: `log_${evt.id}`,
          text: `${actor?.nickname ?? 'Player'} passed`,
          tone: 'neutral',
          actorName: actor?.nickname,
          actorColor: actor?.color,
          timestamp: evt.timestamp,
        });
      } else if (evt.type === 'BLUFF_BURN') {
        const p = evt.payload as { starterId?: string; count?: number } | undefined;
        const starter = p?.starterId ? byId.get(p.starterId) : undefined;
        entries.push({
          id: `log_${evt.id}`,
          text: `🔥 All passed — ${p?.count ?? 0} cards burned. ${starter?.nickname ?? 'Last player'} starts next.`,
          tone: 'warning',
          actorName: starter?.nickname,
          actorColor: starter?.color,
          timestamp: evt.timestamp,
        });
      } else if (evt.type === 'BLUFF_CAUGHT' || evt.type === 'BLUFF_HONEST') {
        const info = evt.payload as BluffRevealInfo | undefined;
        if (!info) continue;
        const dropper = byId.get(info.dropperId);
        const challenger = byId.get(info.challengerId);
        const loser = byId.get(info.loserId);
        const revealed = info.revealedCards
          .map((c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`)
          .join(' ');
        if (info.wasBluff) {
          entries.push({
            id: `log_${evt.id}`,
            text: `🚨 ${challenger?.nickname ?? 'Challenger'} caught ${dropper?.nickname ?? 'Player'} bluffing! [${revealed}] vs ${info.declaredRank} — ${loser?.nickname ?? 'Bluffer'} takes ${info.pileSize}.`,
            tone: 'danger',
            actorName: challenger?.nickname,
            actorColor: challenger?.color,
            timestamp: evt.timestamp,
          });
        } else {
          entries.push({
            id: `log_${evt.id}`,
            text: `✅ ${dropper?.nickname ?? 'Player'} was honest! [${revealed}] — ${loser?.nickname ?? 'Challenger'} takes ${info.pileSize}.`,
            tone: 'success',
            actorName: dropper?.nickname,
            actorColor: dropper?.color,
            timestamp: evt.timestamp,
          });
        }
      } else if (evt.type === 'BLUFF_WIN') {
        const p = evt.payload as { winnerId?: string } | undefined;
        const winner = p?.winnerId ? byId.get(p.winnerId) : undefined;
        entries.push({
          id: `log_${evt.id}`,
          text: `🏆 ${winner?.nickname ?? 'Player'} emptied their hand and won!`,
          tone: 'success',
          actorName: winner?.nickname,
          actorColor: winner?.color,
          timestamp: evt.timestamp,
        });
      }
    }
    return entries;
  },
  renderBoard: BluffBoard,
  renderSettings: BluffSettings,
};

