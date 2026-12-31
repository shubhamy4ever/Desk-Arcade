import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface FrogMarker {
  playerId: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  pts: number;
}

export interface FrogPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  score: number;
}

export interface FrogPondState {
  players: FrogPlayer[];
  round: number; // 1 = static target, 2+ = moving target!
  maxRounds: number;
  turnIndex: number;
  targetX: number;
  targetY: number;
  targetBaseY: number;
  targetSpeed: number; // 0 in Round 1, faster each subsequent round
  markers: FrogMarker[]; // landed frog pins for current round
  simTimeMs: number;
  lastJump: {
    seq: number;
    playerId: string;
    x: number;
    y: number;
    pts: number;
    label: string;
  } | null;
  lastSplash: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FrogPondAction =
  | { type: 'JUMP'; angle: number; power: number } // power: 0.1..1.0
  | { type: 'TICK_SIM'; dtMs?: number };

export const FROG_START_X = 160;
export const FROG_START_Y = 258;
export const TARGET_DEFAULT_X = 160;
export const TARGET_DEFAULT_Y = 104;

export function scoreTargetDistance(dist: number): { pts: number; label: string } {
  if (dist <= 14) return { pts: 10, label: '🎯 BULLSEYE +10!' };
  if (dist <= 32) return { pts: 5, label: '🔥 INNER RING +5!' };
  if (dist <= 54) return { pts: 3, label: '✨ MID RING +3' };
  if (dist <= 78) return { pts: 1, label: '🐸 OUTER RING +1' };
  return { pts: 0, label: '💦 WATER MISS (0)' };
}

function speedForRound(round: number): number {
  if (round <= 1) return 0; // Round 1 is STATIC!
  return 1.15 + (round - 2) * 0.48; // Round 2, 3, 4 move progressively faster!
}

export function createInitialFrogsState(
  roomPlayers: RoomPlayer[],
  _rng: () => number = Math.random
): FrogPondState {
  const players = roomPlayers.slice(0, 4).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  return {
    players,
    round: 1,
    maxRounds: 4,
    turnIndex: 0,
    targetX: TARGET_DEFAULT_X,
    targetY: TARGET_DEFAULT_Y,
    targetBaseY: TARGET_DEFAULT_Y,
    targetSpeed: 0,
    markers: [],
    simTimeMs: 0,
    lastJump: null,
    lastSplash: false,
    lastBanner: `Round 1 (Static Target) — ${players[0]?.nickname ?? 'Player'}'s jump!`,
    winnerId: null,
    seq: 0,
  };
}

export function reduceFrogs(
  state: FrogPondState,
  action: FrogPondAction,
  senderPlayerId: string
): { state: FrogPondState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_SIM') {
    const dt = Math.max(8, Math.min(80, action.dtMs ?? 33.33));
    const simTimeMs = state.simTimeMs + dt;
    let targetX = TARGET_DEFAULT_X;
    let targetY = state.targetBaseY;
    if (state.targetSpeed > 0) {
      const t = (simTimeMs / 1000) * state.targetSpeed;
      targetX = 160 + Math.sin(t) * 82;
      targetY = state.targetBaseY + Math.sin(t * 1.45) * 18;
    }
    return {
      state: {
        ...state,
        simTimeMs,
        targetX,
        targetY,
        seq: state.seq + 1,
      },
    };
  }

  const cur = state.players[state.turnIndex];
  if (!cur || cur.id !== senderPlayerId) {
    return { state, error: `Wait for ${cur?.nickname ?? 'current player'}'s turn!` };
  }

  const power = Math.max(0.15, Math.min(1, action.power));
  const jumpDist = 55 + power * 185;
  const landX = Math.max(18, Math.min(302, FROG_START_X + Math.cos(action.angle) * jumpDist));
  const landY = Math.max(18, Math.min(272, FROG_START_Y + Math.sin(action.angle) * jumpDist));

  const dist = Math.hypot(landX - state.targetX, landY - state.targetY);
  const { pts, label } = scoreTargetDistance(dist);
  const seq = state.seq + 1;

  const players = state.players.map((p, i) =>
    i === state.turnIndex ? { ...p, score: p.score + pts } : p
  );
  const marker: FrogMarker = {
    playerId: cur.id,
    color: cur.color,
    emoji: cur.emoji,
    x: landX,
    y: landY,
    pts,
  };

  let nextTurnIndex = state.turnIndex + 1;
  let nextRound = state.round;
  let nextMarkers = [...state.markers, marker];
  let winnerId: string | null = null;
  let nextTargetSpeed = state.targetSpeed;
  let nextTargetX = state.targetX;
  let nextTargetY = state.targetY;
  let banner = `${cur.nickname}: ${label}`;

  if (nextTurnIndex >= players.length) {
    nextTurnIndex = 0;
    if (state.round >= state.maxRounds) {
      winnerId = [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
      banner = `🏆 ${players.find((p) => p.id === winnerId)?.nickname ?? 'Player'} wins Frog Darts!`;
    } else {
      nextRound = state.round + 1;
      nextMarkers = [];
      nextTargetSpeed = speedForRound(nextRound);
      nextTargetX = TARGET_DEFAULT_X;
      nextTargetY = TARGET_DEFAULT_Y;
      banner = `${cur.nickname}: ${label} · Round ${nextRound} (MOVING TARGET)!`;
    }
  }

  return {
    state: {
      ...state,
      players,
      round: nextRound,
      turnIndex: winnerId ? state.turnIndex : nextTurnIndex,
      targetSpeed: nextTargetSpeed,
      targetX: nextTargetX,
      targetY: nextTargetY,
      markers: nextMarkers,
      lastJump: { seq, playerId: cur.id, x: landX, y: landY, pts, label },
      lastSplash: pts === 0,
      lastBanner: banner,
      winnerId,
      seq,
    },
  };
}

export function getFrogsBotAction(
  state: FrogPondState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): FrogPondAction | null {
  if (state.winnerId || state.players[state.turnIndex]?.id !== botId) return null;
  const dx = state.targetX - FROG_START_X;
  const dy = state.targetY - FROG_START_Y;
  const exactAngle = Math.atan2(dy, dx);
  const exactDist = Math.hypot(dx, dy);
  const exactPower = (exactDist - 55) / 185;
  const angNoise = difficulty === 'smart' ? 0.04 : difficulty === 'normal' ? 0.14 : 0.3;
  const pwrNoise = difficulty === 'smart' ? 0.05 : difficulty === 'normal' ? 0.14 : 0.28;
  return {
    type: 'JUMP',
    angle: exactAngle + (Math.random() - 0.5) * angNoise,
    power: Math.max(0.15, Math.min(1, exactPower + (Math.random() - 0.5) * pwrNoise)),
  };
}

export function projectFrogs(state: FrogPondState) {
  return state;
}
