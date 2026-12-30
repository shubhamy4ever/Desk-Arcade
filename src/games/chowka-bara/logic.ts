import type { RoomPlayer } from '../../types/protocol';

// 5x5 spiral path has 25 positions (0..23 outer/inner, 24 = center home!)
export const CHOWKA_SAFE = new Set([0, 4, 8, 12, 16, 20, 24]);

export interface ChowkaPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  seat: number;
  tokens: number[]; // 0..24 (24 = center win)
  hasCaptured: boolean; // hit-to-enter-inner-ring rule
}

export interface ChowkaState {
  players: ChowkaPlayer[];
  currentTurnIndex: number;
  phase: 'roll' | 'move' | 'finished';
  cowries: boolean[] | null;
  rollValue: number | null;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type ChowkaAction = { type: 'ROLL' } | { type: 'MOVE'; tokenIndex: number };

export function createInitialChowkaState(roomPlayers: RoomPlayer[]): ChowkaState {
  return {
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      seat: i,
      tokens: [0, 0],
      hasCaptured: false,
    })),
    currentTurnIndex: 0,
    phase: 'roll',
    cowries: null,
    rollValue: null,
    lastBanner: 'Roll the 4 cowrie shells!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceChowka(
  state: ChowkaState,
  action: ChowkaAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: ChowkaState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'ROLL') {
    if (state.phase !== 'roll') return { state, error: 'Move a token first.' };
    const cowries = [0, 1, 2, 3].map(() => rng() < 0.5);
    const up = cowries.filter(Boolean).length;
    const val = up === 0 ? 8 : up; // 0 up = 8 (Ashta), 1..4 = 1..4
    const canMove = active.tokens.some((t) => {
      const target = t + val;
      if (target > 24) return false;
      if (target >= 16 && !active.hasCaptured) return false;
      return true;
    });
    if (!canMove) {
      return {
        state: {
          ...state,
          cowries,
          rollValue: val,
          currentTurnIndex: (pIdx + 1) % state.players.length,
          lastBanner: `${active.nickname} rolled ${val} — no legal move.`,
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        cowries,
        rollValue: val,
        phase: 'move',
        lastBanner: `${active.nickname} rolled ${val}!${val === 4 || val === 8 ? ' (Bonus roll!)' : ''}`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'move' || state.rollValue === null) return { state, error: 'Roll first.' };
  const cur = active.tokens[action.tokenIndex];
  if (cur === undefined) return { state, error: 'Invalid token.' };
  const target = cur + state.rollValue;
  if (target > 24) return { state, error: 'Need exact roll to enter the center.' };
  if (target >= 16 && !active.hasCaptured) {
    return { state, error: 'Capture a rival token first to enter the inner ring!' };
  }

  const players = state.players.map((p) => ({ ...p, tokens: [...p.tokens] }));
  const me = players[pIdx];
  me.tokens[action.tokenIndex] = target;

  let captured = false;
  if (target < 24 && !CHOWKA_SAFE.has(target)) {
    const absPos = (me.seat * 4 + target) % 16;
    for (const opp of players) {
      if (opp.id === me.id) continue;
      for (let t = 0; t < opp.tokens.length; t++) {
        if (opp.tokens[t] > 0 && opp.tokens[t] < 16 && (opp.seat * 4 + opp.tokens[t]) % 16 === absPos) {
          opp.tokens[t] = 0;
          me.hasCaptured = true;
          captured = true;
        }
      }
    }
  }

  const won = me.tokens.every((t) => t === 24);
  const bonus = state.rollValue === 4 || state.rollValue === 8 || captured;
  return {
    state: {
      ...state,
      players,
      phase: won ? 'finished' : 'roll',
      rollValue: null,
      currentTurnIndex: won || bonus ? pIdx : (pIdx + 1) % players.length,
      lastBanner: won
        ? `${me.nickname} reached center and wins!`
        : captured
          ? `${me.nickname} hit a rival — inner ring unlocked!`
          : `${me.nickname} moved token ${action.tokenIndex + 1} to ${target}.`,
      winnerId: won ? me.id : null,
      seq: state.seq + 1,
    },
  };
}
