import {
  RANK_INDEX,
  SUITS,
  createDeck,
  dealEvenly,
  shuffleCards,
  sortHand,
  type Card,
  type Suit,
} from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface SatteSuitPile {
  low: number; // 0 if unopened, else lowest rank index placed (1..7)
  high: number; // 0 if unopened, else highest rank index placed (7..13)
}

export interface SatteState {
  piles: Record<Suit, SatteSuitPile>;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; hand: Card[] }>;
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export interface SattePublicView {
  piles: Record<Suit, SatteSuitPile>;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; cardCount: number }>;
  myHand: Card[];
  playableIds: string[];
  currentTurnPlayerId: string | null;
  winnerId: string | null;
}

export type SatteAction = { type: 'PLAY'; cardId: string } | { type: 'PASS' };

export function isSatteCardPlayable(piles: Record<Suit, SatteSuitPile>, card: Card): boolean {
  const rank = RANK_INDEX[card.rank];
  const heartsOpen = piles.H.low > 0;
  if (!heartsOpen) {
    return card.suit === 'H' && rank === 7;
  }
  const pile = piles[card.suit];
  if (pile.low === 0) return rank === 7;
  return rank === pile.low - 1 || rank === pile.high + 1;
}

export function createInitialSatteState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): SatteState {
  const deck = shuffleCards(createDeck(1), rng);
  const hands = dealEvenly(deck, roomPlayers.length).map((h) => sortHand(h));
  const players = roomPlayers.map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: hands[i],
  }));
  let starter = 0;
  for (let i = 0; i < players.length; i++) {
    if (players[i].hand.some((c) => c.suit === 'H' && c.rank === '7')) {
      starter = i;
      break;
    }
  }
  return {
    piles: {
      S: { low: 0, high: 0 },
      H: { low: 0, high: 0 },
      D: { low: 0, high: 0 },
      C: { low: 0, high: 0 },
    },
    players,
    currentTurnIndex: starter,
    winnerId: null,
    seq: 0,
  };
}

export function reduceSatte(
  state: SatteState,
  action: SatteAction,
  senderPlayerId: string,
  now = Date.now()
): { state: SatteState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const playable = active.hand.filter((c) => isSatteCardPlayable(state.piles, c));

  if (action.type === 'PASS') {
    if (playable.length > 0) {
      return { state, error: 'You have a playable card — passing is not allowed!' };
    }
    return {
      state: { ...state, currentTurnIndex: (pIdx + 1) % state.players.length, seq: state.seq + 1 },
      events: [{ id: `satte_pass_${state.seq + 1}_${now}`, type: 'SATTE_PASS', payload: { playerId: senderPlayerId }, timestamp: now }],
    };
  }

  const card = active.hand.find((c) => c.id === action.cardId);
  if (!card || !isSatteCardPlayable(state.piles, card)) {
    return { state, error: 'That card cannot be played right now.' };
  }

  const rank = RANK_INDEX[card.rank];
  const piles: Record<Suit, SatteSuitPile> = {
    S: { ...state.piles.S },
    H: { ...state.piles.H },
    D: { ...state.piles.D },
    C: { ...state.piles.C },
  };
  const pile = piles[card.suit];
  if (pile.low === 0) {
    pile.low = 7;
    pile.high = 7;
  } else if (rank === pile.low - 1) {
    pile.low = rank;
  } else {
    pile.high = rank;
  }

  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : p
  );
  const winnerId = players[pIdx].hand.length === 0 ? senderPlayerId : null;
  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      piles,
      players,
      currentTurnIndex: winnerId ? pIdx : (pIdx + 1) % players.length,
      winnerId,
      seq,
    },
    events: [{ id: `satte_play_${seq}_${now}`, type: 'SATTE_PLAY', payload: { playerId: senderPlayerId, card: `${card.rank}${card.suit}` }, timestamp: now }],
  };
}

export function projectSatte(state: SatteState, playerId: string): SattePublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    piles: state.piles,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
    })),
    myHand: me ? me.hand : [],
    playableIds: me ? me.hand.filter((c) => isSatteCardPlayable(state.piles, c)).map((c) => c.id) : [],
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    winnerId: state.winnerId,
  };
}

export const ALL_SUITS = SUITS;

