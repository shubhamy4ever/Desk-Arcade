import type { RoomPlayer } from '../../types/protocol';

export interface LudoConfig {
  quickMode: boolean; // true = 1 unlocked, 2 home to win; false = 4 home to win
}

export const DEFAULT_LUDO_CONFIG: LudoConfig = { quickMode: true };

// 52-tile outer track, each player enters offset by seat*13, then 6 home-stretch steps -> 57 = home
export const LUDO_SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export interface LudoPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  seat: number;
  // progress: -1 = base, 0..50 = outer track steps from start, 51..56 = home lane, 57 = finished
  tokens: number[];
}

export interface LudoState {
  config: LudoConfig;
  players: LudoPlayer[];
  currentTurnIndex: number;
  phase: 'roll' | 'move' | 'finished';
  dice: number | null;
  sixStreak: number;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type LudoAction = { type: 'ROLL' } | { type: 'MOVE_TOKEN'; tokenIndex: number };

export function createInitialLudoState(
  roomPlayers: RoomPlayer[],
  config: LudoConfig = DEFAULT_LUDO_CONFIG
): LudoState {
  const safe: LudoConfig = { ...DEFAULT_LUDO_CONFIG, ...config };
  const players: LudoPlayer[] = roomPlayers.slice(0, 4).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    seat: i,
    tokens: safe.quickMode ? [0, -1, -1, -1] : [-1, -1, -1, -1],
  }));
  return {
    config: safe,
    players,
    currentTurnIndex: 0,
    phase: 'roll',
    dice: null,
    sixStreak: 0,
    lastBanner: 'Roll the die to begin!',
    winnerId: null,
    seq: 0,
  };
}

export function getGlobalPos(seat: number, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (seat * 13 + progress) % 52;
}

export function getMovableTokens(player: LudoPlayer, dice: number): number[] {
  const out: number[] = [];
  player.tokens.forEach((prog, idx) => {
    if (prog === -1) {
      if (dice === 6) out.push(idx);
    } else if (prog + dice <= 57) {
      out.push(idx);
    }
  });
  return out;
}

export function reduceLudo(
  state: LudoState,
  action: LudoAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: LudoState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'ROLL') {
    if (state.phase !== 'roll') return { state, error: 'Move a token first.' };
    const dice = Math.floor(rng() * 6) + 1;
    const sixStreak = dice === 6 ? state.sixStreak + 1 : 0;
    if (sixStreak >= 3) {
      return {
        state: {
          ...state,
          dice,
          sixStreak: 0,
          currentTurnIndex: (pIdx + 1) % state.players.length,
          lastBanner: `${active.nickname} rolled 3 sixes — turn forfeited!`,
          seq: state.seq + 1,
        },
      };
    }
    const movable = getMovableTokens(active, dice);
    if (movable.length === 0) {
      return {
        state: {
          ...state,
          dice,
          sixStreak: 0,
          currentTurnIndex: (pIdx + 1) % state.players.length,
          lastBanner: `${active.nickname} rolled ${dice} — no legal move.`,
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        dice,
        sixStreak,
        phase: 'move',
        lastBanner: `${active.nickname} rolled ${dice}!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'move' || state.dice === null) return { state, error: 'Roll first.' };
  const movable = getMovableTokens(active, state.dice);
  if (!movable.includes(action.tokenIndex)) return { state, error: 'That token cannot move.' };

  const players = state.players.map((p) => ({ ...p, tokens: [...p.tokens] }));
  const me = players[pIdx];
  const prev = me.tokens[action.tokenIndex];
  const next = prev === -1 ? 0 : prev + state.dice;
  me.tokens[action.tokenIndex] = next;

  let captured = false;
  const gPos = getGlobalPos(me.seat, next);
  if (gPos !== null && !LUDO_SAFE_INDICES.has(gPos)) {
    for (const opp of players) {
      if (opp.id === me.id) continue;
      for (let t = 0; t < opp.tokens.length; t++) {
        if (getGlobalPos(opp.seat, opp.tokens[t]) === gPos) {
          opp.tokens[t] = -1;
          captured = true;
        }
      }
    }
  }

  const targetHome = state.config.quickMode ? 2 : 4;
  const finishedCount = me.tokens.filter((t) => t === 57).length;
  const winnerId = finishedCount >= targetHome ? me.id : null;
  const extraTurn = state.dice === 6 || captured || next === 57;

  return {
    state: {
      ...state,
      players,
      phase: winnerId ? 'finished' : 'roll',
      dice: null,
      sixStreak: extraTurn && state.dice === 6 ? state.sixStreak : 0,
      currentTurnIndex: winnerId || extraTurn ? pIdx : (pIdx + 1) % players.length,
      lastBanner: winnerId
        ? `${me.nickname} wins!`
        : captured
          ? `${me.nickname} captured a rival token (+extra roll)!`
          : `${me.nickname} moved token ${action.tokenIndex + 1}.`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}
