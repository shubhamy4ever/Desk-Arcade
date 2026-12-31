import { bfsCanReach, type Coord } from '../../engines/grid/helpers';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export const QUORIDOR_SIZE = 9;

export interface QuoridorWall {
  orientation: 'h' | 'v';
  r: number; // 0..7 (top-left junction)
  c: number; // 0..7
  ownerId: string;
}

export interface QuoridorPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  r: number;
  c: number;
  goalEdge: 'top' | 'bottom' | 'left' | 'right';
  wallsLeft: number;
}

export interface QuoridorState {
  players: QuoridorPlayer[];
  walls: QuoridorWall[];
  currentTurnIndex: number;
  winnerId: string | null;
  seq: number;
}

export type QuoridorAction =
  | { type: 'MOVE'; r: number; c: number }
  | { type: 'PLACE_WALL'; orientation: 'h' | 'v'; r: number; c: number };

export interface QuoridorConfig {
  wallsPerPlayer: 6 | 10 | 14;
}

export const DEFAULT_QUORIDOR_CONFIG: QuoridorConfig = { wallsPerPlayer: 10 };

export function createInitialQuoridorState(
  roomPlayers: RoomPlayer[],
  config: Partial<QuoridorConfig> = DEFAULT_QUORIDOR_CONFIG
): QuoridorState {
  const count = roomPlayers.length === 4 ? 4 : 2;
  const active = roomPlayers.slice(0, count);
  const baseWalls = config?.wallsPerPlayer === 6 || config?.wallsPerPlayer === 14 ? config.wallsPerPlayer : 10;
  const wallsEach = count === 4 ? Math.max(3, Math.round(baseWalls / 2)) : baseWalls;

  const spawns: Array<{ r: number; c: number; goalEdge: QuoridorPlayer['goalEdge'] }> =
    count === 4
      ? [
          { r: 8, c: 4, goalEdge: 'top' },
          { r: 0, c: 4, goalEdge: 'bottom' },
          { r: 4, c: 0, goalEdge: 'right' },
          { r: 4, c: 8, goalEdge: 'left' },
        ]
      : [
          { r: 8, c: 4, goalEdge: 'top' },
          { r: 0, c: 4, goalEdge: 'bottom' },
        ];

  return {
    players: active.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      r: spawns[i].r,
      c: spawns[i].c,
      goalEdge: spawns[i].goalEdge,
      wallsLeft: wallsEach,
    })),
    walls: [],
    currentTurnIndex: 0,
    winnerId: null,
    seq: 0,
  };
}

export function isEdgeBlockedByWalls(
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  walls: QuoridorWall[]
): boolean {
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return true;
  if (r2 === r1 + 1) {
    // Moving down across boundary between row r1 and r1+1 at col c1
    return walls.some(
      (w) => w.orientation === 'h' && w.r === r1 && (w.c === c1 || w.c === c1 - 1)
    );
  }
  if (r2 === r1 - 1) {
    return walls.some(
      (w) => w.orientation === 'h' && w.r === r2 && (w.c === c1 || w.c === c1 - 1)
    );
  }
  if (c2 === c1 + 1) {
    return walls.some(
      (w) => w.orientation === 'v' && w.c === c1 && (w.r === r1 || w.r === r1 - 1)
    );
  }
  return walls.some(
    (w) => w.orientation === 'v' && w.c === c2 && (w.r === r1 || w.r === r1 - 1)
  );
}

export function getLegalMoves(state: QuoridorState, playerId: string): Coord[] {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) return [];
  const occupied = new Set(state.players.map((p) => `${p.r},${p.c}`));
  const moves: Coord[] = [];
  const seen = new Set<string>();
  const add = (r: number, c: number) => {
    const k = `${r},${c}`;
    if (r >= 0 && r < QUORIDOR_SIZE && c >= 0 && c < QUORIDOR_SIZE && !occupied.has(k) && !seen.has(k)) {
      seen.add(k);
      moves.push({ r, c });
    }
  };

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (const [dr, dc] of dirs) {
    const nr = me.r + dr;
    const nc = me.c + dc;
    if (nr < 0 || nr >= QUORIDOR_SIZE || nc < 0 || nc >= QUORIDOR_SIZE) continue;
    if (isEdgeBlockedByWalls(me.r, me.c, nr, nc, state.walls)) continue;

    if (!occupied.has(`${nr},${nc}`)) {
      add(nr, nc);
    } else {
      // Jump straight over opponent if unblocked
      const jr = nr + dr;
      const jc = nc + dc;
      if (
        jr >= 0 &&
        jr < QUORIDOR_SIZE &&
        jc >= 0 &&
        jc < QUORIDOR_SIZE &&
        !isEdgeBlockedByWalls(nr, nc, jr, jc, state.walls) &&
        !occupied.has(`${jr},${jc}`)
      ) {
        add(jr, jc);
      } else {
        // Diagonal side-step jump if straight jump is blocked
        const sideDirs = dr === 0 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
        for (const [sr, sc] of sideDirs) {
          const xr = nr + sr;
          const xc = nc + sc;
          if (
            xr >= 0 &&
            xr < QUORIDOR_SIZE &&
            xc >= 0 &&
            xc < QUORIDOR_SIZE &&
            !isEdgeBlockedByWalls(nr, nc, xr, xc, state.walls)
          ) {
            add(xr, xc);
          }
        }
      }
    }
  }
  return moves;
}

export function canPlaceWall(
  state: QuoridorState,
  orientation: 'h' | 'v',
  r: number,
  c: number
): boolean {
  if (r < 0 || r > 7 || c < 0 || c > 7) return false;
  for (const w of state.walls) {
    // Exact center crossing
    if (w.r === r && w.c === c) return false;
    // Overlapping same orientation
    if (w.orientation === orientation) {
      if (orientation === 'h' && w.r === r && Math.abs(w.c - c) === 1) return false;
      if (orientation === 'v' && w.c === c && Math.abs(w.r - r) === 1) return false;
    }
  }

  const testWalls = [...state.walls, { orientation, r, c, ownerId: 'test' }];
  // Server-side BFS check: every player must retain a path to their goal edge
  return state.players.every((p) =>
    bfsCanReach(
      QUORIDOR_SIZE,
      QUORIDOR_SIZE,
      { r: p.r, c: p.c },
      (rr, cc) => {
        if (p.goalEdge === 'top') return rr === 0;
        if (p.goalEdge === 'bottom') return rr === QUORIDOR_SIZE - 1;
        if (p.goalEdge === 'left') return cc === 0;
        return cc === QUORIDOR_SIZE - 1;
      },
      (cur) => {
        const out: Coord[] = [];
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          if (
            nr >= 0 &&
            nr < QUORIDOR_SIZE &&
            nc >= 0 &&
            nc < QUORIDOR_SIZE &&
            !isEdgeBlockedByWalls(cur.r, cur.c, nr, nc, testWalls)
          ) {
            out.push({ r: nr, c: nc });
          }
        }
        return out;
      }
    )
  );
}

export function reduceQuoridor(
  state: QuoridorState,
  action: QuoridorAction,
  senderPlayerId: string,
  now = Date.now()
): { state: QuoridorState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'MOVE') {
    const legal = getLegalMoves(state, senderPlayerId);
    if (!legal.some((m) => m.r === action.r && m.c === action.c)) {
      return { state, error: 'Illegal pawn move.' };
    }
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, r: action.r, c: action.c } : p
    );
    const moved = players[pIdx];
    const reached =
      (moved.goalEdge === 'top' && moved.r === 0) ||
      (moved.goalEdge === 'bottom' && moved.r === QUORIDOR_SIZE - 1) ||
      (moved.goalEdge === 'left' && moved.c === 0) ||
      (moved.goalEdge === 'right' && moved.c === QUORIDOR_SIZE - 1);
    const winnerId = reached ? moved.id : null;
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        players,
        currentTurnIndex: winnerId ? pIdx : (pIdx + 1) % players.length,
        winnerId,
        seq,
      },
      events: [
        {
          id: `quor_move_${seq}_${now}`,
          type: 'QUORIDOR_MOVE',
          payload: { playerId: senderPlayerId, r: action.r, c: action.c },
          timestamp: now,
        },
      ],
    };
  }

  if (active.wallsLeft <= 0) return { state, error: 'No walls remaining.' };
  if (!canPlaceWall(state, action.orientation, action.r, action.c)) {
    return { state, error: 'Wall overlaps or seals off a player’s path to the goal!' };
  }
  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, wallsLeft: p.wallsLeft - 1 } : p
  );
  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      players,
      walls: [...state.walls, { orientation: action.orientation, r: action.r, c: action.c, ownerId: senderPlayerId }],
      currentTurnIndex: (pIdx + 1) % players.length,
      seq,
    },
    events: [
      {
        id: `quor_wall_${seq}_${now}`,
        type: 'QUORIDOR_WALL',
        payload: { playerId: senderPlayerId, orientation: action.orientation },
        timestamp: now,
      },
    ],
  };
}

export function formatQuoridorLog(events: GameEvent[], state: QuoridorState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  return events.map((e) => {
    const p = e.payload as { playerId?: string; r?: number; c?: number; orientation?: string };
    const actor = p?.playerId ? byId.get(p.playerId) : undefined;
    return {
      id: `log_${e.id}`,
      text:
        e.type === 'QUORIDOR_WALL'
          ? `🧱 ${actor?.nickname ?? 'Player'} placed a ${p?.orientation === 'h' ? 'horizontal' : 'vertical'} wall`
          : `${actor?.nickname ?? 'Player'} moved to (${(p?.r ?? 0) + 1}, ${(p?.c ?? 0) + 1})`,
      tone: e.type === 'QUORIDOR_WALL' ? 'warning' : 'neutral',
      actorName: actor?.nickname,
      actorColor: actor?.color,
      timestamp: e.timestamp,
    };
  });
}

