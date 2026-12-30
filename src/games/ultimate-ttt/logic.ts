import type { GameEvent, RoomPlayer } from '../../types/protocol';

export interface UltimateTTTState {
  // 9 mini-boards, each 9 cells (ownerId | null)
  boards: (string | null)[][];
  // 9 mini-board winners (ownerId | 'DRAW' | null)
  macro: (string | 'DRAW' | null)[];
  // Index 0..8 player must play in, or null for free choice
  activeBoard: number | null;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; mark: 'X' | 'O' }>;
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type UltimateTTTAction = { type: 'MARK'; board: number; cell: number };

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkLineWinner(cells: (string | 'DRAW' | null)[]): string | null {
  for (const [a, b, c] of WIN_LINES) {
    if (cells[a] && cells[a] !== 'DRAW' && cells[a] === cells[b] && cells[a] === cells[c]) {
      return cells[a] as string;
    }
  }
  return null;
}

export function createInitialUltimateTTTState(roomPlayers: RoomPlayer[]): UltimateTTTState {
  const pair = roomPlayers.slice(0, 2);
  return {
    boards: Array.from({ length: 9 }, () => Array<string | null>(9).fill(null)),
    macro: Array<string | 'DRAW' | null>(9).fill(null),
    activeBoard: null,
    players: pair.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      mark: i === 0 ? 'X' : 'O',
    })),
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

export function reduceUltimateTTT(
  state: UltimateTTTState,
  action: UltimateTTTAction,
  senderPlayerId: string,
  now = Date.now()
): { state: UltimateTTTState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const { board, cell } = action;
  if (board < 0 || board > 8 || cell < 0 || cell > 8) return { state, error: 'Out of bounds.' };
  if (state.activeBoard !== null && state.activeBoard !== board) {
    return { state, error: `Play inside board #${state.activeBoard + 1}.` };
  }
  if (state.macro[board] !== null) return { state, error: 'That mini-board is already decided.' };
  if (state.boards[board][cell] !== null) return { state, error: 'Cell already marked.' };

  const boards = state.boards.map((b, i) =>
    i === board ? b.map((v, j) => (j === cell ? senderPlayerId : v)) : [...b]
  );
  const macro = [...state.macro];
  const miniWin = checkLineWinner(boards[board]);
  if (miniWin) {
    macro[board] = miniWin;
  } else if (boards[board].every((c) => c !== null)) {
    macro[board] = 'DRAW';
  }

  let winnerId = checkLineWinner(macro);
  if (!winnerId && macro.every((m) => m !== null)) {
    // Tiebreak by number of mini-boards won
    const counts = state.players.map((p) => ({
      id: p.id,
      c: macro.filter((m) => m === p.id).length,
    }));
    counts.sort((a, b) => b.c - a.c);
    winnerId = counts[0]?.id ?? null;
  }

  const nextBoard = macro[cell] === null ? cell : null;
  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      boards,
      macro,
      activeBoard: winnerId ? null : nextBoard,
      currentTurnIndex: winnerId ? state.currentTurnIndex : (state.currentTurnIndex + 1) % state.players.length,
      winnerId,
      seq,
    },
    events: [
      {
        id: `uttt_${seq}_${now}`,
        type: miniWin ? 'UTTT_BOARD_WON' : 'UTTT_MARK',
        payload: { playerId: senderPlayerId, board, cell },
        timestamp: now,
      },
    ],
  };
}

