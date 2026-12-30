import type { GameEvent, RoomPlayer } from '../../types/protocol';

export type SosSize = 5 | 7 | 9;

export interface SosLine {
  cells: Array<[number, number]>;
  ownerId: string;
}

export interface SosConfig {
  size: SosSize;
}

export const DEFAULT_SOS_CONFIG: SosConfig = { size: 5 };

export interface SosState {
  size: SosSize;
  grid: ('S' | 'O' | null)[][];
  lines: SosLine[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type SosAction = { type: 'PLACE'; r: number; c: number; letter: 'S' | 'O' };

export function createInitialSosState(
  roomPlayers: RoomPlayer[],
  config: SosConfig = DEFAULT_SOS_CONFIG
): SosState {
  const size: SosSize = config.size === 7 || config.size === 9 ? config.size : 5;
  return {
    size,
    grid: Array.from({ length: size }, () => Array<'S' | 'O' | null>(size).fill(null)),
    lines: [],
    players: roomPlayers.slice(0, 4).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

function findNewSosLines(
  grid: ('S' | 'O' | null)[][],
  r: number,
  c: number,
  letter: 'S' | 'O',
  ownerId: string
): SosLine[] {
  const n = grid.length;
  const ok = (rr: number, cc: number) => rr >= 0 && rr < n && cc >= 0 && cc < n;
  const found: SosLine[] = [];

  if (letter === 'O') {
    const axes: Array<[number, number]> = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (const [dr, dc] of axes) {
      if (ok(r - dr, c - dc) && ok(r + dr, c + dc)) {
        if (grid[r - dr][c - dc] === 'S' && grid[r + dr][c + dc] === 'S') {
          found.push({
            cells: [
              [r - dr, c - dc],
              [r, c],
              [r + dr, c + dc],
            ],
            ownerId,
          });
        }
      }
    }
  } else {
    const dirs: Array<[number, number]> = [
      [-1, -1], [-1, 0], [-1, 1],
      [0, -1], [0, 1],
      [1, -1], [1, 0], [1, 1],
    ];
    for (const [dr, dc] of dirs) {
      if (ok(r + dr, c + dc) && ok(r + dr * 2, c + dc * 2)) {
        if (grid[r + dr][c + dc] === 'O' && grid[r + dr * 2][c + dc * 2] === 'S') {
          found.push({
            cells: [
              [r, c],
              [r + dr, c + dc],
              [r + dr * 2, c + dc * 2],
            ],
            ownerId,
          });
        }
      }
    }
  }
  return found;
}

export function reduceSos(
  state: SosState,
  action: SosAction,
  senderPlayerId: string,
  now = Date.now()
): { state: SosState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const { r, c, letter } = action;
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) return { state, error: 'Out of bounds.' };
  if (state.grid[r][c] !== null) return { state, error: 'Cell already occupied.' };

  const grid = state.grid.map((row) => [...row]);
  grid[r][c] = letter;

  const newLines = findNewSosLines(grid, r, c, letter, senderPlayerId);
  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, score: p.score + newLines.length } : p
  );
  const lines = [...state.lines, ...newLines];
  const full = grid.every((row) => row.every((cell) => cell !== null));
  const winnerId = full
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
    : null;
  const nextTurnIndex =
    winnerId || newLines.length > 0 ? pIdx : (pIdx + 1) % players.length;

  const seq = state.seq + 1;
  return {
    state: { ...state, grid, lines, players, currentTurnIndex: nextTurnIndex, winnerId, seq },
    events: [
      {
        id: `sos_${seq}_${now}`,
        type: newLines.length > 0 ? 'SOS_SCORED' : 'SOS_PLACE',
        payload: { playerId: senderPlayerId, letter, count: newLines.length },
        timestamp: now,
      },
    ],
  };
}

