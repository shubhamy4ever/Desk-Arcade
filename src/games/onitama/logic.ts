import { shuffleArray } from '../../engines/grid/helpers';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface OnitamaCard {
  name: string;
  // Relative offsets [dr, dc] from Player 0's perspective (moving UP: negative dr)
  moves: Array<[number, number]>;
}

export const ONITAMA_CARDS: OnitamaCard[] = [
  { name: 'Tiger', moves: [[-2, 0], [1, 0]] },
  { name: 'Dragon', moves: [[-1, -2], [-1, 2], [1, -1], [1, 1]] },
  { name: 'Frog', moves: [[0, -2], [-1, -1], [1, 1]] },
  { name: 'Rabbit', moves: [[0, 2], [-1, 1], [1, -1]] },
  { name: 'Crab', moves: [[-1, 0], [0, -2], [0, 2]] },
  { name: 'Elephant', moves: [[-1, -1], [-1, 1], [0, -1], [0, 1]] },
  { name: 'Goose', moves: [[-1, -1], [0, -1], [0, 1], [1, 1]] },
  { name: 'Rooster', moves: [[-1, 1], [0, -1], [0, 1], [1, -1]] },
  { name: 'Monkey', moves: [[-1, -1], [-1, 1], [1, -1], [1, 1]] },
  { name: 'Mantis', moves: [[-1, -1], [-1, 1], [1, 0]] },
  { name: 'Horse', moves: [[-1, 0], [0, -1], [1, 0]] },
  { name: 'Ox', moves: [[-1, 0], [0, 1], [1, 0]] },
  { name: 'Crane', moves: [[-1, 0], [1, -1], [1, 1]] },
  { name: 'Boar', moves: [[-1, 0], [0, -1], [0, 1]] },
  { name: 'Eel', moves: [[-1, -1], [1, -1], [0, 1]] },
  { name: 'Cobra', moves: [[-1, 1], [1, 1], [0, -1]] },
];

export interface OnitamaPiece {
  ownerId: string;
  isMaster: boolean;
}

export interface OnitamaState {
  board: (OnitamaPiece | null)[][]; // 5x5
  players: Array<{ id: string; nickname: string; color: string; emoji: string; seat: 0 | 1 }>;
  hands: Record<string, OnitamaCard[]>; // 2 cards each
  neutralCard: OnitamaCard;
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type OnitamaAction = {
  type: 'MOVE';
  cardIndex: number;
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
};

export function createInitialOnitamaState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): OnitamaState {
  const pair = roomPlayers.slice(0, 2);
  const p0 = pair[0];
  const p1 = pair[1];
  const board: (OnitamaPiece | null)[][] = Array.from({ length: 5 }, () =>
    Array<OnitamaPiece | null>(5).fill(null)
  );
  for (let c = 0; c < 5; c++) {
    board[0][c] = { ownerId: p1.playerId, isMaster: c === 2 };
    board[4][c] = { ownerId: p0.playerId, isMaster: c === 2 };
  }

  const deck = shuffleArray(ONITAMA_CARDS, rng).slice(0, 5);
  return {
    board,
    players: [
      { id: p0.playerId, nickname: p0.nickname, color: p0.color, emoji: p0.emoji, seat: 0 },
      { id: p1.playerId, nickname: p1.nickname, color: p1.color, emoji: p1.emoji, seat: 1 },
    ],
    hands: {
      [p0.playerId]: [deck[0], deck[1]],
      [p1.playerId]: [deck[2], deck[3]],
    },
    neutralCard: deck[4],
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

export function getOnitamaMovesForCard(
  state: OnitamaState,
  playerId: string,
  card: OnitamaCard,
  fromR: number,
  fromC: number
): Array<{ r: number; c: number }> {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];
  const sign = player.seat === 0 ? 1 : -1;
  const out: Array<{ r: number; c: number }> = [];
  for (const [dr, dc] of card.moves) {
    const nr = fromR + dr * sign;
    const nc = fromC + dc * sign;
    if (nr < 0 || nr >= 5 || nc < 0 || nc >= 5) continue;
    const target = state.board[nr][nc];
    if (target?.ownerId === playerId) continue;
    out.push({ r: nr, c: nc });
  }
  return out;
}

export function reduceOnitama(
  state: OnitamaState,
  action: OnitamaAction,
  senderPlayerId: string,
  now = Date.now()
): { state: OnitamaState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const hand = state.hands[senderPlayerId];
  const card = hand?.[action.cardIndex];
  if (!card) return { state, error: 'Invalid card.' };

  const piece = state.board[action.fromR]?.[action.fromC];
  if (!piece || piece.ownerId !== senderPlayerId) return { state, error: 'Select your own piece.' };

  const legal = getOnitamaMovesForCard(state, senderPlayerId, card, action.fromR, action.fromC);
  if (!legal.some((m) => m.r === action.toR && m.c === action.toC)) {
    return { state, error: `Illegal move for ${card.name}.` };
  }

  const board = state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  const captured = board[action.toR][action.toC];
  board[action.toR][action.toC] = { ...piece };
  board[action.fromR][action.fromC] = null;

  // Win by capturing enemy Master OR moving your Master to enemy throne
  const reachedThrone =
    piece.isMaster &&
    ((active.seat === 0 && action.toR === 0 && action.toC === 2) ||
      (active.seat === 1 && action.toR === 4 && action.toC === 2));
  const winnerId = captured?.isMaster || reachedThrone ? senderPlayerId : null;

  // Rotate used card into neutral slot
  const nextHand = [...hand];
  nextHand[action.cardIndex] = state.neutralCard;
  const hands = { ...state.hands, [senderPlayerId]: nextHand };

  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      board,
      hands,
      neutralCard: card,
      currentTurnIndex: winnerId ? state.currentTurnIndex : (state.currentTurnIndex + 1) % 2,
      winnerId,
      seq,
    },
    events: [
      {
        id: `oni_${seq}_${now}`,
        type: captured ? 'ONI_CAPTURE' : 'ONI_MOVE',
        payload: { playerId: senderPlayerId, card: card.name, capturedMaster: Boolean(captured?.isMaster) },
        timestamp: now,
      },
    ],
  };
}

