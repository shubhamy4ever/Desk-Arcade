import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SilentTimerConfig {
  rounds: 3 | 5;
}

export const DEFAULT_SILENT_TIMER_CONFIG: SilentTimerConfig = { rounds: 3 };

export interface SilentTimerState {
  config: SilentTimerConfig;
  phase: 'counting' | 'reveal' | 'finished';
  round: number;
  targetMs: number;
  roundStartedAt: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  stops: Record<string, number>; // playerId -> elapsedMs stopped
  lastRoundWinnerId: string | null;
  winnerId: string | null;
  seq: number;
}

export type SilentTimerAction =
  | { type: 'STOP'; elapsedMs: number }
  | { type: 'NEXT_ROUND' };

function pickTargetMs(rng: () => number): number {
  return (55 + Math.floor(rng() * 41)) * 100; // 5.5s .. 9.5s in 100ms steps
}

export function createInitialSilentTimerState(
  roomPlayers: RoomPlayer[],
  config: SilentTimerConfig = DEFAULT_SILENT_TIMER_CONFIG,
  rng: () => number = Math.random
): SilentTimerState {
  const safe = { ...DEFAULT_SILENT_TIMER_CONFIG, ...config };
  return {
    config: safe,
    phase: 'counting',
    round: 1,
    targetMs: pickTargetMs(rng),
    roundStartedAt: Date.now(),
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    stops: {},
    lastRoundWinnerId: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceSilentTimer(
  state: SilentTimerState,
  action: SilentTimerAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SilentTimerState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'STOP') {
    if (state.phase !== 'counting') return { state, error: 'Round already revealed.' };
    if (state.stops[senderPlayerId] !== undefined) return { state, error: 'You already stopped.' };
    const clamped = Math.max(0, Math.min(20000, Math.round(action.elapsedMs)));
    const stops = { ...state.stops, [senderPlayerId]: clamped };
    const allIn = state.players.every((p) => stops[p.id] !== undefined);
    if (!allIn) {
      return { state: { ...state, stops, seq: state.seq + 1 } };
    }
    const ranked = [...state.players].sort(
      (a, b) => Math.abs(stops[a.id] - state.targetMs) - Math.abs(stops[b.id] - state.targetMs)
    );
    const rWin = ranked[0]?.id ?? null;
    const players = state.players.map((p) =>
      p.id === rWin ? { ...p, score: p.score + 1 } : p
    );
    const done = state.round >= state.config.rounds;
    const winnerId = done
      ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? rWin
      : null;
    return {
      state: {
        ...state,
        players,
        stops,
        lastRoundWinnerId: rWin,
        phase: done ? 'finished' : 'reveal',
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  // NEXT_ROUND
  if (state.phase !== 'reveal') return { state, error: 'Wait for reveal first.' };
  return {
    state: {
      ...state,
      phase: 'counting',
      round: state.round + 1,
      targetMs: pickTargetMs(rng),
      roundStartedAt: Date.now(),
      stops: {},
      lastRoundWinnerId: null,
      seq: state.seq + 1,
    },
  };
}

export function getSilentTimerBotAction(
  state: SilentTimerState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SilentTimerAction | null {
  if (state.phase === 'counting' && state.stops[botId] === undefined) {
    const spread = difficulty === 'smart' ? 280 : difficulty === 'normal' ? 750 : 1400;
    const elapsed = state.targetMs + (Math.random() - 0.5) * 2 * spread;
    return { type: 'STOP', elapsedMs: elapsed };
  }
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  return null;
}

export function projectSilentTimer(state: SilentTimerState, playerId: string) {
  return {
    config: state.config,
    phase: state.phase,
    round: state.round,
    targetMs: state.targetMs,
    roundStartedAt: state.roundStartedAt,
    players: state.players,
    stoppedIds: Object.keys(state.stops),
    myStop: state.stops[playerId] ?? null,
    stops: state.phase === 'counting' ? {} : state.stops,
    lastRoundWinnerId: state.lastRoundWinnerId,
    winnerId: state.winnerId,
  };
}

