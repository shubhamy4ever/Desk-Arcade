import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type TrafficPhase = 'ready' | 'lamps' | 'hold' | 'go' | 'reveal' | 'finished';

export interface TrafficPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  score: number;
  holding: boolean;
  failed: boolean;
  reactionMs: number | null;
  bestReactionMs: number | null;
}

export interface TrafficLightState {
  phase: TrafficPhase;
  round: number;
  maxRounds: number;
  litLamps: number; // 0..5
  lightsOutAt: number;
  holdDurationMs: number;
  players: TrafficPlayer[];
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type TrafficLightAction =
  | { type: 'HOLD_DOWN' }
  | { type: 'RELEASE'; reactionMs?: number }
  | { type: 'START_COUNTDOWN' }
  | { type: 'ADVANCE_LAMP' }
  | { type: 'LIGHTS_OUT' }
  | { type: 'NEXT_ROUND' };

function finalizeRound(state: TrafficLightState, players: TrafficPlayer[]): TrafficLightState {
  const valid = players
    .filter((p) => !p.failed && p.reactionMs !== null)
    .sort((a, b) => (a.reactionMs ?? 9999) - (b.reactionMs ?? 9999));
  const scale = players.length === 2 ? [1, 0] : [3, 2, 1, 0];
  const bonus: Record<string, number> = {};
  valid.forEach((p, idx) => {
    bonus[p.id] = scale[idx] ?? 0;
  });

  const scored = players.map((p) => ({
    ...p,
    score: p.score + (bonus[p.id] ?? 0),
    bestReactionMs:
      p.reactionMs !== null && !p.failed
        ? p.bestReactionMs === null
          ? p.reactionMs
          : Math.min(p.bestReactionMs, p.reactionMs)
        : p.bestReactionMs,
  }));

  const done = state.round >= state.maxRounds;
  const winnerId = done
    ? [...scored].sort(
        (a, b) =>
          b.score - a.score || (a.bestReactionMs ?? 9999) - (b.bestReactionMs ?? 9999)
      )[0]?.id ?? scored[0].id
    : null;

  return {
    ...state,
    players: scored,
    phase: done ? 'finished' : 'reveal',
    winnerId,
    lastBanner: winnerId
      ? `🏆 ${scored.find((p) => p.id === winnerId)?.nickname} wins the F1 Reaction Cup!`
      : valid[0]
        ? `⚡ Fastest: ${valid[0].nickname} (${valid[0].reactionMs}ms)!`
        : 'All drivers false-started!',
    seq: state.seq + 1,
  };
}

export function createInitialTrafficState(
  roomPlayers: RoomPlayer[],
  _config?: unknown,
  rng: () => number = Math.random
): TrafficLightState {
  return {
    phase: 'ready',
    round: 1,
    maxRounds: 3,
    litLamps: 0,
    lightsOutAt: 0,
    holdDurationMs: Math.round(900 + rng() * 2500),
    players: roomPlayers.slice(0, 8).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      holding: false,
      failed: false,
      reactionMs: null,
      bestReactionMs: null,
    })),
    lastBanner: 'HOLD YOUR BUTTON! Countdown begins when all drivers hold.',
    winnerId: null,
    seq: 0,
  };
}

export function reduceTraffic(
  state: TrafficLightState,
  action: TrafficLightAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: TrafficLightState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const seq = state.seq + 1;

  if (action.type === 'HOLD_DOWN') {
    if (state.phase !== 'ready') return { state };
    const players = state.players.map((p) =>
      p.id === senderPlayerId ? { ...p, holding: true } : p
    );
    const allHolding = players.every((p) => p.holding);
    return {
      state: {
        ...state,
        players,
        phase: allHolding ? 'lamps' : 'ready',
        litLamps: allHolding ? 1 : 0,
        lastBanner: allHolding
          ? '🔴 Lights sequence started — DO NOT RELEASE EARLY!'
          : 'Waiting for all drivers to hold…',
        seq,
      },
    };
  }

  if (action.type === 'START_COUNTDOWN') {
    if (state.phase !== 'ready') return { state };
    return {
      state: {
        ...state,
        phase: 'lamps',
        litLamps: 1,
        lastBanner: '🔴 Lights sequence started — HOLD STEADY!',
        seq,
      },
    };
  }

  if (action.type === 'ADVANCE_LAMP') {
    if (state.phase !== 'lamps') return { state };
    const nextLamps = Math.min(5, state.litLamps + 1);
    return {
      state: {
        ...state,
        litLamps: nextLamps,
        phase: nextLamps >= 5 ? 'hold' : 'lamps',
        seq,
      },
    };
  }

  if (action.type === 'LIGHTS_OUT') {
    if (state.phase !== 'hold' && state.phase !== 'lamps') return { state };
    return {
      state: {
        ...state,
        phase: 'go',
        litLamps: 0,
        lightsOutAt: Date.now(),
        lastBanner: '⚡ LIGHTS OUT — RELEASE NOW!',
        seq,
      },
    };
  }

  if (action.type === 'RELEASE') {
    const me = state.players.find((p) => p.id === senderPlayerId);
    if (!me || me.failed || me.reactionMs !== null) return { state };

    // False start if released before LIGHTS OUT!
    if (state.phase === 'lamps' || state.phase === 'hold') {
      const players = state.players.map((p) =>
        p.id === senderPlayerId ? { ...p, holding: false, failed: true, reactionMs: null } : p
      );
      if (players.every((p) => p.failed || p.reactionMs !== null)) {
        return { state: finalizeRound(state, players) };
      }
      return {
        state: {
          ...state,
          players,
          lastBanner: `❌ FALSE START! ${me.nickname} released early!`,
          seq,
        },
      };
    }

    if (state.phase === 'go') {
      const serverMs = Math.max(40, Date.now() - state.lightsOutAt);
      const ms = action.reactionMs !== undefined ? Math.max(40, Math.round(action.reactionMs)) : serverMs;
      const players = state.players.map((p) =>
        p.id === senderPlayerId ? { ...p, holding: false, reactionMs: ms } : p
      );
      if (players.every((p) => p.failed || p.reactionMs !== null)) {
        return { state: finalizeRound(state, players) };
      }
      return { state: { ...state, players, seq } };
    }
    return { state };
  }

  if (state.phase !== 'reveal') return { state };
  return {
    state: {
      ...state,
      phase: 'ready',
      round: state.round + 1,
      litLamps: 0,
      lightsOutAt: 0,
      holdDurationMs: Math.round(900 + rng() * 2500),
      players: state.players.map((p) => ({
        ...p,
        holding: false,
        failed: false,
        reactionMs: null,
      })),
      lastBanner: `Round ${state.round + 1} — HOLD YOUR BUTTON!`,
      seq,
    },
  };
}

export function getTrafficBotAction(
  state: TrafficLightState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): TrafficLightAction | null {
  const me = state.players.find((p) => p.id === botId);
  if (!me || state.phase === 'finished') return null;

  if (state.phase === 'ready') {
    return me.holding ? { type: 'START_COUNTDOWN' } : { type: 'HOLD_DOWN' };
  }
  if (state.phase === 'lamps') {
    const falseChance = difficulty === 'smart' ? 0.01 : difficulty === 'normal' ? 0.03 : 0.08;
    if (Math.random() < falseChance && !me.failed) return { type: 'RELEASE' };
    return { type: 'ADVANCE_LAMP' };
  }
  if (state.phase === 'hold') {
    return { type: 'LIGHTS_OUT' };
  }
  if (state.phase === 'go' && !me.failed && me.reactionMs === null) {
    const [minMs, maxMs] =
      difficulty === 'smart' ? [165, 245] : difficulty === 'normal' ? [230, 340] : [340, 520];
    return {
      type: 'RELEASE',
      reactionMs: Math.round(minMs + Math.random() * (maxMs - minMs)),
    };
  }
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  return null;
}

export function projectTraffic(state: TrafficLightState) {
  return state;
}
