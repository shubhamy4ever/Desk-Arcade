import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export type UnoColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';
export type UnoValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | '+2' | 'wild' | '+4';

export interface UnoCard {
  id: string;
  color: UnoColor;
  value: UnoValue;
}

export interface UnoConfig {
  stacking: boolean;
  sevenZeroSwap: boolean;
  jumpIn: boolean;
}

export const DEFAULT_UNO_CONFIG: UnoConfig = {
  stacking: true,
  sevenZeroSwap: false,
  jumpIn: false,
};

export interface UnoPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: UnoCard[];
  calledUno: boolean;
}

export interface UnoState {
  config: UnoConfig;
  deck: UnoCard[];
  discard: UnoCard[];
  activeColor: Exclude<UnoColor, 'wild'>;
  players: UnoPlayerInternal[];
  currentTurnIndex: number;
  direction: 1 | -1;
  pendingDraw: number;
  winnerId: string | null;
  seq: number;
}

export interface UnoPublicView {
  config: UnoConfig;
  deckCount: number;
  topCard: UnoCard;
  activeColor: Exclude<UnoColor, 'wild'>;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    cardCount: number;
    calledUno: boolean;
  }>;
  myHand: UnoCard[];
  currentTurnPlayerId: string | null;
  direction: 1 | -1;
  pendingDraw: number;
  winnerId: string | null;
}

export type UnoAction =
  | { type: 'PLAY'; cardId: string; chosenColor?: Exclude<UnoColor, 'wild'> }
  | { type: 'DRAW' }
  | { type: 'CALL_UNO' };

function buildUnoDeck(): UnoCard[] {
  const colors: Array<Exclude<UnoColor, 'wild'>> = ['red', 'blue', 'green', 'yellow'];
  const deck: UnoCard[] = [];
  let id = 0;
  for (const color of colors) {
    deck.push({ id: `u_${id++}`, color, value: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', '+2'] as UnoValue[]) {
      deck.push({ id: `u_${id++}`, color, value: v });
      deck.push({ id: `u_${id++}`, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${id++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u_${id++}`, color: 'wild', value: '+4' });
  }
  return deck;
}

export function canPlayUnoCard(state: UnoState, card: UnoCard): boolean {
  const top = state.discard[state.discard.length - 1];
  if (state.pendingDraw > 0) {
    if (!state.config.stacking) return false;
    return card.value === '+2' || card.value === '+4';
  }
  if (card.color === 'wild') return true;
  return card.color === state.activeColor || card.value === top.value;
}

function drawCards(state: UnoState, count: number): { deck: UnoCard[]; discard: UnoCard[]; drawn: UnoCard[] } {
  const deck = [...state.deck];
  let discard = [...state.discard];
  const drawn: UnoCard[] = [];
  for (let i = 0; i < count; i++) {
    if (deck.length === 0 && discard.length > 1) {
      const top = discard.pop()!;
      deck.push(...shuffleCards(discard));
      discard = [top];
    }
    const c = deck.pop();
    if (c) drawn.push(c);
  }
  return { deck, discard, drawn };
}

export function createInitialUnoState(
  roomPlayers: RoomPlayer[],
  config: UnoConfig = DEFAULT_UNO_CONFIG,
  rng: () => number = Math.random
): UnoState {
  const deck = shuffleCards(buildUnoDeck(), rng);
  const players: UnoPlayerInternal[] = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: deck.splice(0, 7),
    calledUno: false,
  }));
  let top = deck.pop()!;
  while (top.color === 'wild') {
    deck.unshift(top);
    top = deck.pop()!;
  }
  return {
    config: { ...DEFAULT_UNO_CONFIG, ...config },
    deck,
    discard: [top],
    activeColor: top.color,
    players,
    currentTurnIndex: 0,
    direction: 1,
    pendingDraw: 0,
    winnerId: null,
    seq: 0,
  };
}

export function reduceUno(
  state: UnoState,
  action: UnoAction,
  senderPlayerId: string,
  now = Date.now()
): { state: UnoState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };

  if (action.type === 'CALL_UNO') {
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, calledUno: true } : p
    );
    return { state: { ...state, players, seq: state.seq + 1 } };
  }

  const active = state.players[state.currentTurnIndex];
  const top = state.discard[state.discard.length - 1];

  // Jump-In allows exact match out of turn
  let isJumpIn = false;
  if (action.type === 'PLAY' && active.id !== senderPlayerId) {
    const card = state.players[pIdx].hand.find((c) => c.id === action.cardId);
    if (
      state.config.jumpIn &&
      card &&
      card.color !== 'wild' &&
      card.color === top.color &&
      card.value === top.value
    ) {
      isJumpIn = true;
    } else {
      return { state, error: 'Not your turn.' };
    }
  } else if (active.id !== senderPlayerId) {
    return { state, error: 'Not your turn.' };
  }

  const n = state.players.length;
  const advance = (from: number, dir: 1 | -1, steps = 1) =>
    ((from + dir * steps) % n + n) % n;

  if (action.type === 'DRAW') {
    const count = state.pendingDraw > 0 ? state.pendingDraw : 1;
    const { deck, discard, drawn } = drawCards(state, count);
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, hand: [...p.hand, ...drawn], calledUno: false } : p
    );
    return {
      state: {
        ...state,
        deck,
        discard,
        players,
        pendingDraw: 0,
        currentTurnIndex: advance(state.currentTurnIndex, state.direction, 1),
        seq: state.seq + 1,
      },
      events: [
        { id: `uno_draw_${state.seq + 1}_${now}`, type: 'UNO_DRAW', payload: { playerId: senderPlayerId, count }, timestamp: now },
      ],
    };
  }

  const card = state.players[pIdx].hand.find((c) => c.id === action.cardId);
  if (!card) return { state, error: 'Card not in hand.' };
  if (!isJumpIn && !canPlayUnoCard(state, card)) {
    return { state, error: 'Card does not match colour or value.' };
  }

  let players = state.players.map((p, i) =>
    i === pIdx
      ? { ...p, hand: p.hand.filter((c) => c.id !== card.id), calledUno: p.hand.length - 1 === 1 ? p.calledUno : false }
      : p
  );
  const discard = [...state.discard, card];
  const activeColor = card.color === 'wild' ? (action.chosenColor || 'red') : card.color;
  let direction = state.direction;
  let pendingDraw = state.pendingDraw;
  let skipSteps = 1;

  if (card.value === 'reverse') {
    direction = (direction * -1) as 1 | -1;
    if (n === 2) skipSteps = 2;
  } else if (card.value === 'skip') {
    skipSteps = 2;
  } else if (card.value === '+2') {
    pendingDraw += 2;
  } else if (card.value === '+4') {
    pendingDraw += 4;
  } else if (state.config.sevenZeroSwap && card.value === '0') {
    // Rotate hands in direction
    const hands = players.map((p) => p.hand);
    players = players.map((p, i) => ({
      ...p,
      hand: hands[((i - direction) % n + n) % n],
    }));
  } else if (state.config.sevenZeroSwap && card.value === '7') {
    const nextIdx = advance(pIdx, direction, 1);
    const tmp = players[pIdx].hand;
    players[pIdx].hand = players[nextIdx].hand;
    players[nextIdx].hand = tmp;
  }

  const winnerId = players[pIdx].hand.length === 0 ? senderPlayerId : null;
  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      discard,
      activeColor,
      players,
      direction,
      pendingDraw,
      currentTurnIndex: winnerId ? pIdx : advance(pIdx, direction, skipSteps),
      winnerId,
      seq,
    },
    events: [
      { id: `uno_play_${seq}_${now}`, type: 'UNO_PLAY', payload: { playerId: senderPlayerId, card: `${card.color} ${card.value}` }, timestamp: now },
    ],
  };
}

export function projectUno(state: UnoState, playerId: string): UnoPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    config: state.config,
    deckCount: state.deck.length,
    topCard: state.discard[state.discard.length - 1],
    activeColor: state.activeColor,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      calledUno: p.calledUno,
    })),
    myHand: me ? me.hand : [],
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    direction: state.direction,
    pendingDraw: state.pendingDraw,
    winnerId: state.winnerId,
  };
}

