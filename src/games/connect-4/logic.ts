import { findLineOfLength, type Coord } from '../../engines/grid/helpers';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export const C4_ROWS = 6;
export const C4_COLS = 7;

export interface Connect4State {
  grid: (string | null)[][];
  players: Array<{ id: string; nickname: string; color: string; emoji: string }>;
  currentTurnIndex: number;
  winnerId: string | null;
  isDraw: boolean;
  winningLine: Coord[] | null;
  lastDrop: Coord | null;
  seq: number;
}

export type Connect4Action = { type: 'DROP'; col: number };

export function createInitialConnect4State(roomPlayers: RoomPlayer[]): Connect4State {
  return {
    grid: Array.from({ length: C4_ROWS }, () => Array<string | null>(C4_COLS).fill(null)),
    players: roomPlayers.slice(0, 2).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
    })),
    currentTurnIndex: 0,
    winnerId: null,
    isDraw: false,
    winningLine: null,
    lastDrop: null,
    seq: 0,
  };
}

export function reduceConnect4(
  state: Connect4State,
  action: Connect4Action,
  senderPlayerId: string,
  now = Date.now()
): { state: Connect4State; events?: GameEvent[]; error?: string } {
  if (state.winnerId || state.isDraw) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const { col } = action;
  if (!Number.isInteger(col) || col < 0 || col >= C4_COLS) return { state, error: 'Invalid column.' };

  let targetRow = -1;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (state.grid[r][col] === null) {
      targetRow = r;
      break;
    }
  }
  if (targetRow === -1) return { state, error: 'Column is full.' };

  const grid = state.grid.map((row) => [...row]);
  grid[targetRow][col] = senderPlayerId;

  const winningLine = findLineOfLength(grid, senderPlayerId, 4);
  const winnerId = winningLine ? senderPlayerId : null;
  const isDraw = !winnerId && grid[0].every((c) => c !== null);
  const seq = state.seq + 1;

  return {
    state: {
      ...state,
      grid,
      currentTurnIndex: winnerId || isDraw ? pIdx : (pIdx + 1) % 2,
      winnerId,
      isDraw,
      winningLine,
      lastDrop: { r: targetRow, c: col },
      seq,
    },
    events: [
      {
        id: `c4_${seq}_${now}`,
        type: 'C4_DROP',
        payload: { playerId: senderPlayerId, col, r: targetRow },
        timestamp: now,
      },
    ],
  };
}

