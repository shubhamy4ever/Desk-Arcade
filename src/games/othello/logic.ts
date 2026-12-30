import type { RoomPlayer } from '../../types/protocol';

export const OTHELLO_SIZE = 8;

export interface OthelloState {
  board: (string | null)[][];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; count: number }>;
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type OthelloAction = { type: 'PLACE'; r: number; c: number };

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function getFlips(board: (string | null)[][], r: number, c: number, playerId: string): Array<[number, number]> {
  if (board[r]?.[c] !== null) return [];
  const all: Array<[number, number]> = [];
  for (const [dr, dc] of DIRS) {
    const line: Array<[number, number]> = [];
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < OTHELLO_SIZE && nc >= 0 && nc < OTHELLO_SIZE) {
      const cell = board[nr][nc];
      if (cell === null) break;
      if (cell === playerId) {
        if (line.length > 0) all.push(...line);
        break;
      }
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
  }
  return all;
}

export function getOthelloLegalMoves(board: (string | null)[][], playerId: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let r = 0; r < OTHELLO_SIZE; r++) {
    for (let c = 0; c < OTHELLO_SIZE; c++) {
      if (getFlips(board, r, c, playerId).length > 0) out.push([r, c]);
    }
  }
  return out;
}

export function createInitialOthelloState(roomPlayers: RoomPlayer[]): OthelloState {
  const [p0, p1] = roomPlayers.slice(0, 2);
  const board = Array.from({ length: OTHELLO_SIZE }, () => Array<string | null>(OTHELLO_SIZE).fill(null));
  board[3][3] = p0.playerId;
  board[4][4] = p0.playerId;
  board[3][4] = p1.playerId;
  board[4][3] = p1.playerId;
  return {
    board,
    players: [
      { id: p0.playerId, nickname: p0.nickname, color: p0.color, emoji: p0.emoji, count: 2 },
      { id: p1.playerId, nickname: p1.nickname, color: p1.color, emoji: p1.emoji, count: 2 },
    ],
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

export function reduceOthello(
  state: OthelloState,
  action: OthelloAction,
  senderPlayerId: string
): { state: OthelloState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  if (state.players[pIdx]?.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const flips = getFlips(state.board, action.r, action.c, senderPlayerId);
  if (flips.length === 0) return { state, error: 'Illegal move.' };

  const board = state.board.map((row) => [...row]);
  board[action.r][action.c] = senderPlayerId;
  for (const [fr, fc] of flips) board[fr][fc] = senderPlayerId;

  const players = state.players.map((p) => ({
    ...p,
    count: board.flat().filter((x) => x === p.id).length,
  }));

  const oppIdx = 1 - pIdx;
  const oppCan = getOthelloLegalMoves(board, players[oppIdx].id).length > 0;
  const meCan = getOthelloLegalMoves(board, players[pIdx].id).length > 0;
  let nextIdx = oppCan ? oppIdx : pIdx;
  let winnerId: string | null = null;
  if (!oppCan && !meCan) {
    winnerId = [...players].sort((a, b) => b.count - a.count)[0].id;
  }
  return { state: { ...state, board, players, currentTurnIndex: nextIdx, winnerId, seq: state.seq + 1 } };
}

