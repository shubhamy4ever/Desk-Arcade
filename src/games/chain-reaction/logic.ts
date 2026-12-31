import type { GameEvent, RoomPlayer } from '../../types/protocol';

export type GridPreset = 'compact' | 'classic' | 'large';

export interface ChainReactionConfig {
  preset: GridPreset;
}

export interface ChainCell {
  ownerId: string | null;
  count: number;
}

export interface ChainPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hasPlayedFirstTurn: boolean;
  eliminated: boolean;
  orbCount: number;
}

export interface ChainReactionState {
  rows: number;
  cols: number;
  grid: ChainCell[][];
  players: ChainPlayer[];
  currentTurnIndex: number;
  moveNumber: number;
  winnerId: string | null;
  lastMove: { r: number; c: number; playerId: string } | null;
}

export interface ChainReactionPublicView {
  rows: number;
  cols: number;
  grid: ChainCell[][];
  players: ChainPlayer[];
  currentTurnPlayerId: string | null;
  moveNumber: number;
  winnerId: string | null;
  lastMove: { r: number; c: number; playerId: string } | null;
}

export type ChainReactionAction = {
  type: 'PLACE_ORB';
  r: number;
  c: number;
};

export interface ExplosionWave {
  waveIndex: number;
  exploding: Array<{ r: number; c: number; color: string; playerId: string }>;
  affected: Array<{ r: number; c: number }>;
  grid: ChainCell[][];
}

export const MAX_EXPLOSION_WAVES = 200;

export const GRID_DIMENSIONS: Record<GridPreset, { rows: number; cols: number; label: string; desc: string }> = {
  compact: { rows: 9, cols: 6, label: 'Compact (9×6)', desc: 'Fast & ideal for phones' },
  classic: { rows: 12, cols: 8, label: 'Classic (12×8)', desc: 'Bigger cascades & strategy' },
  large: { rows: 14, cols: 10, label: 'Large (14×10)', desc: 'Best for 5–6 players' },
};

export const DEFAULT_CHAIN_CONFIG: ChainReactionConfig = {
  preset: 'compact',
};

export function getCriticalMass(rows: number, cols: number, r: number, c: number): number {
  let neighbors = 0;
  if (r > 0) neighbors++;
  if (r < rows - 1) neighbors++;
  if (c > 0) neighbors++;
  if (c < cols - 1) neighbors++;
  return neighbors;
}

export function getNeighbors(rows: number, cols: number, r: number, c: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (r > 0) out.push([r - 1, c]);
  if (r < rows - 1) out.push([r + 1, c]);
  if (c > 0) out.push([r, c - 1]);
  if (c < cols - 1) out.push([r, c + 1]);
  return out;
}

function cloneGrid(grid: ChainCell[][]): ChainCell[][] {
  return grid.map((row) => row.map((cell) => ({ ownerId: cell.ownerId, count: cell.count })));
}

function countOrbsByPlayer(grid: ChainCell[][]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of grid) {
    for (const cell of row) {
      if (cell.ownerId && cell.count > 0) {
        counts[cell.ownerId] = (counts[cell.ownerId] || 0) + cell.count;
      }
    }
  }
  return counts;
}

export function createInitialChainState(
  roomPlayers: RoomPlayer[],
  config: ChainReactionConfig
): ChainReactionState {
  const dims = GRID_DIMENSIONS[config.preset] || GRID_DIMENSIONS.compact;
  const grid: ChainCell[][] = Array.from({ length: dims.rows }, () =>
    Array.from({ length: dims.cols }, () => ({ ownerId: null, count: 0 }))
  );

  const players: ChainPlayer[] = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hasPlayedFirstTurn: false,
    eliminated: false,
    orbCount: 0,
  }));

  return {
    rows: dims.rows,
    cols: dims.cols,
    grid,
    players,
    currentTurnIndex: 0,
    moveNumber: 0,
    winnerId: null,
    lastMove: null,
  };
}

export function reduceChainReaction(
  state: ChainReactionState,
  action: ChainReactionAction,
  senderPlayerId: string,
  now = Date.now()
): { state: ChainReactionState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) {
    return { state, error: 'Match is already finished.' };
  }
  if (action.type !== 'PLACE_ORB') {
    return { state, error: 'Unknown action.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== senderPlayerId) {
    return { state, error: 'Not your turn.' };
  }

  const { r, c } = action;
  if (
    !Number.isInteger(r) ||
    !Number.isInteger(c) ||
    r < 0 ||
    r >= state.rows ||
    c < 0 ||
    c >= state.cols
  ) {
    return { state, error: 'Cell out of bounds.' };
  }

  const grid = cloneGrid(state.grid);
  const targetCell = grid[r][c];
  if (targetCell.ownerId !== null && targetCell.ownerId !== activePlayer.id) {
    return { state, error: 'That cell belongs to another player.' };
  }

  // Place orb
  targetCell.ownerId = activePlayer.id;
  targetCell.count += 1;

  const players: ChainPlayer[] = state.players.map((p, idx) =>
    idx === state.currentTurnIndex ? { ...p, hasPlayedFirstTurn: true } : { ...p }
  );

  const allPlayedFirst = players.every((p) => p.hasPlayedFirstTurn);
  const waves: ExplosionWave[] = [];
  let winnerId: string | null = null;
  let safetyHit = false;

  // Wave-by-wave simultaneous explosion cascade
  for (let waveIndex = 0; waveIndex < MAX_EXPLOSION_WAVES; waveIndex++) {
    const explodingCoords: Array<[number, number]> = [];
    for (let rr = 0; rr < state.rows; rr++) {
      for (let cc = 0; cc < state.cols; cc++) {
        const crit = getCriticalMass(state.rows, state.cols, rr, cc);
        if (grid[rr][cc].count >= crit) {
          explodingCoords.push([rr, cc]);
        }
      }
    }

    if (explodingCoords.length === 0) break;

    const explodingInfo: ExplosionWave['exploding'] = [];
    const affectedSet = new Set<string>();
    const incoming: number[][] = Array.from({ length: state.rows }, () =>
      Array(state.cols).fill(0)
    );

    for (const [er, ec] of explodingCoords) {
      const crit = getCriticalMass(state.rows, state.cols, er, ec);
      explodingInfo.push({
        r: er,
        c: ec,
        color: activePlayer.color,
        playerId: activePlayer.id,
      });
      grid[er][ec].count -= crit;
      if (grid[er][ec].count <= 0) {
        grid[er][ec].count = 0;
        grid[er][ec].ownerId = null;
      }

      for (const [nr, nc] of getNeighbors(state.rows, state.cols, er, ec)) {
        incoming[nr][nc] += 1;
        affectedSet.add(`${nr},${nc}`);
      }
    }

    for (const key of affectedSet) {
      const [nr, nc] = key.split(',').map(Number);
      grid[nr][nc].count += incoming[nr][nc];
      grid[nr][nc].ownerId = activePlayer.id;
    }

    waves.push({
      waveIndex,
      exploding: explodingInfo,
      affected: Array.from(affectedSet).map((k) => {
        const [nr, nc] = k.split(',').map(Number);
        return { r: nr, c: nc };
      }),
      grid: cloneGrid(grid),
    });

    // Check early winner once everyone has played their first turn
    if (allPlayedFirst) {
      const midCounts = countOrbsByPlayer(grid);
      const alivePlayers = players.filter((p) => (midCounts[p.id] || 0) > 0);
      if (alivePlayers.length === 1) {
        winnerId = alivePlayers[0].id;
        break;
      }
    }

    if (waveIndex === MAX_EXPLOSION_WAVES - 1) {
      safetyHit = true;
    }
  }

  // Update orb counts & eliminations
  const orbCounts = countOrbsByPlayer(grid);
  for (const p of players) {
    p.orbCount = orbCounts[p.id] || 0;
    if (allPlayedFirst && p.orbCount === 0) {
      p.eliminated = true;
    }
  }

  if (!winnerId && allPlayedFirst) {
    const survivors = players.filter((p) => !p.eliminated);
    if (survivors.length === 1) {
      winnerId = survivors[0].id;
    } else if (safetyHit && survivors.length > 1) {
      // Fallback tie-break only if infinite-loop safety cap ever triggered
      survivors.sort((a, b) => b.orbCount - a.orbCount);
      winnerId = survivors[0].id;
    }
  }

  // Advance turn to next non-eliminated player
  let nextTurnIndex = state.currentTurnIndex;
  if (!winnerId) {
    for (let step = 1; step <= players.length; step++) {
      const candidate = (state.currentTurnIndex + step) % players.length;
      if (!players[candidate].eliminated) {
        nextTurnIndex = candidate;
        break;
      }
    }
  }

  const moveNumber = state.moveNumber + 1;
  const events: GameEvent[] = [];
  if (waves.length > 0) {
    events.push({
      id: `cr_wave_${moveNumber}_${now}`,
      type: 'CHAIN_WAVES',
      payload: {
        moveNumber,
        playerId: activePlayer.id,
        waves,
        safetyHit,
      },
      timestamp: now,
    });
  } else {
    events.push({
      id: `cr_place_${moveNumber}_${now}`,
      type: 'ORB_PLACED',
      payload: { moveNumber, r, c, playerId: activePlayer.id },
      timestamp: now,
    });
  }

  return {
    state: {
      ...state,
      grid,
      players,
      currentTurnIndex: nextTurnIndex,
      moveNumber,
      winnerId,
      lastMove: { r, c, playerId: activePlayer.id },
    },
    events,
  };
}

export function projectChainReaction(
  state: ChainReactionState,
  _playerId: string
): ChainReactionPublicView {
  return {
    rows: state.rows,
    cols: state.cols,
    grid: state.grid,
    players: state.players,
    currentTurnPlayerId: state.winnerId
      ? null
      : state.players[state.currentTurnIndex]?.id ?? null,
    moveNumber: state.moveNumber,
    winnerId: state.winnerId,
    lastMove: state.lastMove,
  };
}

