import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type DotsSize = 4 | 6 | 8;
export type PowerTileType = 'double' | 'steal';

export interface DotsConfig {
  size: DotsSize;
  powerTiles: boolean;
}

export const DEFAULT_DOTS_CONFIG: DotsConfig = {
  size: 4,
  powerTiles: true,
};

export interface DotsPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  score: number;
}

export interface DotsState {
  size: DotsSize;
  powerTilesEnabled: boolean;
  // hEdges[r][c]: horizontal edge from dot (r,c) to (r,c+1); size (N+1) x N
  hEdges: (string | null)[][];
  // vEdges[r][c]: vertical edge from dot (r,c) to (r+1,c); size N x (N+1)
  vEdges: (string | null)[][];
  // boxes[r][c]: ownerId
  boxes: (string | null)[][];
  powerMap: (PowerTileType | null)[][];
  players: DotsPlayer[];
  currentTurnIndex: number;
  bonusTurnActive: boolean;
  pendingStealBy: string | null;
  winnerId: string | null;
  seq: number;
}

export type DotsAction =
  | { type: 'DRAW_EDGE'; kind: 'h' | 'v'; r: number; c: number }
  | { type: 'STEAL_BOX'; r: number; c: number };

export function createInitialDotsState(
  roomPlayers: RoomPlayer[],
  config: DotsConfig = DEFAULT_DOTS_CONFIG,
  rng: () => number = Math.random
): DotsState {
  const n = config.size || 4;
  const hEdges = Array.from({ length: n + 1 }, () => Array<string | null>(n).fill(null));
  const vEdges = Array.from({ length: n }, () => Array<string | null>(n + 1).fill(null));
  const boxes = Array.from({ length: n }, () => Array<string | null>(n).fill(null));
  const powerMap = Array.from({ length: n }, () => Array<PowerTileType | null>(n).fill(null));

  if (config.powerTiles) {
    const coords: Array<[number, number]> = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) coords.push([r, c]);
    }
    const pick = () => {
      if (coords.length === 0) return null;
      const idx = Math.floor(rng() * coords.length);
      return coords.splice(idx, 1)[0];
    };
    const numPowers = n >= 8 ? 4 : n >= 6 ? 2 : 2;
    for (let i = 0; i < numPowers; i++) {
      const pos = pick();
      if (pos) powerMap[pos[0]][pos[1]] = i % 2 === 0 ? 'double' : 'steal';
    }
  }

  return {
    size: n,
    powerTilesEnabled: Boolean(config.powerTiles),
    hEdges,
    vEdges,
    boxes,
    powerMap,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    currentTurnIndex: 0,
    bonusTurnActive: false,
    pendingStealBy: null,
    winnerId: null,
    seq: 0,
  };
}

function isBoxComplete(hEdges: (string | null)[][], vEdges: (string | null)[][], r: number, c: number): boolean {
  return Boolean(hEdges[r][c] && hEdges[r + 1][c] && vEdges[r][c] && vEdges[r][c + 1]);
}

function recalcScores(players: DotsPlayer[], boxes: (string | null)[][]): DotsPlayer[] {
  const counts: Record<string, number> = {};
  for (const row of boxes) {
    for (const owner of row) {
      if (owner) counts[owner] = (counts[owner] || 0) + 1;
    }
  }
  return players.map((p) => ({ ...p, score: counts[p.id] || 0 }));
}

function findWinner(players: DotsPlayer[], boxes: (string | null)[][]): string | null {
  const full = boxes.every((row) => row.every((o) => o !== null));
  if (!full) return null;
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted[0]?.id ?? null;
}

export function reduceDots(
  state: DotsState,
  action: DotsAction,
  senderPlayerId: string,
  now = Date.now()
): { state: DotsState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== senderPlayerId) {
    return { state, error: 'Not your turn.' };
  }

  if (action.type === 'STEAL_BOX') {
    if (state.pendingStealBy !== senderPlayerId) {
      return { state, error: 'No steal power active.' };
    }
    const { r, c } = action;
    if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
      return { state, error: 'Box out of bounds.' };
    }
    const owner = state.boxes[r][c];
    if (!owner || owner === senderPlayerId) {
      return { state, error: 'Pick an opponent box to steal.' };
    }
    const boxes = state.boxes.map((row) => [...row]);
    boxes[r][c] = senderPlayerId;
    const players = recalcScores(state.players, boxes);
    const winnerId = findWinner(players, boxes);
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        boxes,
        players,
        pendingStealBy: null,
        winnerId,
        seq,
      },
      events: [
        {
          id: `dots_steal_${seq}_${now}`,
          type: 'DOTS_STEAL',
          payload: { playerId: senderPlayerId, victimId: owner },
          timestamp: now,
        },
      ],
    };
  }

  if (state.pendingStealBy) {
    return { state, error: 'Choose an opponent box to steal first.' };
  }

  const { kind, r, c } = action;
  const hEdges = state.hEdges.map((row) => [...row]);
  const vEdges = state.vEdges.map((row) => [...row]);
  if (kind === 'h') {
    if (r < 0 || r > state.size || c < 0 || c >= state.size) {
      return { state, error: 'Edge out of bounds.' };
    }
    if (hEdges[r][c]) return { state, error: 'Edge already drawn.' };
    hEdges[r][c] = senderPlayerId;
  } else {
    if (r < 0 || r >= state.size || c < 0 || c > state.size) {
      return { state, error: 'Edge out of bounds.' };
    }
    if (vEdges[r][c]) return { state, error: 'Edge already drawn.' };
    vEdges[r][c] = senderPlayerId;
  }

  const boxes = state.boxes.map((row) => [...row]);
  const powerMap = state.powerMap.map((row) => [...row]);
  let closed = 0;
  let gainedDouble = false;
  let gainedSteal = false;

  for (let br = 0; br < state.size; br++) {
    for (let bc = 0; bc < state.size; bc++) {
      if (!boxes[br][bc] && isBoxComplete(hEdges, vEdges, br, bc)) {
        boxes[br][bc] = senderPlayerId;
        closed += 1;
        const pwr = powerMap[br][bc];
        if (pwr === 'double') {
          gainedDouble = true;
          powerMap[br][bc] = null;
        } else if (pwr === 'steal') {
          gainedSteal = true;
          powerMap[br][bc] = null;
        }
      }
    }
  }

  const players = recalcScores(state.players, boxes);
  const winnerId = findWinner(players, boxes);

  const hasEnemyBox = boxes.some((row) => row.some((o) => o && o !== senderPlayerId));
  const pendingStealBy = gainedSteal && hasEnemyBox && !winnerId ? senderPlayerId : null;

  let nextTurnIndex = state.currentTurnIndex;
  let bonusTurnActive = state.bonusTurnActive;
  if (!winnerId && !pendingStealBy) {
    if (closed > 0) {
      if (gainedDouble) bonusTurnActive = true;
    } else if (bonusTurnActive) {
      bonusTurnActive = false;
    } else {
      nextTurnIndex = (state.currentTurnIndex + 1) % players.length;
    }
  }

  const seq = state.seq + 1;
  return {
    state: {
      ...state,
      hEdges,
      vEdges,
      boxes,
      powerMap,
      players,
      currentTurnIndex: nextTurnIndex,
      bonusTurnActive,
      pendingStealBy,
      winnerId,
      seq,
    },
    events: [
      {
        id: `dots_edge_${seq}_${now}`,
        type: closed > 0 ? 'DOTS_BOX' : 'DOTS_EDGE',
        payload: { playerId: senderPlayerId, closed, gainedDouble, gainedSteal },
        timestamp: now,
      },
    ],
  };
}

export function formatDotsLog(events: GameEvent[], state: DotsState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const out: GameLogEntry[] = [];
  for (const e of events) {
    const p = e.payload as { playerId?: string; closed?: number; gainedDouble?: boolean; gainedSteal?: boolean } | undefined;
    const actor = p?.playerId ? byId.get(p.playerId) : undefined;
    if (e.type === 'DOTS_BOX') {
      out.push({
        id: `log_${e.id}`,
        text: `${actor?.nickname ?? 'Player'} closed ${p?.closed ?? 1} box(es)${p?.gainedDouble ? ' + Double Turn!' : ''}${p?.gainedSteal ? ' + Steal!' : ''}`,
        tone: 'info',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: e.timestamp,
      });
    } else if (e.type === 'DOTS_STEAL') {
      out.push({
        id: `log_${e.id}`,
        text: `⚡ ${actor?.nickname ?? 'Player'} stole an opponent box!`,
        tone: 'warning',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: e.timestamp,
      });
    }
  }
  return out;
}

