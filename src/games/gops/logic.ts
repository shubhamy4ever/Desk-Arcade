import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export function cardLabel(v: number): string {
  if (v === 1) return 'A';
  if (v === 11) return 'J';
  if (v === 12) return 'Q';
  if (v === 13) return 'K';
  return String(v);
}

export interface GopsPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: number[]; // remaining bid cards 1..13
  score: number;
  wonPrizes: number[];
}

export interface GopsLastReveal {
  prizeValue: number;
  potTotal: number;
  bids: Record<string, number>;
  winnerId: string | null; // null = tie (pot carries over!)
  banner: string;
}

export interface GopsState {
  round: number;
  prizeDeck: number[]; // shuffled remaining Diamonds 1..13
  currentPrize: number | null;
  potTotal: number; // carried-over sum when previous rounds tied
  players: GopsPlayerInternal[];
  pendingBids: Record<string, number>;
  lastReveal: GopsLastReveal | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface GopsPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardsLeft: number;
  score: number;
  hasBid: boolean;
  wonPrizes: number[];
}

export interface GopsPublicView {
  round: number;
  remainingPrizes: number;
  currentPrize: number | null;
  potTotal: number;
  players: GopsPublicPlayer[];
  myHand: number[];
  myBid: number | null;
  lastReveal: GopsLastReveal | null;
  lastBanner: string;
  winnerId: string | null;
}

export type GopsAction = { type: 'BID'; card: number };

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `gp_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

export function createInitialGopsState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): GopsState {
  const prizeDeck = shuffleCards(
    Array.from({ length: 13 }, (_, i) => i + 1),
    rng
  );
  const firstPrize = prizeDeck.pop()!;
  const players: GopsPlayerInternal[] = roomPlayers.slice(0, 4).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    hand: Array.from({ length: 13 }, (_, i) => i + 1),
    score: 0,
    wonPrizes: [],
  }));

  return {
    round: 1,
    prizeDeck,
    currentPrize: firstPrize,
    potTotal: firstPrize,
    players,
    pendingBids: {},
    lastReveal: null,
    lastBanner: `Bid secretly for ♦${cardLabel(firstPrize)} (${firstPrize} pts)!`,
    winnerId: null,
    seq: 1,
  };
}

export function reduceGops(
  state: GopsState,
  action: GopsAction,
  senderPlayerId: string
): { state: GopsState; events?: GameEvent[]; error?: string } {
  if (state.winnerId || state.currentPrize === null) {
    return { state, error: 'Match finished.' };
  }
  const player = state.players.find((p) => p.id === senderPlayerId);
  if (!player) return { state, error: 'Unknown player.' };
  if (action.type !== 'BID') return { state, error: 'Unknown action.' };
  if (state.pendingBids[senderPlayerId] !== undefined) {
    return { state, error: 'You already locked in your bid this round.' };
  }
  if (!player.hand.includes(action.card)) {
    return { state, error: 'You already played that card.' };
  }

  const nextBids = { ...state.pendingBids, [senderPlayerId]: action.card };
  const seq = state.seq + 1;

  // Wait until ALL players have locked in their simultaneous secret bid
  if (Object.keys(nextBids).length < state.players.length) {
    return {
      state: {
        ...state,
        pendingBids: nextBids,
        lastBanner: `${Object.keys(nextBids).length}/${state.players.length} players locked in bids...`,
        seq,
      },
    };
  }

  // Reveal all bids!
  const entries = state.players.map((p) => ({ player: p, bid: nextBids[p.id] }));
  const maxBid = Math.max(...entries.map((e) => e.bid));
  const winners = entries.filter((e) => e.bid === maxBid);
  const prizeWon = state.potTotal;
  const prizeWinner = winners.length === 1 ? winners[0].player : null;

  const nextPlayers = state.players.map((p) => {
    const bidCard = nextBids[p.id];
    const nextHand = p.hand.filter((c) => c !== bidCard);
    if (prizeWinner && p.id === prizeWinner.id) {
      return {
        ...p,
        hand: nextHand,
        score: p.score + prizeWon,
        wonPrizes: [...p.wonPrizes, state.currentPrize!],
      };
    }
    return { ...p, hand: nextHand };
  });

  const revealBanner = prizeWinner
    ? `♦${cardLabel(state.currentPrize)} won by ${prizeWinner.nickname} (+${prizeWon} pts with ${cardLabel(maxBid)})!`
    : `TIE at ${cardLabel(maxBid)}! Pot (${prizeWon} pts) carries over!`;

  const lastReveal: GopsLastReveal = {
    prizeValue: state.currentPrize,
    potTotal: prizeWon,
    bids: nextBids,
    winnerId: prizeWinner?.id ?? null,
    banner: revealBanner,
  };

  const nextDeck = [...state.prizeDeck];
  const nextPrize = nextDeck.length > 0 ? nextDeck.pop()! : null;

  if (nextPrize === null) {
    const sorted = [...nextPlayers].sort((a, b) => b.score - a.score);
    const champ = sorted[0];
    return {
      state: {
        ...state,
        prizeDeck: [],
        currentPrize: null,
        potTotal: 0,
        players: nextPlayers,
        pendingBids: {},
        lastReveal,
        lastBanner: `🏆 ${champ.nickname} wins GOPS with ${champ.score} pts!`,
        winnerId: champ.id,
        seq,
      },
      events: [makeEvent(seq, 'ROUND_END', { text: revealBanner })],
    };
  }

  const nextPot = prizeWinner ? nextPrize : state.potTotal + nextPrize;
  return {
    state: {
      ...state,
      round: state.round + 1,
      prizeDeck: nextDeck,
      currentPrize: nextPrize,
      potTotal: nextPot,
      players: nextPlayers,
      pendingBids: {},
      lastReveal,
      lastBanner: prizeWinner
        ? `${revealBanner} Next: ♦${cardLabel(nextPrize)}`
        : `🔥 TIE! Pot is now ${nextPot} pts with ♦${cardLabel(nextPrize)}!`,
      seq,
    },
    events: [makeEvent(seq, 'ROUND_END', { text: revealBanner, isTie: !prizeWinner })],
  };
}

export function projectGopsForPlayer(state: GopsState, playerId: string): GopsPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    round: state.round,
    remainingPrizes: state.prizeDeck.length,
    currentPrize: state.currentPrize,
    potTotal: state.potTotal,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardsLeft: p.hand.length,
      score: p.score,
      hasBid: state.pendingBids[p.id] !== undefined,
      wonPrizes: p.wonPrizes,
    })),
    myHand: me ? me.hand : [],
    myBid: state.pendingBids[playerId] ?? null,
    lastReveal: state.lastReveal,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getGopsBotMove(state: GopsState, botId: string): GopsAction | null {
  if (state.winnerId || state.currentPrize === null) return null;
  if (state.pendingBids[botId] !== undefined) return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.hand.length === 0) return null;

  // Smart-ish GOPS strategy: aim near currentPrize (boosted slightly when pot carries over!)
  const targetVal = Math.min(13, state.currentPrize + (state.potTotal > state.currentPrize ? 2 : 0));
  const jitter = Math.floor(Math.random() * 5) - 2;
  const desired = Math.max(1, Math.min(13, targetVal + jitter));
  const best = [...bot.hand].sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
  return { type: 'BID', card: best };
}

export function formatGopsLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return {
      id: e.id,
      text: String(p.text ?? 'Round resolved'),
      tone: p.isTie ? 'warning' : 'info',
      timestamp: e.timestamp,
    };
  });
}

