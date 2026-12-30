import {
  RANKS,
  SUITS,
  createDeck,
  shuffleCards,
  type Card,
  type Rank,
  type Suit,
} from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface SequenceConfig {
  sequencesToWin: 1 | 2;
}

export const DEFAULT_SEQUENCE_CONFIG: SequenceConfig = { sequencesToWin: 1 };

export interface SeqCell {
  cardCode: string; // e.g. 'AS', '10H', or 'WILD'
  ownerTeam: 0 | 1 | null;
  locked: boolean;
}

export interface SequenceState {
  config: SequenceConfig;
  board: SeqCell[][]; // 10x10
  deck: Card[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; hand: Card[] }>;
  currentTurnIndex: number;
  sequencesWon: [number, number];
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
  seq: number;
}

export interface SequencePublicView {
  config: SequenceConfig;
  board: SeqCell[][];
  deckCount: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; cardCount: number }>;
  myHand: Card[];
  sequencesWon: [number, number];
  currentTurnPlayerId: string | null;
  winnerId: string | null;
  winningTeam: 0 | 1 | null;
}

export type SequenceAction = { type: 'PLAY'; cardId: string; r: number; c: number };

function buildSequenceBoard(): SeqCell[][] {
  // 100 cells = 4 WILD corners + 96 non-Jack cards (2x48)
  const codes: string[] = [];
  for (let d = 0; d < 2; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) {
        if (r === 'J') continue;
        codes.push(`${r}${s}`);
      }
    }
  }
  let idx = 0;
  return Array.from({ length: 10 }, (_, r) =>
    Array.from({ length: 10 }, (_, c) => {
      const isCorner = (r === 0 || r === 9) && (c === 0 || c === 9);
      return {
        cardCode: isCorner ? 'WILD' : codes[idx++],
        ownerTeam: null,
        locked: false,
      };
    })
  );
}

export function isTwoEyedJack(card: Card): boolean {
  return card.rank === 'J' && (card.suit === 'D' || card.suit === 'C');
}

export function isOneEyedJack(card: Card): boolean {
  return card.rank === 'J' && (card.suit === 'S' || card.suit === 'H');
}

function cardCode(card: Card): string {
  return `${card.rank}${card.suit}`;
}

function countTeamSequences(board: SeqCell[][], team: 0 | 1): number {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  let count = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      for (const [dr, dc] of dirs) {
        let ok = true;
        for (let k = 0; k < 5; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= 10 || nc < 0 || nc >= 10) {
            ok = false;
            break;
          }
          const cell = board[nr][nc];
          if (cell.cardCode !== 'WILD' && cell.ownerTeam !== team) {
            ok = false;
            break;
          }
        }
        if (ok) {
          count += 1;
          for (let k = 0; k < 5; k++) {
            const nr = r + dr * k;
            const nc = c + dc * k;
            if (board[nr][nc].ownerTeam === team) board[nr][nc].locked = true;
          }
        }
      }
    }
  }
  return count;
}

export function createInitialSequenceState(
  roomPlayers: RoomPlayer[],
  config: SequenceConfig = DEFAULT_SEQUENCE_CONFIG,
  rng: () => number = Math.random
): SequenceState {
  const count = roomPlayers.length >= 4 ? 4 : 2;
  const handSize = count === 4 ? 6 : 7;
  const deck = shuffleCards(createDeck(2), rng);
  const players = roomPlayers.slice(0, count).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
    hand: deck.splice(0, handSize),
  }));
  return {
    config: { ...DEFAULT_SEQUENCE_CONFIG, ...config },
    board: buildSequenceBoard(),
    deck,
    players,
    currentTurnIndex: 0,
    sequencesWon: [0, 0],
    winnerId: null,
    winningTeam: null,
    seq: 0,
  };
}

export function reduceSequence(
  state: SequenceState,
  action: SequenceAction,
  senderPlayerId: string
): { state: SequenceState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const card = active.hand.find((c) => c.id === action.cardId);
  if (!card) return { state, error: 'Card not in hand.' };

  const { r, c } = action;
  if (r < 0 || r >= 10 || c < 0 || c >= 10) return { state, error: 'Out of bounds.' };
  const board = state.board.map((row) => row.map((cell) => ({ ...cell })));
  const cell = board[r][c];
  if (cell.cardCode === 'WILD') return { state, error: 'Corners are already wild.' };

  if (isOneEyedJack(card)) {
    if (cell.ownerTeam === null || cell.ownerTeam === active.team) {
      return { state, error: 'One-Eyed Jack removes an opponent chip.' };
    }
    if (cell.locked) return { state, error: 'Cannot remove a chip locked in a sequence.' };
    cell.ownerTeam = null;
  } else if (isTwoEyedJack(card)) {
    if (cell.ownerTeam !== null) return { state, error: 'Two-Eyed Jack must go on an empty tile.' };
    cell.ownerTeam = active.team;
  } else {
    if (cell.cardCode !== cardCode(card)) {
      return { state, error: `That tile is ${cell.cardCode}, not ${cardCode(card)}.` };
    }
    if (cell.ownerTeam !== null) return { state, error: 'Tile is already occupied.' };
    cell.ownerTeam = active.team;
  }

  const deck = [...state.deck];
  const newHand = active.hand.filter((x) => x.id !== card.id);
  const drawn = deck.pop();
  if (drawn) newHand.push(drawn);
  const players = state.players.map((p, i) => (i === pIdx ? { ...p, hand: newHand } : p));

  const s0 = countTeamSequences(board, 0);
  const s1 = countTeamSequences(board, 1);
  const winningTeam: 0 | 1 | null =
    s0 >= state.config.sequencesToWin ? 0 : s1 >= state.config.sequencesToWin ? 1 : null;
  const winnerId = winningTeam !== null ? players.find((p) => p.team === winningTeam)?.id ?? null : null;

  return {
    state: {
      ...state,
      board,
      deck,
      players,
      sequencesWon: [s0, s1],
      currentTurnIndex: winnerId ? pIdx : (pIdx + 1) % players.length,
      winningTeam,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectSequence(state: SequenceState, playerId: string): SequencePublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    config: state.config,
    board: state.board,
    deckCount: state.deck.length,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: p.team,
      cardCount: p.hand.length,
    })),
    myHand: me ? me.hand : [],
    sequencesWon: state.sequencesWon,
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    winnerId: state.winnerId,
    winningTeam: state.winningTeam,
  };
}

export type { Rank, Suit };

