import Matter from 'matter-js';
import type { RoomPlayer } from '../../types/protocol';

export type PenClass = 'ballpoint' | 'gel' | 'metal';
export type PenFightMode = 'ffa' | 'teams';

export interface PenFightConfig {
  mode: PenFightMode;
}

export const DEFAULT_PEN_FIGHT_CONFIG: PenFightConfig = {
  mode: 'ffa',
};

export const PEN_SPECS: Record<PenClass, { label: string; mass: number; frictionAir: number; powerMult: number }> = {
  ballpoint: { label: 'Ballpoint (Light)', mass: 1.0, frictionAir: 0.045, powerMult: 1.25 },
  gel: { label: 'Balanced Gel', mass: 1.6, frictionAir: 0.05, powerMult: 1.05 },
  metal: { label: 'Metal Tank (Heavy)', mass: 2.6, frictionAir: 0.055, powerMult: 0.85 },
};

export const DESK_W = 360;
export const DESK_H = 520;
const PEN_LEN = 104;
const PEN_THICK = 14;

export interface PenStateBody {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  team: number; // 0 or 1 in 2v2 mode; unique index in FFA
  penClass: PenClass;
  x: number;
  y: number;
  angle: number;
  offDesk: boolean;
}

export interface PenKeyframe {
  x: number;
  y: number;
  angle: number;
}

export interface PenFightState {
  config: PenFightConfig;
  pens: PenStateBody[];
  currentTurnIndex: number;
  lastBanner: string | null;
  lastFrames: PenKeyframe[][]; // [frameIdx][penIdx] sampled every 2 ticks (~30Hz, interpolated to 60+fps)
  lastShotSeq: number;
  winnerId: string | null;
  seq: number;
}

export type PenFightAction =
  | { type: 'CHOOSE_CLASS'; penClass: PenClass }
  | { type: 'FLICK'; dx: number; dy: number }; // normalized impulse vector

function spawnCoords(count: number): Array<{ x: number; y: number; angle: number; team: number }> {
  if (count <= 2) {
    return [
      { x: DESK_W / 2, y: DESK_H - 110, angle: 0, team: 0 },
      { x: DESK_W / 2, y: 110, angle: 0, team: 1 },
    ];
  }
  if (count === 3) {
    return [
      { x: DESK_W / 2, y: DESK_H - 96, angle: 0, team: 0 },
      { x: 96, y: 116, angle: 0.45, team: 1 },
      { x: DESK_W - 96, y: 116, angle: -0.45, team: 1 },
    ];
  }
  return [
    { x: 96, y: DESK_H - 96, angle: -0.25, team: 0 },
    { x: DESK_W - 96, y: DESK_H - 96, angle: 0.25, team: 0 },
    { x: 96, y: 96, angle: 0.25, team: 1 },
    { x: DESK_W - 96, y: 96, angle: -0.25, team: 1 },
  ];
}

function nextActiveIndex(pens: PenStateBody[], from: number): number {
  for (let i = 1; i <= pens.length; i++) {
    const idx = (from + i) % pens.length;
    if (!pens[idx].offDesk) return idx;
  }
  return from;
}

export function createInitialPenFightState(
  roomPlayers: RoomPlayer[],
  config: Partial<PenFightConfig> = DEFAULT_PEN_FIGHT_CONFIG
): PenFightState {
  const safe: PenFightConfig = {
    mode: config?.mode === 'teams' ? 'teams' : 'ffa',
  };
  const list = roomPlayers.slice(0, 4);
  const spawns = spawnCoords(list.length);
  return {
    config: safe,
    pens: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: safe.mode === 'teams' && list.length === 4 ? spawns[i].team : i,
      penClass: 'gel',
      x: spawns[i].x,
      y: spawns[i].y,
      angle: spawns[i].angle,
      offDesk: false,
    })),
    currentTurnIndex: 0,
    lastBanner:
      safe.mode === 'teams' && list.length === 4
        ? '2v2 Team Pen Fight! Bottom duo vs Top duo!'
        : `Flick your pen to knock rival${list.length > 2 ? 's' : ''} off the desk!`,
    lastFrames: [],
    lastShotSeq: 0,
    winnerId: null,
    seq: 0,
  };
}

export function reducePenFight(
  state: PenFightState,
  action: PenFightAction,
  senderPlayerId: string
): { state: PenFightState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'CHOOSE_CLASS') {
    const pens = state.pens.map((p) =>
      p.id === senderPlayerId ? { ...p, penClass: action.penClass } : p
    );
    return { state: { ...state, pens, seq: state.seq + 1 } };
  }

  const pIdx = state.currentTurnIndex;
  const active = state.pens[pIdx];
  if (!active || active.id !== senderPlayerId || active.offDesk) {
    return { state, error: 'Not your turn.' };
  }

  const mag = Math.hypot(action.dx, action.dy);
  if (mag < 0.01) return { state, error: 'Flick harder!' };
  const clamped = Math.min(1, mag);
  const nx = (action.dx / mag) * clamped;
  const ny = (action.dy / mag) * clamped;

  // Deterministic headless Matter.js simulation (only active on-desk pens participate)
  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });
  const bodyByIdx = new Map<number, Matter.Body>();
  state.pens.forEach((p, idx) => {
    if (p.offDesk) return;
    const spec = PEN_SPECS[p.penClass];
    const body = Matter.Bodies.rectangle(p.x, p.y, PEN_LEN, PEN_THICK, {
      angle: p.angle,
      restitution: 0.72,
      frictionAir: spec.frictionAir,
      mass: spec.mass,
    });
    Matter.Composite.add(engine.world, body);
    bodyByIdx.set(idx, body);
  });

  const activeBody = bodyByIdx.get(pIdx)!;
  const spec = PEN_SPECS[active.penClass];
  const speed = 18 * clamped * spec.powerMult;
  Matter.Body.setVelocity(activeBody, { x: nx * speed, y: ny * speed });
  Matter.Body.setAngularVelocity(activeBody, (nx - ny) * 0.14);

  const snapshot = (): PenKeyframe[] =>
    state.pens.map((p, idx) => {
      const b = bodyByIdx.get(idx);
      return b
        ? { x: Math.round(b.position.x * 10) / 10, y: Math.round(b.position.y * 10) / 10, angle: Math.round(b.angle * 1000) / 1000 }
        : { x: p.x, y: p.y, angle: p.angle };
    });

  const lastFrames: PenKeyframe[][] = [snapshot()];
  for (let t = 0; t < 180; t++) {
    Matter.Engine.update(engine, 1000 / 60);
    if (t % 2 === 1) lastFrames.push(snapshot());
    const maxV = Math.max(
      ...Array.from(bodyByIdx.values()).map((b) => Math.hypot(b.velocity.x, b.velocity.y))
    );
    if (maxV < 0.15 && t > 16) {
      lastFrames.push(snapshot());
      break;
    }
  }

  const newlyOut: string[] = [];
  const pens = state.pens.map((p, i) => {
    const b = bodyByIdx.get(i);
    if (!b) return p;
    const x = Math.round(b.position.x * 10) / 10;
    const y = Math.round(b.position.y * 10) / 10;
    const offDesk = x < 8 || x > DESK_W - 8 || y < 8 || y > DESK_H - 8;
    if (offDesk && !p.offDesk) newlyOut.push(p.nickname);
    return { ...p, x, y, angle: b.angle, offDesk };
  });

  const alive = pens.filter((p) => !p.offDesk);
  let winnerId: string | null = null;
  let banner = newlyOut.length > 0 ? `💥 ${newlyOut.join(', ')} knocked off!` : `${active.nickname} flicked!`;

  if (state.config.mode === 'teams' && pens.length === 4) {
    const aliveTeams = new Set(alive.map((p) => p.team));
    if (aliveTeams.size === 1) {
      winnerId = alive[0].id;
      banner = `🏆 Team ${alive[0].team === 0 ? 'Bottom' : 'Top'} wins!`;
    } else if (aliveTeams.size === 0) {
      winnerId = active.id;
      banner = 'Double knockout — attacker wins!';
    }
  } else {
    if (alive.length === 1) {
      winnerId = alive[0].id;
      banner = `🏆 ${alive[0].nickname} is the last pen standing!`;
    } else if (alive.length === 0) {
      winnerId = active.id;
      banner = 'Double knockout — attacker wins!';
    }
  }

  const nextSeq = state.seq + 1;
  return {
    state: {
      ...state,
      pens,
      currentTurnIndex: winnerId ? pIdx : nextActiveIndex(pens, pIdx),
      lastBanner: banner,
      lastFrames,
      lastShotSeq: nextSeq,
      winnerId,
      seq: nextSeq,
    },
  };
}
