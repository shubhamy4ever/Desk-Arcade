import {
  RANK_POWER,
  createDeck,
  shuffleCards,
  sortHand,
  type Card,
  type Suit,
} from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface DehlaConfig {
  trumpMode: 'first-void' | 'announced';
}

export const DEFAULT_DEHLA_CONFIG: DehlaConfig = { trumpMode: 'first-void' };

export interface DehlaState {
  config: DehlaConfig;
  deck: Card[];
  trump: Suit | null;
  phase: 'pick-trump' | 'playing' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; hand: Card[] }>;
  currentTurnIndex: number;
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  centerPile: Card[];
  lastTrickWinnerId: string | null;
  capturedTens: [number, number];
  capturedTricks: [number, number];
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
  seq: number;
}

export type DehlaAction =
  | { type: 'PICK_TRUMP'; suit: Suit }
  | { type: 'PLAY'; cardId: string };

export interface DehlaPublicView {
  config: DehlaConfig;
  trump: Suit | null;
  phase: DehlaState['phase'];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; cardCount: number }>;
  myHand: Card[];
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  centerPileCount: number;
  capturedTens: [number, number];
  capturedTricks: [number, number];
  currentTurnPlayerId: string | null;
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
}

function getTrickWinner(trick: Array<{ playerId: string; card: Card }>, ledSuit: Suit, trump: Suit | null): string {
  let best = trick[0];
  for (const e of trick.slice(1)) {
    const et = trump !== null && e.card.suit === trump;
    const bt = trump !== null && best.card.suit === trump;
    if (et && !bt) best = e;
    else if (et && bt && RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank]) best = e;
    else if (!et && !bt && e.card.suit === ledSuit && (best.card.suit !== ledSuit || RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank])) {
      best = e;
    }
  }
  return best.playerId;
}

export function createInitialDehlaState(
  roomPlayers: RoomPlayer[],
  config: DehlaConfig = DEFAULT_DEHLA_CONFIG,
  rng: () => number = Math.random
): DehlaState {
  const safe: DehlaConfig = { ...DEFAULT_DEHLA_CONFIG, ...config };
  const deck = shuffleCards(createDeck(1), rng);
  const players = roomPlayers.slice(0, 4).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
    hand: sortHand(deck.splice(0, 5), true),
  }));
  return {
    config: safe,
    deck,
    trump: null,
    phase: safe.trumpMode === 'announced' ? 'pick-trump' : 'playing',
    players,
    currentTurnIndex: 0,
    trick: [],
    ledSuit: null,
    centerPile: [],
    lastTrickWinnerId: null,
    capturedTens: [0, 0],
    capturedTricks: [0, 0],
    winnerId: null,
    winningTeam: null,
    seq: 0,
  };
}

export function reduceDehla(
  state: DehlaState,
  action: DehlaAction,
  senderPlayerId: string,
  _now = Date.now()
): { state: DehlaState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'PICK_TRUMP') {
    if (state.phase !== 'pick-trump') return { state, error: 'Trump already set.' };
    // Deal remaining cards in batches of 4
    const deck = [...state.deck];
    const players = state.players.map((p) => ({
      ...p,
      hand: sortHand([...p.hand, ...deck.splice(0, 8)], true),
    }));
    return {
      state: { ...state, deck, players, trump: action.suit, phase: 'playing', seq: state.seq + 1 },
    };
  }

  if (state.phase !== 'playing') return { state, error: 'Pick trump suit first.' };
  const card = active.hand.find((c) => c.id === action.cardId);
  if (!card) return { state, error: 'Card not in hand.' };
  if (state.ledSuit && card.suit !== state.ledSuit && active.hand.some((c) => c.suit === state.ledSuit)) {
    return { state, error: `Must follow led suit (${state.ledSuit}).` };
  }

  let trump = state.trump;
  if (!trump && state.config.trumpMode === 'first-void' && state.ledSuit && card.suit !== state.ledSuit) {
    trump = card.suit;
  }

  let players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : { ...p }
  );
  let deck = [...state.deck];
  const trick = [...state.trick, { playerId: senderPlayerId, card }];
  const ledSuit = state.ledSuit ?? card.suit;
  const seq = state.seq + 1;

  if (trick.length < players.length) {
    return {
      state: { ...state, players, deck, trump, trick, ledSuit, currentTurnIndex: (pIdx + 1) % players.length, seq },
    };
  }

  const twId = getTrickWinner(trick, ledSuit, trump);
  const twIdx = players.findIndex((p) => p.id === twId);
  const team = players[twIdx].team;
  let centerPile = [...state.centerPile, ...trick.map((t) => t.card)];
  const capturedTens: [number, number] = [...state.capturedTens];
  const capturedTricks: [number, number] = [...state.capturedTricks];

  // Same player winning 2 consecutive tricks captures center pile (or final trick)
  const handsEmpty = players.every((p) => p.hand.length === 0) && deck.length === 0;
  if (state.lastTrickWinnerId === twId || handsEmpty) {
    capturedTens[team] += centerPile.filter((c) => c.rank === '10').length;
    capturedTricks[team] += Math.floor(centerPile.length / 4);
    centerPile = [];
  }

  // Deal next batch of 4 after initial 5-card tricks finish if deck still has cards
  if (players.every((p) => p.hand.length === 0) && deck.length >= 16) {
    players = players.map((p) => ({
      ...p,
      hand: sortHand([...p.hand, ...deck.splice(0, 4)], true),
    }));
  }

  const done = players.every((p) => p.hand.length === 0) && deck.length === 0;
  let winningTeam: 0 | 1 | null = null;
  let winnerId: string | null = null;
  if (done) {
    winningTeam =
      capturedTens[0] !== capturedTens[1]
        ? capturedTens[0] > capturedTens[1] ? 0 : 1
        : capturedTricks[0] >= capturedTricks[1] ? 0 : 1;
    winnerId = players.find((p) => p.team === winningTeam)?.id ?? null;
  }

  return {
    state: {
      ...state,
      deck,
      trump,
      players,
      trick: [],
      ledSuit: null,
      centerPile,
      lastTrickWinnerId: twId,
      capturedTens,
      capturedTricks,
      currentTurnIndex: twIdx,
      phase: done ? 'finished' : 'playing',
      winnerId,
      winningTeam,
      seq,
    },
  };
}

export function projectDehla(state: DehlaState, playerId: string): DehlaPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    config: state.config,
    trump: state.trump,
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: p.team,
      cardCount: p.hand.length,
    })),
    myHand: me ? me.hand : [],
    trick: state.trick,
    ledSuit: state.ledSuit,
    centerPileCount: state.centerPile.length,
    capturedTens: state.capturedTens,
    capturedTricks: state.capturedTricks,
    currentTurnPlayerId: state.phase === 'finished' ? null : state.players[state.currentTurnIndex]?.id ?? null,
    winnerId: state.winnerId,
    winningTeam: state.winningTeam,
  };
}

