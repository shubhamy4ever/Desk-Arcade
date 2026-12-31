import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface GrabFishConfig {
  goalFish: 3 | 5;
}

export const DEFAULT_GRAB_FISH_CONFIG: GrabFishConfig = { goalFish: 3 };

export type FishKind = 'goldfish' | 'puffer';

export interface FishEntity {
  id: number;
  kind: FishKind;
  angle: number;
  speed: number; // rad/s
}

export interface CatPawPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  laneAngle: number;
  score: number;
  pawTimerMs: number; // 0 = idle; counts 0..380ms (140 extend / 60 grab / 180 retract)
  pawGrabbed: FishKind | null;
  stunnedUntilMs: number;
}

export interface GrabFishState {
  config: GrabFishConfig;
  players: CatPawPlayer[];
  fish: FishEntity[];
  nextFishId: number;
  simTimeMs: number;
  lastEvent: { seq: number; playerId: string; kind: 'goldfish' | 'puffer' | 'miss' } | null;
  winnerId: string | null;
  seq: number;
}

export type GrabFishAction =
  | { type: 'SHOOT_PAW' }
  | { type: 'TICK_SIM'; dtMs?: number };

const TAU = Math.PI * 2;
const PAW_EXTEND_MS = 140;
const PAW_GRAB_MS = 60;
const PAW_TOTAL_MS = 380;

function normAngle(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, TAU - d);
}

function makeFish(id: number, kind: FishKind, rng: () => number, oppositeOf = 0): FishEntity {
  return {
    id,
    kind,
    angle: normAngle(oppositeOf + Math.PI + (rng() - 0.5) * 1.2),
    speed: (rng() < 0.5 ? 1 : -1) * (1.25 + rng() * 0.7),
  };
}

export function createInitialGrabFishState(
  roomPlayers: RoomPlayer[],
  config: GrabFishConfig = DEFAULT_GRAB_FISH_CONFIG,
  rng: () => number = Math.random
): GrabFishState {
  const safe: GrabFishConfig = { goalFish: config?.goalFish === 5 ? 5 : 3 };
  const list = roomPlayers.slice(0, 4);
  return {
    config: safe,
    players: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      laneAngle: (i / list.length) * TAU,
      score: 0,
      pawTimerMs: 0,
      pawGrabbed: null,
      stunnedUntilMs: 0,
    })),
    fish: [
      makeFish(1, 'goldfish', rng, 0),
      makeFish(2, 'goldfish', rng, Math.PI * 0.8),
      makeFish(3, 'puffer', rng, Math.PI * 1.5),
    ],
    nextFishId: 4,
    simTimeMs: 0,
    lastEvent: null,
    winnerId: null,
    seq: 0,
  };
}

function stepPond(state: GrabFishState, dtMs: number, rng: () => number): GrabFishState {
  const dt = Math.max(8, Math.min(80, dtMs));
  const dtSec = dt / 1000;
  let nextFishId = state.nextFishId;
  let lastEvent = state.lastEvent;
  let seq = state.seq + 1;

  let fish = state.fish.map((f) => ({
    ...f,
    angle: normAngle(f.angle + f.speed * dtSec),
  }));

  const players = state.players.map((p) => {
    if (p.pawTimerMs <= 0) return p;
    const prev = p.pawTimerMs;
    const nextTimer = p.pawTimerMs + dt;
    let score = p.score;
    let pawGrabbed = p.pawGrabbed;
    let stunnedUntilMs = p.stunnedUntilMs;

    // Check grab window (140ms..200ms)
    if (!pawGrabbed && prev <= PAW_EXTEND_MS + PAW_GRAB_MS && nextTimer >= PAW_EXTEND_MS) {
      const hitIdx = fish.findIndex((f) => angleDiff(f.angle, p.laneAngle) < 0.36);
      if (hitIdx !== -1) {
        const hitFish = fish[hitIdx];
        pawGrabbed = hitFish.kind;
        if (hitFish.kind === 'goldfish') {
          score += 1;
          fish[hitIdx] = makeFish(nextFishId++, 'goldfish', rng, p.laneAngle);
          lastEvent = { seq, playerId: p.id, kind: 'goldfish' };
        } else {
          score = Math.max(0, score - 1);
          stunnedUntilMs = state.simTimeMs + 1800;
          fish[hitIdx] = makeFish(nextFishId++, 'puffer', rng, p.laneAngle);
          lastEvent = { seq, playerId: p.id, kind: 'puffer' };
        }
      } else {
        lastEvent = { seq, playerId: p.id, kind: 'miss' };
      }
    }

    if (nextTimer >= PAW_TOTAL_MS) {
      return { ...p, score, pawTimerMs: 0, pawGrabbed: null, stunnedUntilMs };
    }
    return { ...p, score, pawTimerMs: nextTimer, pawGrabbed, stunnedUntilMs };
  });

  const winnerId = players.find((p) => p.score >= state.config.goalFish)?.id ?? null;
  return {
    ...state,
    players,
    fish,
    nextFishId,
    simTimeMs: state.simTimeMs + dt,
    lastEvent,
    winnerId,
    seq,
  };
}

export function reduceGrabFish(
  state: GrabFishState,
  action: GrabFishAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: GrabFishState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_SIM') {
    return { state: stepPond(state, action.dtMs ?? 33.33, rng) };
  }

  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const p = state.players[idx];
  if (state.simTimeMs < p.stunnedUntilMs) return { state };
  if (p.pawTimerMs > 0) return { state };

  const players = state.players.map((pl, i) =>
    i === idx ? { ...pl, pawTimerMs: 1, pawGrabbed: null } : pl
  );
  return { state: stepPond({ ...state, players }, 33, rng) };
}

export function getGrabFishBotAction(
  state: GrabFishState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): GrabFishAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me) return null;
  if (state.simTimeMs < me.stunnedUntilMs || me.pawTimerMs > 0) {
    return { type: 'TICK_SIM', dtMs: 80 };
  }
  const tol = difficulty === 'smart' ? 0.32 : difficulty === 'normal' ? 0.42 : 0.65;
  const goldfishNear = state.fish.some(
    (f) => f.kind === 'goldfish' && angleDiff(normAngle(f.angle + f.speed * 0.16), me.laneAngle) < tol
  );
  if (goldfishNear) return { type: 'SHOOT_PAW' };
  return { type: 'TICK_SIM', dtMs: 80 };
}

export function projectGrabFish(state: GrabFishState) {
  return state;
}
