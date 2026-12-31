import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface OrbitState {
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number; streak: number; targetAngle: number; arcSpan: number; dir: 1 | -1 }>;
  targetScore: number;
  lastBanner: string;
  lastHit: boolean;
  winnerId: string | null;
  seq: number;
}

export type OrbitAction = { type: 'STRIKE'; orbAngle: number }; // radians 0..2PI

function normAngle(a: number): number {
  const tau = Math.PI * 2;
  return ((a % tau) + tau) % tau;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, Math.PI * 2 - d);
}

export function createInitialOrbitState(roomPlayers: RoomPlayer[]): OrbitState {
  return {
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      streak: 1,
      targetAngle: (i * 1.4 + 0.8) % (Math.PI * 2),
      arcSpan: 0.72,
      dir: 1,
    })),
    targetScore: 18,
    lastBanner: 'Tap STRIKE when the white orb crosses your neon arc!',
    lastHit: false,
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
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const me = state.players[idx];
  const hit = angleDiff(action.orbAngle, me.targetAngle) <= me.arcSpan * 0.56;

  const players = state.players.map((p, i) => {
    if (i !== idx) return p;
    if (hit) {
      const gained = Math.min(5, p.streak);
      const nextStreak = Math.min(5, p.streak + 1);
      return {
        ...p,
        score: p.score + gained,
        streak: nextStreak,
        targetAngle: normAngle(p.targetAngle + 1.4 + rng() * 2.4),
        arcSpan: Math.max(0.36, 0.72 - (nextStreak - 1) * 0.07),
        dir: (p.dir * -1) as 1 | -1,
      };
    }
    return {
      ...p,
      streak: 1,
      arcSpan: 0.72,
    };
  });
  const updated = players[idx];
  const won = updated.score >= state.targetScore;
  return {
    state: {
      ...state,
      players,
      lastHit: hit,
      lastBanner: won
        ? `🏆 ${updated.nickname} mastered Orbit Rings!`
        : hit
          ? `✨ HIT! ${updated.nickname} scored +${Math.min(5, me.streak)} (streak ×${updated.streak})`
          : `💨 MISS! ${updated.nickname}'s streak reset to ×1.`,
      winnerId: won ? updated.id : null,
      seq: state.seq + 1,
    },
  };
}

export function getOrbitBotAction(
  state: OrbitState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): OrbitAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me) return null;
  const acc = difficulty === 'smart' ? 0.85 : difficulty === 'normal' ? 0.62 : 0.4;
  const angle = Math.random() < acc ? me.targetAngle : me.targetAngle + Math.PI;
  return { type: 'STRIKE', orbAngle: angle };
}

export function projectOrbit(state: OrbitState) {
  return state;
}

