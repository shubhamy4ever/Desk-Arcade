import { floodFill } from '../../engines/grid/helpers';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export const FLOOD_PALETTE = [
  '#EF4444', // Red
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#A855F7', // Purple
  '#EC4899', // Pink
] as const;

export interface ColourFloodConfig {
  size: 12 | 16;
}

export const DEFAULT_FLOOD_CONFIG: ColourFloodConfig = {
  size: 12,
};

export interface FloodPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  heldColor: number;
  ownedCount: number;
}

export interface ColourFloodState {
  size: 12 | 16;
  colors: number[][];
  owners: (string | null)[][];
  players: FloodPlayer[];
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type ColourFloodAction = { type: 'PICK_COLOR'; colorIndex: number };

export function createInitialFloodState(
  roomPlayers: RoomPlayer[],
  config: ColourFloodConfig = DEFAULT_FLOOD_CONFIG,
  rng: () => number = Math.random
): ColourFloodState {
  const size = config.size === 16 ? 16 : 12;
  const colors = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => Math.floor(rng() * FLOOD_PALETTE.length))
  );
  const owners = Array.from({ length: size }, () => Array<string | null>(size).fill(null));
  const corners: Array<[number, number]> = [
    [0, 0],
    [size - 1, size - 1],
    [0, size - 1],
    [size - 1, 0],
  ];

  const usedStartColors = new Set<number>();
  const players: FloodPlayer[] = roomPlayers.slice(0, 4).map((p, idx) => {
    const [r, c] = corners[idx];
    let cIdx = colors[r][c];
    while (usedStartColors.has(cIdx)) {
      cIdx = (cIdx + 1) % FLOOD_PALETTE.length;
    }
    usedStartColors.add(cIdx);
    colors[r][c] = cIdx;
    owners[r][c] = p.playerId;
    return {
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      heldColor: cIdx,
      ownedCount: 1,
    };
  });

  // Absorb any immediately matching adjacent tiles for each corner
  for (const p of players) {
    absorbAdjacent(colors, owners, size, p.id, p.heldColor);
    p.ownedCount = countOwned(owners, p.id);
  }

  return {
    size,
    colors,
    owners,
    players,
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

function countOwned(owners: (string | null)[][], playerId: string): number {
  let n = 0;
  for (const row of owners) {
    for (const o of row) if (o === playerId) n++;
  }
  return n;
}

function absorbAdjacent(
  colors: number[][],
  owners: (string | null)[][],
  size: number,
  playerId: string,
  newColor: number
): void {
  // Update all currently owned tiles to newColor
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (owners[r][c] === playerId) {
        colors[r][c] = newColor;
      }
    }
  }
  // Flood-fill neutral tiles matching newColor connected to owned region
  const startOwned: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (owners[r][c] === playerId) startOwned.push({ r, c });
    }
  }
  for (const cell of startOwned) {
    const region = floodFill(
      size,
      size,
      cell,
      (rr, cc) => (owners[rr][cc] === playerId || owners[rr][cc] === null) && colors[rr][cc] === newColor
    );
    for (const x of region) {
      owners[x.r][x.c] = playerId;
    }
  }
}

export function reduceColourFlood(
  state: ColourFloodState,
  action: ColourFloodAction,
  senderPlayerId: string,
  now = Date.now()
): { state: ColourFloodState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const { colorIndex } = action;
  if (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex >= FLOOD_PALETTE.length) {
    return { state, error: 'Invalid colour.' };
  }
  const takenColors = new Set(state.players.map((p) => p.heldColor));
  if (takenColors.has(colorIndex)) {
    return { state, error: 'That colour is currently held by a player.' };
  }

  const colors = state.colors.map((row) => [...row]);
  const owners = state.owners.map((row) => [...row]);
  absorbAdjacent(colors, owners, state.size, senderPlayerId, colorIndex);

  const players = state.players.map((p, i) => ({
    ...p,
    heldColor: i === pIdx ? colorIndex : p.heldColor,
    ownedCount: countOwned(owners, p.id),
  }));

  const totalCells = state.size * state.size;
  const neutralLeft = owners.reduce(
    (sum, row) => sum + row.filter((o) => o === null).length,
    0
  );
  const top = [...players].sort((a, b) => b.ownedCount - a.ownedCount)[0];
  let winnerId: string | null = null;
  if (neutralLeft === 0 || (top && top.ownedCount > totalCells / 2 && players.length === 2)) {
    winnerId = top?.id ?? null;
  }

  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      colors,
      owners,
      players,
      currentTurnIndex: winnerId ? pIdx : (pIdx + 1) % players.length,
      winnerId,
      seq,
    },
    events: [
      {
        id: `flood_${seq}_${now}`,
        type: 'FLOOD_PICK',
        payload: { playerId: senderPlayerId, colorIndex, ownedCount: players[pIdx].ownedCount },
        timestamp: now,
      },
    ],
  };
}

export function formatFloodLog(events: GameEvent[], state: ColourFloodState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  return events.map((e) => {
    const p = e.payload as { playerId?: string; ownedCount?: number };
    const actor = p?.playerId ? byId.get(p.playerId) : undefined;
    return {
      id: `log_${e.id}`,
      text: `${actor?.nickname ?? 'Player'} expanded to ${p?.ownedCount ?? 0} tiles`,
      tone: 'neutral',
      actorName: actor?.nickname,
      actorColor: actor?.color,
      timestamp: e.timestamp,
    };
  });
}

