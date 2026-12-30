import {
  RANK_POINTS,
  createDeck,
  shuffleCards,
  sortByRank,
  type Card,
} from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface LeastCountConfig {
  handSize: 5 | 7;
  showCutoff: boolean;
  mode: 'single' | 'elimination-100';
}

export const DEFAULT_LEAST_CONFIG: LeastCountConfig = {
  handSize: 5,
  showCutoff: true,
  mode: 'single',
};

export interface LCPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  totalScore: number;
  eliminated: boolean;
}

export interface LeastCountState {
  config: LeastCountConfig;
  deck: Card[];
  discard: Card[];
  lastDiscardBatch: Card[];
  players: LCPlayerInternal[];
  currentTurnIndex: number;
  phase: 'discard' | 'draw' | 'finished';
  pendingDiscard: Card[];
  lastShowInfo: { callerId: string; totals: Record<string, number>; winnerId: string; penaltyApplied: boolean } | null;
  winnerId: string | null;
  seq: number;
}

export interface LeastCountPublicView {
  config: LeastCountConfig;
  deckCount: number;
  discardCount: number;
  topDiscard: Card | null;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    cardCount: number;
    totalScore: number;
    eliminated: boolean;
  }>;
  myHand: Card[];
  myTotal: number;
  currentTurnPlayerId: string | null;
  phase: LeastCountState['phase'];
  lastShowInfo: LeastCountState['lastShowInfo'];
  winnerId: string | null;
}

export type LeastCountAction =
  | { type: 'DISCARD'; cardIds: string[] }
  | { type: 'DRAW'; from: 'deck' | 'discard' }
  | { type: 'SHOW' };

export function handTotal(cards: Card[]): number {
  return cards.reduce((sum, c) => sum + RANK_POINTS[c.rank], 0);
}

export function createInitialLeastCountState(
  roomPlayers: RoomPlayer[],
  config: LeastCountConfig = DEFAULT_LEAST_CONFIG,
  rng: () => number = Math.random
): LeastCountState {
  const safe: LeastCountConfig = { ...DEFAULT_LEAST_CONFIG, ...config };
  const deck = shuffleCards(createDeck(roomPlayers.length >= 5 ? 2 : 1), rng);
  const players: LCPlayerInternal[] = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: sortByRank(deck.splice(0, safe.handSize)),
    totalScore: 0,
    eliminated: false,
  }));
  const firstDiscard = deck.pop()!;
  return {
    config: safe,
    deck,
    discard: [firstDiscard],
    lastDiscardBatch: [firstDiscard],
    players,
    currentTurnIndex: 0,
    phase: 'discard',
    pendingDiscard: [],
    lastShowInfo: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceLeastCount(
  state: LeastCountState,
  action: LeastCountAction,
  senderPlayerId: string,
  now = Date.now()
): { state: LeastCountState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished' || state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'SHOW') {
    if (state.phase !== 'discard') return { state, error: 'Finish drawing first.' };
    const mySum = handTotal(active.hand);
    if (state.config.showCutoff && mySum > 10) {
      return { state, error: `Hand total must be ≤ 10 to call SHOW (yours is ${mySum}).` };
    }
    const totals: Record<string, number> = {};
    for (const p of state.players) {
      if (!p.eliminated) totals[p.id] = handTotal(p.hand);
    }
    const others = state.players.filter((p) => !p.eliminated && p.id !== senderPlayerId);
    const someoneBeatOrTied = others.some((p) => totals[p.id] <= mySum);
    const sorted = [...state.players].filter((p) => !p.eliminated).sort((a, b) => totals[a.id] - totals[b.id]);
    const roundWinnerId = someoneBeatOrTied
      ? sorted.find((p) => p.id !== senderPlayerId)?.id || sorted[0].id
      : senderPlayerId;

    const players = state.players.map((p) => {
      if (p.eliminated) return p;
      const add = p.id === senderPlayerId ? (someoneBeatOrTied ? mySum + 25 : 0) : totals[p.id];
      const nextScore = p.totalScore + add;
      return { ...p, totalScore: nextScore, eliminated: state.config.mode === 'elimination-100' && nextScore >= 100 };
    });

    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        players,
        phase: 'finished',
        lastShowInfo: { callerId: senderPlayerId, totals, winnerId: roundWinnerId, penaltyApplied: someoneBeatOrTied },
        winnerId: roundWinnerId,
        seq,
      },
      events: [
        {
          id: `lc_show_${seq}_${now}`,
          type: 'LC_SHOW',
          payload: { callerId: senderPlayerId, winnerId: roundWinnerId, penalty: someoneBeatOrTied },
          timestamp: now,
        },
      ],
    };
  }

  if (action.type === 'DISCARD') {
    if (state.phase !== 'discard') return { state, error: 'Draw a card now.' };
    const unique = Array.from(new Set(action.cardIds));
    if (unique.length === 0) return { state, error: 'Select 1 or more cards of the same rank.' };
    const cards = unique.map((id) => active.hand.find((c) => c.id === id)).filter(Boolean) as Card[];
    if (cards.length !== unique.length) return { state, error: 'Invalid card selection.' };
    const rank = cards[0].rank;
    if (cards.some((c) => c.rank !== rank)) {
      return { state, error: 'All discarded cards must share the same rank.' };
    }
    const dropSet = new Set(unique);
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, hand: p.hand.filter((c) => !dropSet.has(c.id)) } : p
    );
    return {
      state: {
        ...state,
        players,
        pendingDiscard: cards,
        phase: 'draw',
        seq: state.seq + 1,
      },
    };
  }

  // DRAW
  if (state.phase !== 'draw') return { state, error: 'Discard first.' };
  const deck = [...state.deck];
  let discard = [...state.discard];
  let drawn: Card | undefined;

  if (action.from === 'discard' && discard.length > 0) {
    drawn = discard.pop();
  } else {
    if (deck.length === 0 && discard.length > 0) {
      deck.push(...shuffleCards(discard));
      discard = [];
    }
    drawn = deck.pop();
  }
  if (!drawn) return { state, error: 'No cards left to draw.' };

  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: sortByRank([...p.hand, drawn!]) } : p
  );
  discard = [...discard, ...state.pendingDiscard];
  const nextTurn = (pIdx + 1) % players.length;

  return {
    state: {
      ...state,
      deck,
      discard,
      lastDiscardBatch: state.pendingDiscard,
      pendingDiscard: [],
      players,
      currentTurnIndex: nextTurn,
      phase: 'discard',
      seq: state.seq + 1,
    },
  };
}

export function projectLeastCount(state: LeastCountState, playerId: string): LeastCountPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    config: state.config,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
    topDiscard: state.discard[state.discard.length - 1] ?? null,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      totalScore: p.totalScore,
      eliminated: p.eliminated,
    })),
    myHand: me ? me.hand : [],
    myTotal: me ? handTotal(me.hand) : 0,
    currentTurnPlayerId: state.phase === 'finished' ? null : state.players[state.currentTurnIndex]?.id ?? null,
    phase: state.phase,
    lastShowInfo: state.lastShowInfo,
    winnerId: state.winnerId,
  };
}

