import {
  RANK_POWER,
  createDeck,
  shuffleCards,
  sortHand,
  type Card,
  type Suit,
} from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface CourtPieceState {
  phase: 'pick-trump' | 'playing' | 'finished';
  deck: Card[];
  trump: Suit | null;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; hand: Card[] }>;
  currentTurnIndex: number;
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  tricksWon: [number, number];
  streakTeam: 0 | 1 | null;
  streakCount: number;
  sarBonus: boolean;
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
  seq: number;
}

export type CourtPieceAction =
  | { type: 'PICK_TRUMP'; suit: Suit }
  | { type: 'PLAY'; cardId: string };

export interface CourtPiecePublicView {
  phase: CourtPieceState['phase'];
  trump: Suit | null;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; cardCount: number }>;
  myHand: Card[];
  trick: Array<{ playerId: string; card: Card }>;
  ledSuit: Suit | null;
  tricksWon: [number, number];
  sarBonus: boolean;
  currentTurnPlayerId: string | null;
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
}

export function createInitialCourtPieceState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): CourtPieceState {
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
    phase: 'pick-trump',
    deck,
    trump: null,
    players,
    currentTurnIndex: 0,
    trick: [],
    ledSuit: null,
    tricksWon: [0, 0],
    streakTeam: null,
    streakCount: 0,
    sarBonus: false,
    winnerId: null,
    winningTeam: null,
    seq: 0,
  };
}

export function reduceCourtPiece(
  state: CourtPieceState,
  action: CourtPieceAction,
  senderPlayerId: string
): { state: CourtPieceState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'PICK_TRUMP') {
    if (state.phase !== 'pick-trump') return { state, error: 'Trump already chosen.' };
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

  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : p
  );
  const trick = [...state.trick, { playerId: senderPlayerId, card }];
  const ledSuit = state.ledSuit ?? card.suit;
  if (trick.length < players.length) {
    return {
      state: { ...state, players, trick, ledSuit, currentTurnIndex: (pIdx + 1) % players.length, seq: state.seq + 1 },
    };
  }

  // Resolve trick
  let best = trick[0];
  for (const e of trick.slice(1)) {
    const et = state.trump !== null && e.card.suit === state.trump;
    const bt = state.trump !== null && best.card.suit === state.trump;
    if (et && !bt) best = e;
    else if (et && bt && RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank]) best = e;
    else if (!et && !bt && e.card.suit === ledSuit && (best.card.suit !== ledSuit || RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank])) {
      best = e;
    }
  }
  const twIdx = players.findIndex((p) => p.id === best.playerId);
  const team = players[twIdx].team;
  const tricksWon: [number, number] = [...state.tricksWon];
  tricksWon[team] += 1;

  const streakCount = state.streakTeam === team ? state.streakCount + 1 : 1;
  const sarBonus = streakCount >= 7;
  const winningTeam: 0 | 1 | null = tricksWon[0] >= 7 ? 0 : tricksWon[1] >= 7 ? 1 : null;
  const winnerId = winningTeam !== null ? players.find((p) => p.team === winningTeam)?.id ?? null : null;

  return {
    state: {
      ...state,
      players,
      trick: [],
      ledSuit: null,
      tricksWon,
      streakTeam: team,
      streakCount,
      sarBonus,
      currentTurnIndex: twIdx,
      phase: winningTeam !== null ? 'finished' : 'playing',
      winningTeam,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectCourtPiece(state: CourtPieceState, playerId: string): CourtPiecePublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    trump: state.trump,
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
    tricksWon: state.tricksWon,
    sarBonus: state.sarBonus,
    currentTurnPlayerId: state.phase === 'finished' ? null : state.players[state.currentTurnIndex]?.id ?? null,
    winnerId: state.winnerId,
    winningTeam: state.winningTeam,
  };
}

