import {
  RANK_POWER,
  createDeck,
  shuffleCards,
  type Card,
} from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export const BOOT_ANTE = 10;
export const START_CHIPS = 500;

export interface TeenPattiPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  chips: number;
  seen: boolean;
  packed: boolean;
}

export interface TeenPattiState {
  players: TeenPattiPlayerInternal[];
  pot: number;
  currentStake: number;
  currentTurnIndex: number;
  lastBanner: string | null;
  revealedIds: string[];
  winnerId: string | null;
  seq: number;
}

export interface TeenPattiPublicView {
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    chips: number;
    seen: boolean;
    packed: boolean;
    revealedHand: Card[] | null;
  }>;
  myHand: Card[] | null; // null if still blind
  pot: number;
  currentStake: number;
  currentTurnPlayerId: string | null;
  lastBanner: string | null;
  winnerId: string | null;
  canShow: boolean;
}

export type TeenPattiAction =
  | { type: 'SEE' }
  | { type: 'CHAAL'; raise?: boolean }
  | { type: 'PACK' }
  | { type: 'SHOW' };

/** Evaluate 3-card Teen Patti hand: Trail(6) > PureSeq(5) > Seq(4) > Color(3) > Pair(2) > High(1) */
export function scoreTeenPattiHand(cards: Card[]): number {
  const powers = cards.map((c) => RANK_POWER[c.rank]).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const flush = suits[0] === suits[1] && suits[1] === suits[2];
  const isSeq =
    (powers[0] - 1 === powers[1] && powers[1] - 1 === powers[2]) ||
    (powers[0] === 14 && powers[1] === 3 && powers[2] === 2);
  const tie = powers[0] * 10000 + powers[1] * 100 + powers[2];

  if (powers[0] === powers[1] && powers[1] === powers[2]) return 6_000_000 + tie;
  if (isSeq && flush) return 5_000_000 + tie;
  if (isSeq) return 4_000_000 + tie;
  if (flush) return 3_000_000 + tie;
  if (powers[0] === powers[1] || powers[1] === powers[2]) return 2_000_000 + tie;
  return 1_000_000 + tie;
}

function nextActive(players: TeenPattiPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx + step) % players.length;
    if (!players[idx].packed) return idx;
  }
  return fromIdx;
}

export function createInitialTeenPattiState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): TeenPattiState {
  const deck = shuffleCards(createDeck(1), rng);
  const players = roomPlayers.slice(0, 6).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: deck.splice(0, 3),
    chips: START_CHIPS - BOOT_ANTE,
    seen: false,
    packed: false,
  }));
  return {
    players,
    pot: players.length * BOOT_ANTE,
    currentStake: BOOT_ANTE,
    currentTurnIndex: 0,
    lastBanner: `Boot ante ${BOOT_ANTE} virtual chips in pot!`,
    revealedIds: [],
    winnerId: null,
    seq: 0,
  };
}

export function reduceTeenPatti(
  state: TeenPattiState,
  action: TeenPattiAction,
  senderPlayerId: string
): { state: TeenPattiState; error?: string } {
  if (state.winnerId) return { state, error: 'Hand finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };

  if (action.type === 'SEE') {
    if (state.players[pIdx].packed) return { state, error: 'Already packed.' };
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, seen: true } : p));
    return { state: { ...state, players, seq: state.seq + 1 } };
  }

  if (pIdx !== state.currentTurnIndex) return { state, error: 'Not your turn.' };
  const active = state.players[pIdx];
  const players = state.players.map((p) => ({ ...p }));

  if (action.type === 'PACK') {
    players[pIdx].packed = true;
    const alive = players.filter((p) => !p.packed);
    if (alive.length === 1) {
      const winner = alive[0];
      winner.chips += state.pot;
      return {
        state: {
          ...state,
          players,
          winnerId: winner.id,
          lastBanner: `${winner.nickname} wins ${state.pot} virtual chips!`,
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        players,
        currentTurnIndex: nextActive(players, pIdx),
        lastBanner: `${active.nickname} packed.`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'CHAAL') {
    const base = active.seen ? state.currentStake * 2 : state.currentStake;
    const cost = action.raise ? base * 2 : base;
    const nextStake = action.raise ? state.currentStake * 2 : state.currentStake;
    players[pIdx].chips = Math.max(0, players[pIdx].chips - cost);
    return {
      state: {
        ...state,
        players,
        pot: state.pot + cost,
        currentStake: nextStake,
        currentTurnIndex: nextActive(players, pIdx),
        lastBanner: `${active.nickname} ${action.raise ? 'raised' : 'called'} ${cost} (${active.seen ? 'Seen' : 'Blind'})`,
        seq: state.seq + 1,
      },
    };
  }

  // SHOW (available when 2 active players remain)
  const alive = players.filter((p) => !p.packed);
  if (alive.length !== 2) return { state, error: 'Show is available when 2 players remain.' };
  const sorted = [...alive].sort((a, b) => scoreTeenPattiHand(b.hand) - scoreTeenPattiHand(a.hand));
  const winner = sorted[0];
  winner.chips += state.pot;
  return {
    state: {
      ...state,
      players,
      revealedIds: alive.map((p) => p.id),
      winnerId: winner.id,
      lastBanner: `SHOW! ${winner.nickname} wins ${state.pot} virtual chips!`,
      seq: state.seq + 1,
    },
  };
}

export function projectTeenPatti(state: TeenPattiState, playerId: string): TeenPattiPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const aliveCount = state.players.filter((p) => !p.packed).length;
  return {
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      chips: p.chips,
      seen: p.seen,
      packed: p.packed,
      revealedHand: state.revealedIds.includes(p.id) ? p.hand : null,
    })),
    myHand: me && me.seen ? me.hand : null,
    pot: state.pot,
    currentStake: state.currentStake,
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    canShow: aliveCount === 2,
  };
}

