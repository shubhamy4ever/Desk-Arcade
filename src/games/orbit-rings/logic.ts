import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface OrbitPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  score: number;
  streak: number;
  orbAngle: number;
  angularSpeed: number; // rad/s (signed for direction!)
  targetAngle: number;
  arcSpan: number; // radians (58° down to 32°)
  lockoutUntilMs: number;
}

export interface OrbitState {
  players: OrbitPlayer[];
  simTimeMs: number;
  timeLimitMs: number;
  lastEvent: { seq: number; playerId: string; hit: boolean; gained: number } | null;
  winnerId: string | null;
  seq: number;
}

export type OrbitAction =
  | { type: 'STRIKE'; orbAngle?: number }
  | { type: 'TICK_SIM'; dtMs?: number };

const TAU = Math.PI * 2;
const BASE_SPEED = 2.0; // rad/s
const MAX_SPEED = 4.6;
const DEG = Math.PI / 180;

function normAngle(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, TAU - d);
}

function arcSpanForStreak(streak: number): number {
  const deg = Math.max(32, 58 - (Math.min(5, streak) - 1) * 6.5);
  return deg * DEG;
}

export function createInitialOrbitState(roomPlayers: RoomPlayer[]): OrbitState {
  return {
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      streak: 1,
      orbAngle: (i * 0.9) % TAU,
      angularSpeed: BASE_SPEED,
      targetAngle: normAngle(i * 0.9 + Math.PI * 0.75),
      arcSpan: arcSpanForStreak(1),
      lockoutUntilMs: 0,
    })),
    simTimeMs: 0,
    timeLimitMs: 40000,
    lastEvent: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceOrbit(
  state: OrbitState,
  action: OrbitAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: OrbitState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_SIM') {
    const dt = Math.max(8, Math.min(80, action.dtMs ?? 33.33));
    const dtSec = dt / 1000;
    const players = state.players.map((p) => ({
      ...p,
      orbAngle: normAngle(p.orbAngle + p.angularSpeed * dtSec),
    }));
    const simTimeMs = state.simTimeMs + dt;
    const winnerId =
      simTimeMs >= state.timeLimitMs
        ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
        : null;
    return { state: { ...state, players, simTimeMs, winnerId, seq: state.seq + 1 } };
  }

  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const cur = state.players[idx];
  if (state.simTimeMs < cur.lockoutUntilMs) return { state };

  const orbAtStrike = action.orbAngle !== undefined ? normAngle(action.orbAngle) : cur.orbAngle;
  const hit = angleDiff(orbAtStrike, cur.targetAngle) <= cur.arcSpan * 0.56;
  const seq = state.seq + 1;
  const gained = hit ? Math.min(5, cur.streak) : 0;

  const players = state.players.map((p, i) => {
    if (i !== idx) return p;
    if (hit) {
      const nextStreak = Math.min(5, p.streak + 1);
      const nextMag = Math.min(MAX_SPEED, Math.abs(p.angularSpeed) + 0.24);
      const dir = p.angularSpeed >= 0 ? -1 : 1; // Reverse immediately on hit!
      // Spawn new arc at least 90° away from current orb position
      const nextTarget = normAngle(orbAtStrike + (Math.PI * 0.5 + rng() * Math.PI));
      return {
        ...p,
        score: p.score + gained,
        streak: nextStreak,
        angularSpeed: dir * nextMag,
        targetAngle: nextTarget,
        arcSpan: arcSpanForStreak(nextStreak),
      };
    }
    return {
      ...p,
      streak: 1,
      angularSpeed: (p.angularSpeed >= 0 ? 1 : -1) * BASE_SPEED,
      arcSpan: arcSpanForStreak(1),
      lockoutUntilMs: state.simTimeMs + 350, // 0.35s anti-mash lockout
    };
  });

  return {
    state: {
      ...state,
      players,
      lastEvent: { seq, playerId: cur.id, hit, gained },
      seq,
    },
  };
}

export function getOrbitBotAction(
  state: OrbitState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): OrbitAction | null {
  if (state.winnerId) return null;
  const p = state.players.find((x) => x.id === botId);
  if (!p) return null;
  if (state.simTimeMs < p.lockoutUntilMs) return { type: 'TICK_SIM', dtMs: 80 };
  const jitterDeg = difficulty === 'smart' ? 3 : difficulty === 'normal' ? 8 : 16;
  const jitter = ((Math.random() - 0.5) * 2 * jitterDeg) * DEG;
  const prob = difficulty === 'smart' ? 0.92 : difficulty === 'normal' ? 0.72 : 0.5;
  const angle = Math.random() < prob ? p.targetAngle + jitter : p.targetAngle + Math.PI;
  return { type: 'STRIKE', orbAngle: angle };
}

export function projectOrbit(state: OrbitState) {
  return state;
}
