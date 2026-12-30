import type { RoomPlayer } from '../../types/protocol';

export const BS_SIZE = 10;
export const SHIP_LENGTHS = [5, 4, 3, 3, 2];

export interface BattleshipPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  ships: boolean[][];
  shotsReceived: ('hit' | 'miss' | null)[][];
  ready: boolean;
}

export interface BattleshipState {
  phase: 'setup' | 'battle' | 'finished';
  players: BattleshipPlayerInternal[];
  currentTurnIndex: number;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type BattleshipAction = { type: 'RANDOMIZE_FLEET' } | { type: 'READY' } | { type: 'FIRE'; r: number; c: number };

function emptyBoolGrid(): boolean[][] {
  return Array.from({ length: BS_SIZE }, () => Array<boolean>(BS_SIZE).fill(false));
}

function emptyShotGrid(): ('hit' | 'miss' | null)[][] {
  return Array.from({ length: BS_SIZE }, () => Array<'hit' | 'miss' | null>(BS_SIZE).fill(null));
}

export function generateRandomFleet(rng: () => number = Math.random): boolean[][] {
  const g = emptyBoolGrid();
  for (const len of SHIP_LENGTHS) {
    let placed = false;
    while (!placed) {
      const horiz = rng() < 0.5;
      const r = Math.floor(rng() * (horiz ? BS_SIZE : BS_SIZE - len + 1));
      const c = Math.floor(rng() * (horiz ? BS_SIZE - len + 1 : BS_SIZE));
      let ok = true;
      for (let k = 0; k < len; k++) {
        const rr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        if (g[rr][cc]) ok = false;
      }
      if (ok) {
        for (let k = 0; k < len; k++) g[horiz ? r : r + k][horiz ? c + k : c] = true;
        placed = true;
      }
    }
  }
  return g;
}

export function createInitialBattleshipState(roomPlayers: RoomPlayer[]): BattleshipState {
  return {
    phase: 'setup',
    players: roomPlayers.slice(0, 2).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      ships: generateRandomFleet(),
      shotsReceived: emptyShotGrid(),
      ready: false,
    })),
    currentTurnIndex: 0,
    lastBanner: 'Randomize your fleet or tap Ready!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceBattleship(
  state: BattleshipState,
  action: BattleshipAction,
  senderPlayerId: string
): { state: BattleshipState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };

  if (state.phase === 'setup') {
    if (action.type === 'RANDOMIZE_FLEET') {
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, ships: generateRandomFleet() } : p));
      return { state: { ...state, players, seq: state.seq + 1 } };
    }
    if (action.type === 'READY') {
      const players = state.players.map((p, i) => (i === pIdx ? { ...p, ready: true } : p));
      const allReady = players.every((p) => p.ready);
      return {
        state: {
          ...state,
          players,
          phase: allReady ? 'battle' : 'setup',
          lastBanner: allReady ? 'Battle stations! Fire on enemy waters!' : state.lastBanner,
          seq: state.seq + 1,
        },
      };
    }
    return { state };
  }

  if (action.type !== 'FIRE') return { state };
  if (pIdx !== state.currentTurnIndex) return { state, error: 'Not your turn.' };
  const oppIdx = 1 - pIdx;
  const opp = state.players[oppIdx];
  const { r, c } = action;
  if (r < 0 || r >= BS_SIZE || c < 0 || c >= BS_SIZE) return { state, error: 'Out of bounds.' };
  if (opp.shotsReceived[r][c] !== null) return { state, error: 'Already fired there.' };

  const isHit = opp.ships[r][c];
  const nextShots = opp.shotsReceived.map((row) => [...row]);
  nextShots[r][c] = isHit ? 'hit' : 'miss';
  const players = state.players.map((p, i) => (i === oppIdx ? { ...p, shotsReceived: nextShots } : p));

  let remaining = 0;
  for (let rr = 0; rr < BS_SIZE; rr++) {
    for (let cc = 0; cc < BS_SIZE; cc++) {
      if (opp.ships[rr][cc] && nextShots[rr][cc] !== 'hit') remaining++;
    }
  }
  const winnerId = remaining === 0 ? senderPlayerId : null;
  return {
    state: {
      ...state,
      players,
      phase: winnerId ? 'finished' : 'battle',
      currentTurnIndex: winnerId || isHit ? pIdx : oppIdx,
      lastBanner: winnerId
        ? `${state.players[pIdx].nickname} sank the entire fleet!`
        : isHit
          ? `HIT at (${r + 1},${c + 1})! Fire again!`
          : `Miss at (${r + 1},${c + 1}).`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectBattleship(state: BattleshipState, playerId: string) {
  const me = state.players.find((p) => p.id === playerId) || state.players[0];
  const opp = state.players.find((p) => p.id !== me.id) || state.players[1];
  // SECURITY: Never send opponent ship coordinates!
  return {
    phase: state.phase,
    myShips: me.ships,
    myShotsReceived: me.shotsReceived,
    myReady: me.ready,
    enemyShots: opp.shotsReceived,
    players: state.players.map((p) => ({ id: p.id, nickname: p.nickname, color: p.color, emoji: p.emoji, ready: p.ready })),
    currentTurnPlayerId: state.phase === 'battle' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

