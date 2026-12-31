import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type SushiKind = 'salmon' | 'tuna' | 'maki' | 'tamago';

export interface SushiPiece {
  offset: number; // px relative to lane center (-60..60)
  width: number;  // logical px width (base 66)
  kind: SushiKind;
  perfect: boolean;
}

export interface FallingSushi {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  width: number;
  kind: SushiKind;
  age: number;
}

export interface SushiLane {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  stack: SushiPiece[];
  lean: number; // cumulative wobble/lean torque (-100..100)
  lives: number;
  perfectStreak: number;
  perfectCount: number;
  cranePhase: number;
  craneX: number; // -1..1 normalized swing
  dropCooldownUntil: number;
  falling: FallingSushi[];
  eliminated: boolean;
}

export interface SushiStackConfig {
  mode: 'timer-45' | 'race-15';
}

export const DEFAULT_SUSHI_CONFIG: SushiStackConfig = { mode: 'timer-45' };

export interface SushiStackState {
  config: SushiStackConfig;
  lanes: SushiLane[];
  startedAt: number;
  simTimeMs: number;
  timeLimitMs: number;
  targetHeight: number;
  lastEvent: { seq: number; playerId: string; kind: 'perfect' | 'good' | 'miss'; text: string } | null;
  winnerId: string | null;
  seq: number;
}

export type SushiStackAction =
  | { type: 'DROP'; craneX?: number }
  | { type: 'TICK_SIM'; dtMs?: number };

const KINDS: SushiKind[] = ['salmon', 'tuna', 'maki', 'tamago'];
export const SUSHI_BLOCK_W = 66;
const SWING_AMP = 56; // logical px in lane coords
const DT_DEFAULT = 33.33; // 30 Hz

function swingSpeedForHeight(height: number): number {
  const tier = Math.floor(Math.max(0, height - 1) / 3);
  return Math.min(4.6, 1.55 + tier * 0.28);
}

export function createInitialSushiState(
  roomPlayers: RoomPlayer[],
  config: SushiStackConfig = DEFAULT_SUSHI_CONFIG
): SushiStackState {
  const safe: SushiStackConfig = {
    mode: config?.mode === 'race-15' ? 'race-15' : 'timer-45',
  };
  return {
    config: safe,
    lanes: roomPlayers.slice(0, 4).map((p, idx) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      stack: [{ offset: 0, width: SUSHI_BLOCK_W, kind: 'maki', perfect: true }],
      lean: 0,
      lives: 3,
      perfectStreak: 0,
      perfectCount: 0,
      cranePhase: idx * 0.7,
      craneX: Math.sin(idx * 0.7),
      dropCooldownUntil: 0,
      falling: [],
      eliminated: false,
    })),
    startedAt: Date.now(),
    simTimeMs: 0,
    timeLimitMs: 45000,
    targetHeight: 15,
    lastEvent: null,
    winnerId: null,
    seq: 0,
  };
}

function resolveWinner(state: SushiStackState): string | null {
  const alive = state.lanes.filter((l) => !l.eliminated);
  if (state.config.mode === 'race-15') {
    const reached = alive.find((l) => l.stack.length >= state.targetHeight);
    if (reached) return reached.id;
  }
  if (state.lanes.length > 1 && alive.length === 1) return alive[0].id;
  if (alive.length === 0) {
    return [...state.lanes].sort((a, b) => b.stack.length - a.stack.length || b.perfectCount - a.perfectCount)[0]?.id ?? null;
  }
  if (state.config.mode === 'timer-45' && state.simTimeMs >= state.timeLimitMs) {
    return [...alive].sort((a, b) => b.stack.length - a.stack.length || b.perfectCount - a.perfectCount)[0]?.id ?? null;
  }
  return null;
}

function advanceSim(state: SushiStackState, dtMs: number): SushiStackState {
  const dt = Math.max(8, Math.min(80, dtMs));
  const dtSec = dt / 1000;
  const lanes = state.lanes.map((lane) => {
    const speed = swingSpeedForHeight(lane.stack.length);
    const cranePhase = lane.cranePhase + speed * dtSec;
    const craneX = Math.sin(cranePhase);
    const falling = lane.falling
      .map((f) => ({
        ...f,
        x: f.x + f.vx * dtSec,
        y: f.y + f.vy * dtSec,
        vy: f.vy + 460 * dtSec,
        rot: f.rot + f.vRot * dtSec,
        age: f.age + dtSec,
      }))
      .filter((f) => f.age < 1.15);
    return {
      ...lane,
      cranePhase,
      craneX,
      falling,
    };
  });
  const next: SushiStackState = {
    ...state,
    lanes,
    simTimeMs: state.simTimeMs + dt,
    seq: state.seq + 1,
  };
  const winnerId = resolveWinner(next);
  return winnerId ? { ...next, winnerId } : next;
}

export function reduceSushiStack(
  state: SushiStackState,
  action: SushiStackAction,
  senderPlayerId: string
): { state: SushiStackState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_SIM') {
    return { state: advanceSim(state, action.dtMs ?? DT_DEFAULT) };
  }

  const idx = state.lanes.findIndex((l) => l.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const curLane = state.lanes[idx];
  if (curLane.eliminated) return { state, error: 'You are out!' };
  if (state.simTimeMs < curLane.dropCooldownUntil) return { state };

  const lanes = state.lanes.map((l) => ({
    ...l,
    stack: [...l.stack],
    falling: [...l.falling],
  }));
  const me = lanes[idx];
  const top = me.stack[me.stack.length - 1];
  const dropNorm = action.craneX !== undefined ? Math.max(-1, Math.min(1, action.craneX)) : me.craneX;
  const dropX = dropNorm * SWING_AMP;
  const dx = dropX - top.offset;
  const ratio = Math.abs(dx) / SUSHI_BLOCK_W;
  const nextKind = KINDS[me.stack.length % KINDS.length];
  const seq = state.seq + 1;

  let evKind: 'perfect' | 'good' | 'miss';
  let text: string;

  if (ratio <= 0.12) {
    // PERFECT drop!
    me.perfectStreak += 1;
    me.perfectCount += 1;
    me.lean *= 0.5;
    me.stack.push({ offset: top.offset, width: SUSHI_BLOCK_W, kind: nextKind, perfect: true });
    evKind = 'perfect';
    text = `PERFECT! ${me.nickname} ×${me.perfectStreak}`;
  } else if (ratio <= 0.55) {
    // Good drop — adds cumulative lean/wobble torque
    me.perfectStreak = 0;
    const torque = (dx / SUSHI_BLOCK_W) * 44;
    const newLean = me.lean + torque;
    if (Math.abs(newLean) > 85 && me.stack.length >= 3) {
      // Tipped over from excessive lean!
      const scatterCount = Math.min(2, me.stack.length - 1);
      for (let i = 0; i < scatterCount; i++) {
        const popped = me.stack.pop()!;
        me.falling.push({
          x: popped.offset,
          y: -me.stack.length * 14,
          vx: (Math.sign(newLean) || 1) * (55 + i * 25),
          vy: -120 - i * 30,
          rot: 0,
          vRot: (Math.sign(newLean) || 1) * 5.2,
          width: popped.width,
          kind: popped.kind,
          age: 0,
        });
      }
      me.lean = 0;
      me.lives -= 1;
      if (me.lives <= 0) me.eliminated = true;
      evKind = 'miss';
      text = me.eliminated ? `${me.nickname}'s stack collapsed!` : `${me.nickname} tipped (−${scatterCount} pcs)!`;
    } else {
      me.lean = newLean;
      me.stack.push({ offset: top.offset + dx * 0.65, width: SUSHI_BLOCK_W, kind: nextKind, perfect: false });
      evKind = 'good';
      text = `${me.nickname} stacked #${me.stack.length}`;
    }
  } else {
    // Direct Miss — piece tumbles off
    me.perfectStreak = 0;
    me.lives -= 1;
    me.falling.push({
      x: dropX,
      y: -(me.stack.length + 1) * 14,
      vx: (Math.sign(dx) || 1) * 90,
      vy: -80,
      rot: 0,
      vRot: (Math.sign(dx) || 1) * 7.5,
      width: SUSHI_BLOCK_W,
      kind: nextKind,
      age: 0,
    });
    if (me.stack.length > 2) {
      const lost = me.stack.pop()!;
      me.falling.push({
        x: lost.offset,
        y: -me.stack.length * 14,
        vx: -(Math.sign(dx) || 1) * 45,
        vy: -110,
        rot: 0,
        vRot: -4.5,
        width: lost.width,
        kind: lost.kind,
        age: 0,
      });
    }
    me.lean *= 0.35;
    if (me.lives <= 0) me.eliminated = true;
    evKind = 'miss';
    text = me.eliminated ? `${me.nickname} knocked out!` : `${me.nickname} missed! (${me.lives}❤️)`;
  }

  me.dropCooldownUntil = state.simTimeMs + 180;
  const next: SushiStackState = {
    ...state,
    lanes,
    lastEvent: { seq, playerId: me.id, kind: evKind, text },
    seq,
  };
  const winnerId = resolveWinner(next);
  return { state: winnerId ? { ...next, winnerId } : next };
}

export function getSushiBotAction(
  state: SushiStackState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SushiStackAction | null {
  if (state.winnerId) return null;
  const lane = state.lanes.find((l) => l.id === botId);
  if (!lane || lane.eliminated) return null;
  if (state.simTimeMs < lane.dropCooldownUntil) return { type: 'TICK_SIM', dtMs: 60 };
  const top = lane.stack[lane.stack.length - 1];
  const errPx =
    difficulty === 'smart'
      ? SUSHI_BLOCK_W * 0.08
      : difficulty === 'normal'
        ? SUSHI_BLOCK_W * 0.18
        : SUSHI_BLOCK_W * 0.35;
  const targetX = top.offset + (Math.random() - 0.5) * 2 * errPx;
  const craneX = Math.max(-1, Math.min(1, targetX / SWING_AMP));
  return { type: 'DROP', craneX };
}

export function projectSushiStack(state: SushiStackState): SushiStackState {
  return state;
}
