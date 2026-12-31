import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface GrabFishConfig {
  goalFish: 3 | 5;
}

export const DEFAULT_GRAB_FISH_CONFIG: GrabFishConfig = { goalFish: 3 };

export type FishKind = 'normal' | 'bomb';

export interface GrabFishPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  laneAngle: number;
  score: number;
  pawTimerMs: number;
  pawGrabbed: FishKind | null;
  stunnedUntilMs: number;
}

export interface GrabFishState {
  config: GrabFishConfig;
  phase: 'waiting' | 'active' | 'pause';
  players: GrabFishPlayer[];
  currentFish: FishKind | null;
  fishTimerMs: number; // counts down wait / active window / pause window
  simTimeMs: number;
  lastEvent: { seq: number; playerId: string; kind: 'normal' | 'bomb' | 'miss' | 'expired'; text: string } | null;
  winnerId: string | null;
  seq: number;
}

export type GrabFishAction =
  | { type: 'SHOOT_PAW' }
  | { type: 'TICK_SIM'; dtMs?: number };

const TAU = Math.PI * 2;
const PAW_DURATION_MS = 420;
const PAUSE_MS = 1800;
const BOMB_EXPIRE_MS = 2300;
const NORMAL_EXPIRE_MS = 4500;

function randomWaitMs(rng: () => number): number {
  return 850 + rng() * 1750;
}

function nextFishKind(rng: () => number): FishKind {
  return rng() < 0.34 ? 'bomb' : 'normal';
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
    phase: 'waiting',
    players: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      laneAngle: (i / list.length) * TAU + Math.PI / 2,
      score: 0,
      pawTimerMs: 0,
      pawGrabbed: null,
      stunnedUntilMs: 0,
    })),
    currentFish: null,
    fishTimerMs: randomWaitMs(rng),
    simTimeMs: 0,
    lastEvent: null,
    winnerId: null,
    seq: 0,
  };
}

function stepPond(state: GrabFishState, dtMs: number, rng: () => number): GrabFishState {
  const dt = Math.max(8, Math.min(80, dtMs));
  const simTimeMs = state.simTimeMs + dt;
  const seq = state.seq + 1;

  // Decay paw animations
  const players = state.players.map((p) => {
    if (p.pawTimerMs <= 0) return p;
    const next = Math.max(0, p.pawTimerMs - dt);
    return { ...p, pawTimerMs: next, pawGrabbed: next > 0 ? p.pawGrabbed : null };
  });

  let phase = state.phase;
  let currentFish = state.currentFish;
  let fishTimerMs = state.fishTimerMs - dt;
  let lastEvent = state.lastEvent;

  if (fishTimerMs <= 0) {
    if (phase === 'waiting') {
      phase = 'active';
      currentFish = nextFishKind(rng);
      fishTimerMs = currentFish === 'bomb' ? BOMB_EXPIRE_MS : NORMAL_EXPIRE_MS;
    } else if (phase === 'active') {
      lastEvent = {
        seq,
        playerId: '',
        kind: 'expired',
        text: currentFish === 'bomb' ? 'Bomb fish sank safely!' : 'Fish swam away!',
      };
      phase = 'waiting';
      currentFish = null;
      fishTimerMs = randomWaitMs(rng);
    } else {
      phase = 'waiting';
      currentFish = null;
      fishTimerMs = randomWaitMs(rng);
    }
  }

  const winnerId = players.find((p) => p.score >= state.config.goalFish)?.id ?? null;
  return {
    ...state,
    phase,
    players,
    currentFish,
    fishTimerMs,
    simTimeMs,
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
  const actor = state.players[idx];
  if (state.simTimeMs < actor.stunnedUntilMs) return { state };
  if (actor.pawTimerMs > 0) return { state };

  const seq = state.seq + 1;
  const players = state.players.map((p) => ({ ...p }));
  const me = players[idx];
  me.pawTimerMs = PAW_DURATION_MS;

  // If pond has NO fish right now -> false grab whiff!
  if (state.phase !== 'active' || !state.currentFish) {
    me.pawGrabbed = null;
    me.stunnedUntilMs = state.simTimeMs + 650;
    return {
      state: {
        ...state,
        players,
        lastEvent: { seq, playerId: me.id, kind: 'miss', text: `${me.nickname} grabbed empty water!` },
        seq,
      },
    };
  }

  const grabbed = state.currentFish;
  me.pawGrabbed = grabbed;
  let lastEvent: GrabFishState['lastEvent'];

  if (grabbed === 'normal') {
    me.score += 1;
    lastEvent = {
      seq,
      playerId: me.id,
      kind: 'normal',
      text: `🐟 ${me.nickname} snatched the fish FIRST (+1)!`,
    };
  } else {
    me.score = Math.max(0, me.score - 2);
    me.stunnedUntilMs = state.simTimeMs + 1800;
    lastEvent = {
      seq,
      playerId: me.id,
      kind: 'bomb',
      text: `💥 ${me.nickname} grabbed the BOMB FISH (−2)!`,
    };
  }

  const winnerId = me.score >= state.config.goalFish ? me.id : null;
  return {
    state: {
      ...state,
      phase: 'pause',
      currentFish: grabbed,
      fishTimerMs: PAUSE_MS,
      players,
      lastEvent,
      winnerId,
      seq,
    },
  };
}

export function getGrabFishBotAction(
  state: GrabFishState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): GrabFishAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me || state.simTimeMs < me.stunnedUntilMs || me.pawTimerMs > 0) {
    return { type: 'TICK_SIM', dtMs: 80 };
  }
  if (state.phase === 'active' && state.currentFish === 'normal') {
    const grabChance = difficulty === 'smart' ? 0.85 : difficulty === 'normal' ? 0.55 : 0.3;
    if (Math.random() < grabChance) return { type: 'SHOOT_PAW' };
  } else if (state.phase === 'active' && state.currentFish === 'bomb') {
    const mistakeChance = difficulty === 'smart' ? 0.03 : difficulty === 'normal' ? 0.1 : 0.22;
    if (Math.random() < mistakeChance) return { type: 'SHOOT_PAW' };
  }
  return { type: 'TICK_SIM', dtMs: 80 };
}

export function projectGrabFish(state: GrabFishState) {
  return state;
}
