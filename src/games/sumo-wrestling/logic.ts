import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SumoConfig {
  teams2v2: boolean;
  bestOf: 3 | 5;
}

export const DEFAULT_SUMO_CONFIG: SumoConfig = { teams2v2: false, bestOf: 3 };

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
  alive: boolean;
  wins: number;
}

export interface SumoState {
  config: SumoConfig;
  wrestlers: SumoWrestler[];
  ringRadius: number;
  maxRingRadius: number;
  round: number;
  tickCount: number;
  lastCollisionAt: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type SumoAction =
  | { type: 'CHARGE'; angle?: number }
  | { type: 'STEP_SIM' };

const CENTER = 160;
const BASE_RING = 132;

function spawnWrestlers(
  existing: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; wins: number }>
): SumoWrestler[] {
  const n = existing.length;
  return existing.map((p, i) => {
    const ang = (i / n) * Math.PI * 2;
    return {
      ...p,
      x: CENTER + Math.cos(ang) * 58,
      y: CENTER + Math.sin(ang) * 58,
      vx: 0,
      vy: 0,
      angle: ang + Math.PI, // face inward!
      radius: 19,
      alive: true,
    };
  });
}

export function createInitialSumoState(
  roomPlayers: RoomPlayer[],
  config: SumoConfig = DEFAULT_SUMO_CONFIG
): SumoState {
  const safe = { ...DEFAULT_SUMO_CONFIG, ...config };
  const base = roomPlayers.slice(0, 4).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
    wins: 0,
  }));
  return {
    config: safe,
    wrestlers: spawnWrestlers(base),
    ringRadius: BASE_RING,
    maxRingRadius: BASE_RING,
    round: 1,
    tickCount: 0,
    lastCollisionAt: 0,
    lastBanner: 'Hold or tap CHARGE to shove rivals out of the tatami ring!',
    winnerId: null,
    seq: 0,
  };
}

function stepPhysics(state: SumoState): SumoState {
  const wrestlers = state.wrestlers.map((w) => ({ ...w }));
  const tickCount = state.tickCount + 1;
  // Slowly shrink ring after tick 40
  const ringRadius = tickCount > 40 ? Math.max(66, BASE_RING - (tickCount - 40) * 0.65) : BASE_RING;
  let lastCollisionAt = state.lastCollisionAt;

  // Move & apply friction + auto-rotation
  for (const w of wrestlers) {
    if (!w.alive) continue;
    w.x += w.vx;
    w.y += w.vy;
    w.vx *= 0.86;
    w.vy *= 0.86;
    if (Math.hypot(w.vx, w.vy) < 1.2) {
      w.angle = (w.angle + 0.14) % (Math.PI * 2);
    }
  }

  // Elastic circle-circle collisions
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
        const overlap = (minD - d) * 0.55;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const impulse = -1.65 * vn;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
        // Knockback juice
        a.vx -= nx * 3.5;
        a.vy -= ny * 3.5;
        b.vx += nx * 3.5;
        b.vy += ny * 3.5;
        lastCollisionAt = tickCount;
      }
    }
  }

  // Check ring-out eliminations
  let banner = state.lastBanner;
  for (const w of wrestlers) {
    if (!w.alive) continue;
    const distFromCenter = Math.hypot(w.x - CENTER, w.y - CENTER);
    if (distFromCenter > ringRadius + 4) {
      w.alive = false;
      banner = `💥 ${w.nickname} was knocked out of the ring!`;
    }
  }

  const alive = wrestlers.filter((w) => w.alive);
  const teamsAlive = new Set(alive.map((w) => w.team));
  const roundDone =
    state.config.teams2v2 && wrestlers.length >= 4
      ? teamsAlive.size <= 1
      : alive.length <= 1;

  if (!roundDone) {
    return {
      ...state,
      wrestlers,
      ringRadius,
      tickCount,
      lastCollisionAt,
      lastBanner: banner,
      seq: state.seq + 1,
    };
  }

  // Award round win(s)
  const winners = alive.length > 0 ? alive : [wrestlers[0]];
  const winTeam = winners[0].team;
  const updatedBase = wrestlers.map((w) => {
    const won =
      state.config.teams2v2 && wrestlers.length >= 4
        ? w.team === winTeam
        : w.id === winners[0].id;
    return { ...w, wins: w.wins + (won ? 1 : 0) };
  });

  const needed = Math.ceil(state.config.bestOf / 2);
  const champ = updatedBase.find((w) => w.wins >= needed);
  if (champ) {
    return {
      ...state,
      wrestlers: updatedBase,
      ringRadius,
      tickCount,
      lastCollisionAt,
      lastBanner: `🏆 ${champ.nickname} wins the Sumo Championship!`,
      winnerId: champ.id,
      seq: state.seq + 1,
    };
  }

  // Next round immediately
  return {
    ...state,
    wrestlers: spawnWrestlers(updatedBase),
    ringRadius: BASE_RING,
    round: state.round + 1,
    tickCount: 0,
    lastCollisionAt,
    lastBanner: `Round ${state.round} → ${winners[0].nickname}! Next bout starts!`,
    seq: state.seq + 1,
  };
}

export function reduceSumo(
  state: SumoState,
  action: SumoAction,
  senderPlayerId: string
): { state: SumoState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'STEP_SIM') {
    return { state: stepPhysics(state) };
  }

  const wrestlers = state.wrestlers.map((w) => ({ ...w }));
  const me = wrestlers.find((w) => w.id === senderPlayerId);
  if (!me || !me.alive) return { state, error: 'You are out this round!' };

  const dir = action.angle !== undefined ? action.angle : me.angle;
  me.angle = dir;
  me.vx += Math.cos(dir) * 18;
  me.vy += Math.sin(dir) * 18;

  return { state: stepPhysics({ ...state, wrestlers }) };
}

export function getSumoBotAction(
  state: SumoState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SumoAction | null {
  if (state.winnerId) return null;
  const me = state.wrestlers.find((w) => w.id === botId);
  if (!me || !me.alive) return null;
  const foes = state.wrestlers.filter(
    (w) => w.alive && w.id !== botId && (!state.config.teams2v2 || w.team !== me.team)
  );
  if (foes.length === 0) return { type: 'STEP_SIM' };
  const target = foes[0];
  const exactAng = Math.atan2(target.y - me.y, target.x - me.x);
  const spread = difficulty === 'smart' ? 0.1 : difficulty === 'normal' ? 0.35 : 0.7;
  return { type: 'CHARGE', angle: exactAng + (Math.random() - 0.5) * spread };
}

export function projectSumo(state: SumoState) {
  return state;
}

