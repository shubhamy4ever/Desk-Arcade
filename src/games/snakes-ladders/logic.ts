import type { RoomPlayer } from '../../types/protocol';

export interface SnakesConfig {
  chaosMode: boolean;
}

export const DEFAULT_SNAKES_CONFIG: SnakesConfig = { chaosMode: true };

export const LADDERS: Record<number, number> = {
  4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91,
};

export const SNAKES: Record<number, number> = {
  17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78,
};

export const CHAOS_TILES: Record<number, 'shield' | 'swap' | 'double'> = {
  12: 'shield',
  27: 'double',
  45: 'swap',
  58: 'shield',
  74: 'double',
  88: 'swap',
};

export interface SnakesState {
  config: SnakesConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; pos: number; hasShield: boolean }>;
  currentTurnIndex: number;
  lastDice: number | null;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type SnakesAction = { type: 'ROLL' };

export function createInitialSnakesState(
  roomPlayers: RoomPlayer[],
  config: SnakesConfig = DEFAULT_SNAKES_CONFIG
): SnakesState {
  return {
    config: { ...DEFAULT_SNAKES_CONFIG, ...config },
    players: roomPlayers.slice(0, 6).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      pos: 1,
      hasShield: false,
    })),
    currentTurnIndex: 0,
    lastDice: null,
    lastBanner: 'First to square 100 wins!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceSnakes(
  state: SnakesState,
  action: SnakesAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SnakesState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  if (action.type !== 'ROLL') return { state, error: 'Invalid action.' };

  const dice = Math.floor(rng() * 6) + 1;
  const players = state.players.map((p) => ({ ...p }));
  const me = players[pIdx];
  let note = `${me.nickname} rolled ${dice}`;
  let extraRoll = dice === 6;

  if (me.pos + dice <= 100) {
    me.pos += dice;
    if (LADDERS[me.pos]) {
      const dest = LADDERS[me.pos];
      note += ` · Ladder ${me.pos}→${dest}!`;
      me.pos = dest;
    } else if (SNAKES[me.pos]) {
      if (me.hasShield) {
        me.hasShield = false;
        note += ` · Shield blocked snake at ${me.pos}!`;
      } else {
        const dest = SNAKES[me.pos];
        note += ` · Snake ${me.pos}→${dest}!`;
        me.pos = dest;
      }
    } else if (state.config.chaosMode && CHAOS_TILES[me.pos]) {
      const kind = CHAOS_TILES[me.pos];
      if (kind === 'shield') {
        me.hasShield = true;
        note += ' · Got Shield!';
      } else if (kind === 'double') {
        extraRoll = true;
        note += ' · Double Roll!';
      } else if (kind === 'swap') {
        const leader = [...players].sort((a, b) => b.pos - a.pos)[0];
        if (leader && leader.id !== me.id) {
          const tmp = me.pos;
          me.pos = leader.pos;
          leader.pos = tmp;
          note += ` · Swapped with leader ${leader.nickname}!`;
        }
      }
    }
  } else {
    note += ' (overshot 100)';
  }

  const winnerId = me.pos === 100 ? me.id : null;
  return {
    state: {
      ...state,
      players,
      lastDice: dice,
      lastBanner: winnerId ? `${me.nickname} reached 100 and wins!` : note,
      currentTurnIndex: winnerId || extraRoll ? pIdx : (pIdx + 1) % players.length,
      winnerId,
      seq: state.seq + 1,
    },
  };
}
