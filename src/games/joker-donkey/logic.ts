import {
  createDeck,
  dealEvenly,
  shuffleCards,
  sortByRank,
  type Card,
} from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface JokerDonkeyConfig {
  donkeyLetters: boolean;
}

export const DEFAULT_JOKER_CONFIG: JokerDonkeyConfig = {
  donkeyLetters: true,
};

export interface JokerPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  letters: number; // D-O-N-K-E-Y count
}

export interface JokerDonkeyState {
  config: JokerDonkeyConfig;
  players: JokerPlayerInternal[];
  currentTurnIndex: number;
  loserId: string | null;
  winnerId: string | null;
  seq: number;
}

export interface JokerPublicView {
  config: JokerDonkeyConfig;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    cardCount: number;
    letters: number;
  }>;
  myHand: Card[];
  currentTurnPlayerId: string | null;
  targetPlayerId: string | null;
  targetCardCount: number;
  loserId: string | null;
  winnerId: string | null;
}

export type JokerAction = { type: 'PICK_INDEX'; index: number };

function stripPairs(hand: Card[]): Card[] {
  const byRank = new Map<string, Card[]>();
  for (const c of hand) {
    const key = c.joker ? '__JOKER__' : c.rank;
    const arr = byRank.get(key) || [];
    arr.push(c);
    byRank.set(key, arr);
  }
  const remain: Card[] = [];
  for (const [key, cards] of byRank.entries()) {
    if (key === '__JOKER__' || cards.length % 2 === 1) {
      remain.push(cards[cards.length - 1]);
    }
  }
  return sortByRank(remain);
}

function getNextWithCardsIdx(players: JokerPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx + step) % players.length;
    if (players[idx].hand.length > 0) return idx;
  }
  return fromIdx;
}

export function createInitialJokerState(
  roomPlayers: RoomPlayer[],
  config: JokerDonkeyConfig = DEFAULT_JOKER_CONFIG,
  rng: () => number = Math.random
): JokerDonkeyState {
  const deck = shuffleCards(createDeck(1, 1), rng); // 52 + 1 lone Joker
  const hands = dealEvenly(deck, roomPlayers.length).map((h) => stripPairs(h));
  const players: JokerPlayerInternal[] = roomPlayers.map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: hands[i],
    letters: 0,
  }));

  const firstActive = players.findIndex((p) => p.hand.length > 0);
  return {
    config: { ...DEFAULT_JOKER_CONFIG, ...config },
    players,
    currentTurnIndex: firstActive === -1 ? 0 : firstActive,
    loserId: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceJoker(
  state: JokerDonkeyState,
  action: JokerAction,
  senderPlayerId: string,
  now = Date.now()
): { state: JokerDonkeyState; events?: GameEvent[]; error?: string } {
  if (state.loserId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const targetIdx = getNextWithCardsIdx(state.players, pIdx);
  if (targetIdx === pIdx) return { state, error: 'No target player.' };
  const target = state.players[targetIdx];
  if (action.index < 0 || action.index >= target.hand.length) {
    return { state, error: 'Invalid card index.' };
  }

  // Shuffle target's hidden hand slightly and pick requested index
  const targetHand = [...target.hand];
  const [picked] = targetHand.splice(action.index, 1);
  const nextPlayers = state.players.map((p, i) => {
    if (i === targetIdx) return { ...p, hand: targetHand };
    if (i === pIdx) return { ...p, hand: stripPairs([...p.hand, picked]) };
    return { ...p, hand: [...p.hand] };
  });

  const stillIn = nextPlayers.filter((p) => p.hand.length > 0);
  let loserId: string | null = null;
  let winnerId: string | null = null;
  if (stillIn.length <= 1) {
    const loser = stillIn[0] || nextPlayers.find((p) => p.hand.some((c) => c.joker)) || nextPlayers[0];
    loserId = loser.id;
    winnerId = nextPlayers.find((p) => p.id !== loser.id)?.id ?? loser.id;
    const loserIdx = nextPlayers.findIndex((p) => p.id === loser.id);
    if (loserIdx !== -1 && state.config.donkeyLetters) {
      nextPlayers[loserIdx].letters += 1;
    }
  }

  const nextTurn = loserId ? pIdx : getNextWithCardsIdx(nextPlayers, pIdx);
  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      players: nextPlayers,
      currentTurnIndex: nextTurn,
      loserId,
      winnerId,
      seq,
    },
    events: [
      {
        id: `joker_${seq}_${now}`,
        type: picked.joker ? 'JOKER_PICKED' : 'JOKER_DRAW',
        payload: { playerId: senderPlayerId, fromId: target.id, gotPair: nextPlayers[pIdx].hand.length < state.players[pIdx].hand.length },
        timestamp: now,
      },
    ],
  };
}

export function projectJoker(state: JokerDonkeyState, playerId: string): JokerPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const targetIdx = getNextWithCardsIdx(state.players, state.currentTurnIndex);
  const target = state.players[targetIdx];
  return {
    config: state.config,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      letters: p.letters,
    })),
    myHand: me ? me.hand : [],
    currentTurnPlayerId: state.loserId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    targetPlayerId: state.loserId ? null : target?.id ?? null,
    targetCardCount: state.loserId ? 0 : target?.hand.length ?? 0,
    loserId: state.loserId,
    winnerId: state.winnerId,
  };
}

