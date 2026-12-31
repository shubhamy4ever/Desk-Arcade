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
  fadeAtMs: number; // 1500ms
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    score: number;
    totalErrMs: number;
    roundsPlayed: number;
  }>;
  stops: Record<string, number>;
  lastRoundWinnerId: string | null;
  winnerId: string | null;
  seq: number;
}

export type SilentTimerAction =
  | { type: 'STOP'; elapsedMs?: number }
  | { type: 'TIMEOUT_LOCK' }
  | { type: 'NEXT_ROUND' };

function pickTargetMs(rng: () => number): number {
  return (40 + Math.floor(rng() * 71)) * 100; // 4.00s .. 11.00s
}

function awardRound(state: SilentTimerState, stops: Record<string, number>): SilentTimerState {
  const ranked = [...state.players].sort(
    (a, b) =>
      Math.abs((stops[a.id] ?? state.targetMs + 5000) - state.targetMs) -
      Math.abs((stops[b.id] ?? state.targetMs + 5000) - state.targetMs)
  );
  const scale = state.players.length === 2 ? [1, 0] : [3, 2, 1];
  const ptsById: Record<string, number> = {};
  ranked.forEach((p, idx) => {
    ptsById[p.id] = scale[idx] ?? 0;
  });

  const players = state.players.map((p) => {
    const err = Math.abs((stops[p.id] ?? state.targetMs + 5000) - state.targetMs);
    return {
      ...p,
      score: p.score + (ptsById[p.id] ?? 0),
      totalErrMs: p.totalErrMs + err,
      roundsPlayed: p.roundsPlayed + 1,
    };
  });

  const rWin = ranked[0]?.id ?? null;
  const done = state.round >= state.config.rounds;
  const winnerId = done
    ? [...players].sort((a, b) => b.score - a.score || a.totalErrMs - b.totalErrMs)[0]?.id ?? rWin
    : null;

  return {
    ...state,
    players,
    stops,
    lastRoundWinnerId: rWin,
    phase: done ? 'finished' : 'reveal',
    winnerId,
    seq: state.seq + 1,
  };
}

export function createInitialSilentTimerState(
  roomPlayers: RoomPlayer[],
  config: SilentTimerConfig = DEFAULT_SILENT_TIMER_CONFIG,
  rng: () => number = Math.random
): SilentTimerState {
  const safe: SilentTimerConfig = { rounds: config?.rounds === 5 ? 5 : 3 };
  return {
    config: safe,
    phase: 'counting',
    round: 1,
    targetMs: pickTargetMs(rng),
    roundStartedAt: Date.now(),
    fadeAtMs: 1500,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      totalErrMs: 0,
      roundsPlayed: 0,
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
    if (state.stops[senderPlayerId] !== undefined) return { state, error: 'Already locked in.' };
    const serverElapsed = Math.max(0, Date.now() - state.roundStartedAt);
    const maxCap = state.targetMs + 5000;
    const raw = action.elapsedMs !== undefined ? action.elapsedMs : serverElapsed;
    const clamped = Math.max(0, Math.min(maxCap, Math.round(raw)));
    const stops = { ...state.stops, [senderPlayerId]: clamped };
    if (state.players.every((p) => stops[p.id] !== undefined)) {
      return { state: awardRound(state, stops) };
    }
    return { state: { ...state, stops, seq: state.seq + 1 } };
  }

  if (action.type === 'TIMEOUT_LOCK') {
    if (state.phase !== 'counting') return { state };
    const maxCap = state.targetMs + 5000;
    const stops = { ...state.stops };
    for (const p of state.players) {
      if (stops[p.id] === undefined) stops[p.id] = maxCap;
    }
    return { state: awardRound(state, stops) };
  }

  if (state.phase !== 'reveal') return { state, error: 'Not in reveal phase.' };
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

function gaussianRand(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function getSilentTimerBotAction(
  state: SilentTimerState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SilentTimerAction | null {
  if (state.phase === 'counting' && state.stops[botId] === undefined) {
    const sigma = difficulty === 'smart' ? 180 : difficulty === 'normal' ? 450 : 900;
    const elapsed = Math.max(400, state.targetMs + gaussianRand() * sigma);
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
    fadeAtMs: state.fadeAtMs,
    players: state.players,
    stoppedIds: Object.keys(state.stops),
    myStop: state.stops[playerId] ?? null,
    // SECURITY: NEVER leak opponent stopped times until reveal phase!
    stops: state.phase === 'counting' ? {} : state.stops,
    lastRoundWinnerId: state.lastRoundWinnerId,
    winnerId: state.winnerId,
  };
}
