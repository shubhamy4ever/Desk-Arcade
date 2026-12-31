import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type SumoRingSize = 'auto' | 'standard' | 'large';

export interface SumoConfig {
  teams2v2: boolean;
  bestOf: 3 | 5;
  ringSize?: SumoRingSize;
}

export const DEFAULT_SUMO_CONFIG: SumoConfig = { teams2v2: false, bestOf: 3, ringSize: 'auto' };

export interface SumoWrestler {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  team: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  charging: boolean;
  alive: boolean;
  wins: number;
}

export interface SumoState {
  config: SumoConfig;
  arenaSize: number;
  baseRing: number;
  wrestlers: SumoWrestler[];
  ringRadius: number;
  round: number;
  simTimeMs: number;
  lastCollisionSeq: number;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type SumoAction =
  | { type: 'CHARGE_DOWN'; angle?: number }
  | { type: 'CHARGE_UP' }
  | { type: 'STEP_SIM'; dtMs?: number };

const CENTER = 160;
const BASE_RING = 132;
const SPIN_RATE = 2.4; // rad/s clockwise when NOT holding

function spawnWrestlers(
  existing: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; wins: number }>,
  arenaSize: number
): SumoWrestler[] {
  const center = arenaSize / 2;
  const dist = Math.round(arenaSize * 0.2);
  const n = existing.length;
  return existing.map((p, i) => {
    const ang = (i / n) * Math.PI * 2;
    return {
      ...p,
      x: center + Math.cos(ang) * dist,
      y: center + Math.sin(ang) * dist,
      vx: 0,
      vy: 0,
      angle: ang + Math.PI,
      radius: 19,
      charging: false,
      alive: true,
    };
  });
}

export function createInitialSumoState(
  roomPlayers: RoomPlayer[],
  config: Partial<SumoConfig> = DEFAULT_SUMO_CONFIG
): SumoState {
  const ringSize: SumoRingSize =
    config?.ringSize === 'standard' || config?.ringSize === 'large' ? config.ringSize : 'auto';
  const safe: SumoConfig = {
    teams2v2: Boolean(config?.teams2v2),
    bestOf: config?.bestOf === 5 ? 5 : 3,
    ringSize,
  };
  const base = roomPlayers.slice(0, 4).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
    wins: 0,
  }));
  const useLarge = ringSize === 'large' || (ringSize === 'auto' && base.length >= 3);
  const arenaSize = useLarge ? 400 : 320;
  const baseRing = useLarge ? 174 : BASE_RING;
  return {
    config: safe,
    arenaSize,
    baseRing,
    wrestlers: spawnWrestlers(base, arenaSize),
    ringRadius: baseRing,
    round: 1,
    simTimeMs: 0,
    lastCollisionSeq: 0,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Hold CHARGE to run straight forward — release to spin clockwise!',
    winnerId: null,
    seq: 0,
  };
}

function stepPhysics(state: SumoState, dtMs: number): SumoState {
  const dt = Math.max(8, Math.min(80, dtMs));
  if (state.scorePauseMs > 0) {
    const rem = Math.max(0, state.scorePauseMs - dt);
    return {
      ...state,
      scorePauseMs: rem,
      scoreOverlay: rem > 0 ? state.scoreOverlay : null,
      seq: state.seq + 1,
    };
  }
  const dtSec = dt / 1000;
  const simTimeMs = state.simTimeMs + dt;
  const arenaSize = state.arenaSize || CENTER * 2;
  const center = arenaSize / 2;
  const baseRing = state.baseRing || BASE_RING;
  const ringRadius =
    simTimeMs > 22000 ? Math.max(Math.round(baseRing * 0.5), baseRing - ((simTimeMs - 22000) / 1000) * 6.5) : baseRing;
  const wrestlers = state.wrestlers.map((w) => ({ ...w }));
  let lastCollisionSeq = state.lastCollisionSeq;
  const seq = state.seq + 1;

  for (const w of wrestlers) {
    if (!w.alive) continue;
    if (w.charging) {
      w.vx += Math.cos(w.angle) * 420 * dtSec;
      w.vy += Math.sin(w.angle) * 420 * dtSec;
    } else {
      w.angle = (w.angle + SPIN_RATE * dtSec) % (Math.PI * 2);
    }
    w.x += w.vx * dtSec;
    w.y += w.vy * dtSec;
    const damp = Math.pow(0.08, dtSec);
    w.vx *= damp;
    w.vy *= damp;
  }

  // Elastic circle collisions (restitution ~0.65)
  for (let i = 0; i < wrestlers.length; i++) {
    for (let j = i + 1; j < wrestlers.length; j++) {
      const a = wrestlers[i];
      const b = wrestlers[j];
      if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = a.radius + b.radius;
      if (d > 0 && d < minD) {
        const nx = dx / d;
        const ny = dy / d;
        const ov = (minD - d) * 0.55;
        a.x -= nx * ov;
        a.y -= ny * ov;
        b.x += nx * ov;
        b.y += ny * ov;

        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const imp = -1.65 * vn * 0.5;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
        }
        // Charging attacker bonus knockback
        if (a.charging) { b.vx += nx * 130; b.vy += ny * 130; }
        if (b.charging) { a.vx -= nx * 130; a.vy -= ny * 130; }
        lastCollisionSeq = seq;
      }
    }
  }

  // Ring-out check
  let banner = state.lastBanner;
  for (const w of wrestlers) {
    if (!w.alive) continue;
    if (Math.hypot(w.x - center, w.y - center) > ringRadius + 4) {
      w.alive = false;
      banner = `💥 ${w.nickname} knocked out of the Dohyo!`;
    }
  }

  const alive = wrestlers.filter((w) => w.alive);
  const teamsAlive = new Set(alive.map((w) => w.team));
  const roundDone =
    state.config.teams2v2 && wrestlers.length >= 4 ? teamsAlive.size <= 1 : alive.length <= 1;

  if (!roundDone) {
    return { ...state, wrestlers, ringRadius, simTimeMs, lastCollisionSeq, lastBanner: banner, seq };
  }

  const winners = alive.length > 0 ? alive : [wrestlers[0]];
  const winTeam = winners[0].team;
  const updated = wrestlers.map((w) => ({
    ...w,
    wins: w.wins + ((state.config.teams2v2 && wrestlers.length >= 4 ? w.team === winTeam : w.id === winners[0].id) ? 1 : 0),
  }));
  const needed = Math.ceil(state.config.bestOf / 2);
  const champ = updated.find((w) => w.wins >= needed);
  if (champ) {
    return {
      ...state,
      wrestlers: updated,
      ringRadius,
      simTimeMs,
      lastCollisionSeq,
      lastBanner: `🏆 ${champ.nickname} wins Sumo Wrestling!`,
      winnerId: champ.id,
      seq,
    };
  }
  return {
    ...state,
    wrestlers: spawnWrestlers(updated, arenaSize),
    ringRadius: baseRing,
    round: state.round + 1,
    simTimeMs: 0,
    lastCollisionSeq,
    scorePauseMs: 3000,
    scoreOverlay: `ROUND ${state.round}: ${winners[0].nickname.toUpperCase()}!`,
    lastBanner: `Round ${state.round} → ${winners[0].nickname}! Next bout!`,
    seq,
  };
}

export function reduceSumo(
  state: SumoState,
  action: SumoAction,
  senderPlayerId: string
): { state: SumoState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepPhysics(state, action.dtMs ?? 33.33) };

  const wrestlers = state.wrestlers.map((w) => ({ ...w }));
  const me = wrestlers.find((w) => w.id === senderPlayerId);
  if (!me || !me.alive) return { state, error: 'Out this round!' };

  if (action.type === 'CHARGE_UP') {
    me.charging = false;
    return { state: { ...state, wrestlers, seq: state.seq + 1 } };
  }

  // Initial press: explosive burst shove impulse + start charging
  const dir = action.angle !== undefined ? action.angle : me.angle;
  me.angle = dir;
  me.charging = true;
  me.vx += Math.cos(dir) * 240;
  me.vy += Math.sin(dir) * 240;
  return { state: stepPhysics({ ...state, wrestlers }, 33) };
}

export function getSumoBotAction(
  state: SumoState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SumoAction | null {
  if (state.winnerId) return null;
  const me = state.wrestlers.find((w) => w.id === botId);
  if (!me || !me.alive) return { type: 'STEP_SIM', dtMs: 50 };
  const foes = state.wrestlers.filter(
    (w) => w.alive && w.id !== botId && (!state.config.teams2v2 || w.team !== me.team)
  );
  if (foes.length === 0) return { type: 'STEP_SIM', dtMs: 50 };
  const target = foes[0];
  const ang = Math.atan2(target.y - me.y, target.x - me.x);
  const spread = difficulty === 'smart' ? 0.12 : difficulty === 'normal' ? 0.35 : 0.7;
  return { type: 'CHARGE_DOWN', angle: ang + (Math.random() - 0.5) * spread };
}

export function projectSumo(state: SumoState) {
  return state;
}
