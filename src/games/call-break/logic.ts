import {
  RANK_POWER,
  createDeck,
  shuffleCards,
  sortHand,
  type Card,
  type Suit,
} from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface CallBreakPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  bid: number | null;
  tricksWon: number;
  score: number;
}

export interface CallBreakState {
  phase: 'bidding' | 'playing' | 'finished';
  round: number;
  maxRounds: number;
  players: CallBreakPlayerInternal[];
  currentTurnIndex: number;
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  winnerId: string | null;
  seq: number;
}

export interface CallBreakPublicView {
  phase: CallBreakState['phase'];
  round: number;
  maxRounds: number;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    cardCount: number;
    bid: number | null;
    tricksWon: number;
    score: number;
  }>;
  myHand: Card[];
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  currentTurnPlayerId: string | null;
  winnerId: string | null;
}

export type CallBreakAction =
  | { type: 'BID'; amount: number }
  | { type: 'PLAY'; cardId: string };

function dealRound(players: CallBreakPlayerInternal[], rng: () => number): CallBreakPlayerInternal[] {
  const deck = shuffleCards(createDeck(1), rng);
  return players.map((p, i) => ({
    ...p,
    hand: sortHand(deck.slice(i * 13, (i + 1) * 13), true),
    bid: null,
    tricksWon: 0,
  }));
}

function getWinningEntry(trick: Array<{ playerId: string; card: Card }>, ledSuit: Suit): string {
  let best = trick[0];
  for (const e of trick.slice(1)) {
    const eTrump = e.card.suit === 'S';
    const bTrump = best.card.suit === 'S';
    if (eTrump && !bTrump) best = e;
    else if (eTrump && bTrump && RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank]) best = e;
    else if (!eTrump && !bTrump && e.card.suit === ledSuit && (best.card.suit !== ledSuit || RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank])) {
      best = e;
    }
  }
  return best.playerId;
}

export function getLegalCallBreakCards(state: CallBreakState, player: CallBreakPlayerInternal): Card[] {
  if (!state.ledSuit || state.trick.length === 0) return player.hand;
  const ofSuit = player.hand.filter((c) => c.suit === state.ledSuit);
  if (ofSuit.length > 0) {
    // Must beat highest card of led suit if possible (unless already trumped)
    const trumped = state.trick.some((t) => t.card.suit === 'S') && state.ledSuit !== 'S';
    if (!trumped) {
      const high = Math.max(
        ...state.trick.filter((t) => t.card.suit === state.ledSuit).map((t) => RANK_POWER[t.card.rank])
      );
      const winners = ofSuit.filter((c) => RANK_POWER[c.rank] > high);
      if (winners.length > 0) return winners;
    }
    return ofSuit;
  }
  const spades = player.hand.filter((c) => c.suit === 'S');
  if (spades.length > 0) {
    const highSpade = Math.max(0, ...state.trick.filter((t) => t.card.suit === 'S').map((t) => RANK_POWER[t.card.rank]));
    const beatSpades = spades.filter((c) => RANK_POWER[c.rank] > highSpade);
    if (beatSpades.length > 0) return beatSpades;
  }
  return player.hand;
}

export interface CallBreakConfig {
  rounds: 3 | 5;
}

export const DEFAULT_CALL_BREAK_CONFIG: CallBreakConfig = { rounds: 5 };

export function createInitialCallBreakState(
  roomPlayers: RoomPlayer[],
  rngOrConfig: (() => number) | Partial<CallBreakConfig> = DEFAULT_CALL_BREAK_CONFIG,
  maybeRng?: () => number
): CallBreakState {
  const rng = typeof rngOrConfig === 'function' ? rngOrConfig : maybeRng ?? Math.random;
  const raw = typeof rngOrConfig === 'object' ? rngOrConfig : undefined;
  const maxRounds = raw?.rounds === 3 ? 3 : 5;
  const base: CallBreakPlayerInternal[] = roomPlayers.slice(0, 4).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: [],
    bid: null,
    tricksWon: 0,
    score: 0,
  }));
  return {
    phase: 'bidding',
    round: 1,
    maxRounds,
    players: dealRound(base, rng),
    currentTurnIndex: 0,
    trick: [],
    ledSuit: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceCallBreak(
  state: CallBreakState,
  action: CallBreakAction,
  senderPlayerId: string,
  now = Date.now(),
  rng: () => number = Math.random
): { state: CallBreakState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished' || state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'BID') {
    if (state.phase !== 'bidding') return { state, error: 'Not bidding phase.' };
    if (!Number.isInteger(action.amount) || action.amount < 1 || action.amount > 13) {
      return { state, error: 'Bid must be between 1 and 13.' };
    }
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, bid: action.amount } : p));
    const allBid = players.every((p) => p.bid !== null);
    return {
      state: {
        ...state,
        players,
        phase: allBid ? 'playing' : 'bidding',
        currentTurnIndex: (pIdx + 1) % players.length,
        seq: state.seq + 1,
      },
      events: [{ id: `cb_bid_${state.seq + 1}_${now}`, type: 'CB_BID', payload: { playerId: senderPlayerId, bid: action.amount }, timestamp: now }],
    };
  }

  if (state.phase !== 'playing') return { state, error: 'Finish bidding first.' };
  const legal = getLegalCallBreakCards(state, active);
  const card = legal.find((c) => c.id === action.cardId);
  if (!card) return { state, error: 'Follow suit & beat the highest card when possible.' };

  let players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : { ...p }
  );
  const trick = [...state.trick, { playerId: senderPlayerId, card }];
  const ledSuit = state.ledSuit ?? card.suit;
  const seq = state.seq + 1;

  if (trick.length < players.length) {
    return {
      state: { ...state, players, trick, ledSuit, currentTurnIndex: (pIdx + 1) % players.length, seq },
    };
  }

  const trickWinnerId = getWinningEntry(trick, ledSuit);
  const winnerIdx = players.findIndex((p) => p.id === trickWinnerId);
  players = players.map((p, i) => (i === winnerIdx ? { ...p, tricksWon: p.tricksWon + 1 } : p));

  // Round over when all hands are empty
  if (players.every((p) => p.hand.length === 0)) {
    players = players.map((p) => {
      const bid = p.bid ?? 1;
      const delta = p.tricksWon >= bid ? bid + (p.tricksWon - bid) * 0.1 : -bid;
      return { ...p, score: Math.round((p.score + delta) * 10) / 10 };
    });
    if (state.round >= state.maxRounds) {
      const best = [...players].sort((a, b) => b.score - a.score)[0];
      return {
        state: { ...state, players, trick: [], ledSuit: null, phase: 'finished', winnerId: best.id, seq },
      };
    }
    return {
      state: {
        ...state,
        players: dealRound(players, rng),
        trick: [],
        ledSuit: null,
        round: state.round + 1,
        phase: 'bidding',
        currentTurnIndex: state.round % players.length,
        seq,
      },
    };
  }

  return {
    state: { ...state, players, trick: [], ledSuit: null, currentTurnIndex: winnerIdx, seq },
  };
}

export function projectCallBreak(state: CallBreakState, playerId: string): CallBreakPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      bid: p.bid,
      tricksWon: p.tricksWon,
      score: p.score,
    })),
    myHand: me ? me.hand : [],
    trick: state.trick,
    ledSuit: state.ledSuit,
    currentTurnPlayerId: state.phase === 'finished' ? null : state.players[state.currentTurnIndex]?.id ?? null,
    winnerId: state.winnerId,
  };
}

