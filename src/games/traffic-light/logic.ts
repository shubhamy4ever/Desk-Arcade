import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type SignalColor = 'green' | 'yellow' | 'red';

export interface TrafficLightState {
  signal: SignalColor;
  phaseChangedAt: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; pos: number; stunnedUntil: number }>;
  finishPos: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type TrafficLightAction =
  | { type: 'STEP' }
  | { type: 'CYCLE_SIGNAL' };

export function createInitialTrafficState(roomPlayers: RoomPlayer[]): TrafficLightState {
  return {
    signal: 'green',
    phaseChangedAt: Date.now(),
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      pos: 0,
      stunnedUntil: 0,
    })),
    finishPos: 100,
    lastBanner: '🟢 GREEN LIGHT — Sprint forward! Freeze on RED!',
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
  if (state.winnerId) return { state, error: 'Race finished.' };

  if (action.type === 'CYCLE_SIGNAL') {
    const next: SignalColor =
      state.signal === 'green' ? 'yellow' : state.signal === 'yellow' ? 'red' : 'green';
    const banner =
      next === 'green'
        ? '🟢 GREEN — GO! GO! GO!'
        : next === 'yellow'
          ? '🟡 YELLOW — Slow down!'
          : '🔴 RED — FREEZE!';
    return {
      state: {
        ...state,
        signal: next,
        phaseChangedAt: Date.now(),
        lastBanner: banner,
        seq: state.seq + 1,
      },
    };
  }

  // STEP
  const now = Date.now();
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };
  if (now < me.stunnedUntil) return { state, error: 'Stunned! Wait 1s.' };

  if (state.signal === 'red') {
    const players = state.players.map((p) =>
      p.id === senderPlayerId
        ? { ...p, pos: Math.max(0, p.pos - 12), stunnedUntil: now + 1100 }
        : p
    );
    return {
      state: {
        ...state,
        players,
        lastBanner: `🚨 CAUGHT! ${me.nickname} moved on RED (−12m)!`,
        seq: state.seq + 1,
      },
    };
  }

  const gain = state.signal === 'green' ? 6 + Math.floor(rng() * 3) : 4;
  const nextPos = Math.min(state.finishPos, me.pos + gain);
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, pos: nextPos } : p
  );
  const won = nextPos >= state.finishPos;
  return {
    state: {
      ...state,
      players,
      winnerId: won ? senderPlayerId : null,
      lastBanner: won
        ? `🏁 ${me.nickname} crossed the finish line first!`
        : state.lastBanner,
      seq: state.seq + 1,
    },
  };
}

export function getTrafficBotAction(
  state: TrafficLightState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): TrafficLightAction | null {
  if (state.winnerId) return null;
  if (state.players[0]?.id === botId && Math.random() < 0.25) {
    return { type: 'CYCLE_SIGNAL' };
  }
  if (state.signal === 'red') {
    const slipChance = difficulty === 'smart' ? 0.03 : difficulty === 'normal' ? 0.14 : 0.3;
    return Math.random() < slipChance ? { type: 'STEP' } : null;
  }
  return { type: 'STEP' };
}

export function projectTraffic(state: TrafficLightState) {
  return state;
}

