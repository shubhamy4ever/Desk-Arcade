import { floodFill, getAllNeighbors, shuffleArray } from '../../engines/grid/helpers';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export interface MinesweeperConfig {
  rows: number;
  cols: number;
  mines: number;
}

export const DEFAULT_MINES_CONFIG: MinesweeperConfig = {
  rows: 10,
  cols: 8,
  mines: 14,
};

export interface MinePlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  score: number;
  frozenUntil: number;
}

export interface MineCellPublic {
  revealed: boolean;
  ownerId: string | null;
  adjacent: number;
  isMine: boolean; // only true once hit & revealed
}

export interface MinesweeperState {
  rows: number;
  cols: number;
  totalMines: number;
  mines: boolean[][];
  adjacent: number[][];
  revealed: boolean[][];
  owners: (string | null)[][];
  players: MinePlayer[];
  remainingSafe: number;
  winnerId: string | null;
  seq: number;
}

export interface MinesweeperPublicView {
  rows: number;
  cols: number;
  totalMines: number;
  remainingSafe: number;
  grid: MineCellPublic[][];
  players: MinePlayer[];
  winnerId: string | null;
}

export type MinesweeperAction = { type: 'REVEAL'; r: number; c: number };

export function createInitialMinesweeperState(
  roomPlayers: RoomPlayer[],
  config: MinesweeperConfig = DEFAULT_MINES_CONFIG,
  rng: () => number = Math.random
): MinesweeperState {
  const rows = config.rows || 10;
  const cols = config.cols || 8;
  const maxMines = Math.max(4, Math.min(config.mines || 14, Math.floor(rows * cols * 0.35)));
  const mines = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const coords = shuffleArray(
    Array.from({ length: rows * cols }, (_, i) => [Math.floor(i / cols), i % cols] as [number, number]),
    rng
  );
  for (let i = 0; i < maxMines; i++) {
    const [r, c] = coords[i];
    mines[r][c] = true;
  }

  const adjacent = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      if (mines[r][c]) return -1;
      return getAllNeighbors(rows, cols, r, c).filter((n) => mines[n.r][n.c]).length;
    })
  );

  return {
    rows,
    cols,
    totalMines: maxMines,
    mines,
    adjacent,
    revealed: Array.from({ length: rows }, () => Array<boolean>(cols).fill(false)),
    owners: Array.from({ length: rows }, () => Array<string | null>(cols).fill(null)),
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      frozenUntil: 0,
    })),
    remainingSafe: rows * cols - maxMines,
    winnerId: null,
    seq: 0,
  };
}

export function reduceMinesweeper(
  state: MinesweeperState,
  action: MinesweeperAction,
  senderPlayerId: string,
  now = Date.now()
): { state: MinesweeperState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };
  const player = state.players[pIdx];

  if (player.frozenUntil > now) {
    const sec = Math.ceil((player.frozenUntil - now) / 1000);
    return { state, error: `Frozen for ${sec}s after hitting a mine!` };
  }

  const { r, c } = action;
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) {
    return { state, error: 'Cell out of bounds.' };
  }
  if (state.revealed[r][c]) return { state };

  const revealed = state.revealed.map((row) => [...row]);
  const owners = state.owners.map((row) => [...row]);
  const players = state.players.map((p) => ({ ...p }));
  const seq = state.seq + 1;

  if (state.mines[r][c]) {
    revealed[r][c] = true;
    owners[r][c] = senderPlayerId;
    players[pIdx].score -= 2;
    players[pIdx].frozenUntil = now + 5000;
    return {
      state: { ...state, revealed, owners, players, seq },
      events: [
        {
          id: `mine_boom_${seq}_${now}`,
          type: 'MINE_HIT',
          payload: { playerId: senderPlayerId, r, c },
          timestamp: now,
        },
      ],
    };
  }

  // Flood-fill safe area if 0 adjacent mines
  let gained = 0;
  if (state.adjacent[r][c] === 0) {
    const zeroRegion = floodFill(
      state.rows,
      state.cols,
      { r, c },
      (rr, cc) => !revealed[rr][cc] && !state.mines[rr][cc] && state.adjacent[rr][cc] === 0
    );
    const toReveal = new Set<string>();
    for (const z of zeroRegion) {
      toReveal.add(`${z.r},${z.c}`);
      for (const n of getAllNeighbors(state.rows, state.cols, z.r, z.c)) {
        if (!revealed[n.r][n.c] && !state.mines[n.r][n.c]) {
          toReveal.add(`${n.r},${n.c}`);
        }
      }
    }
    for (const key of toReveal) {
      const [rr, cc] = key.split(',').map(Number);
      if (!revealed[rr][cc]) {
        revealed[rr][cc] = true;
        owners[rr][cc] = senderPlayerId;
        gained += 1;
      }
    }
  } else {
    revealed[r][c] = true;
    owners[r][c] = senderPlayerId;
    gained = 1;
  }

  players[pIdx].score += gained;
  const remainingSafe = state.remainingSafe - gained;
  let winnerId: string | null = null;
  if (remainingSafe <= 0) {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    winnerId = sorted[0]?.id ?? null;
  }

  return {
    state: { ...state, revealed, owners, players, remainingSafe, winnerId, seq },
    events:
      gained >= 4
        ? [
            {
              id: `mine_sweep_${seq}_${now}`,
              type: 'MINE_SWEEP',
              payload: { playerId: senderPlayerId, count: gained },
              timestamp: now,
            },
          ]
        : undefined,
  };
}

export function projectMinesweeper(state: MinesweeperState): MinesweeperPublicView {
  // SECURITY: Never leak unrevealed mine locations!
  const grid: MineCellPublic[][] = Array.from({ length: state.rows }, (_, r) =>
    Array.from({ length: state.cols }, (_, c) => {
      const rev = state.revealed[r][c];
      return {
        revealed: rev,
        ownerId: rev ? state.owners[r][c] : null,
        adjacent: rev ? state.adjacent[r][c] : 0,
        isMine: rev ? state.mines[r][c] : false,
      };
    })
  );
  return {
    rows: state.rows,
    cols: state.cols,
    totalMines: state.totalMines,
    remainingSafe: state.remainingSafe,
    grid,
    players: state.players,
    winnerId: state.winnerId,
  };
}

export function formatMinesLog(events: GameEvent[], state: MinesweeperState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const out: GameLogEntry[] = [];
  for (const e of events) {
    const p = e.payload as { playerId?: string; count?: number } | undefined;
    const actor = p?.playerId ? byId.get(p.playerId) : undefined;
    if (e.type === 'MINE_HIT') {
      out.push({
        id: `log_${e.id}`,
        text: `💣 ${actor?.nickname ?? 'Player'} hit a mine! (-2 pts, 5s freeze)`,
        tone: 'danger',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: e.timestamp,
      });
    } else if (e.type === 'MINE_SWEEP') {
      out.push({
        id: `log_${e.id}`,
        text: `✨ ${actor?.nickname ?? 'Player'} cleared ${p?.count ?? 0} safe cells!`,
        tone: 'info',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: e.timestamp,
      });
    }
  }
  return out;
}

