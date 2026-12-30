import Matter from 'matter-js';
import type { RoomPlayer } from '../../types/protocol';

export type PenClass = 'ballpoint' | 'gel' | 'metal';

export const PEN_SPECS: Record<PenClass, { label: string; mass: number; frictionAir: number; powerMult: number }> = {
  ballpoint: { label: 'Ballpoint (Light)', mass: 1.0, frictionAir: 0.045, powerMult: 1.25 },
  gel: { label: 'Balanced Gel', mass: 1.6, frictionAir: 0.05, powerMult: 1.05 },
  metal: { label: 'Metal Tank (Heavy)', mass: 2.6, frictionAir: 0.055, powerMult: 0.85 },
};

export const DESK_W = 360;
export const DESK_H = 520;
const PEN_LEN = 110;
const PEN_THICK = 14;

export interface PenStateBody {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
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

export function createInitialPenFightState(roomPlayers: RoomPlayer[]): PenFightState {
  const pair = roomPlayers.slice(0, 2);
  return {
    pens: [
      {
        id: pair[0].playerId,
        nickname: pair[0].nickname,
        color: pair[0].color,
        emoji: pair[0].emoji,
        penClass: 'gel',
        x: DESK_W / 2,
        y: DESK_H - 110,
        angle: 0,
        offDesk: false,
      },
      {
        id: pair[1].playerId,
        nickname: pair[1].nickname,
        color: pair[1].color,
        emoji: pair[1].emoji,
        penClass: 'gel',
        x: DESK_W / 2,
        y: 110,
        angle: 0,
        offDesk: false,
      },
    ],
    currentTurnIndex: 0,
    lastBanner: 'Flick your pen to knock the rival off the desk!',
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
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const mag = Math.hypot(action.dx, action.dy);
  if (mag < 0.01) return { state, error: 'Flick harder!' };
  const clamped = Math.min(1, mag);
  const nx = (action.dx / mag) * clamped;
  const ny = (action.dy / mag) * clamped;

  // Deterministic headless Matter.js simulation (~30Hz fixed ticks, max 90 ticks = 3s)
  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });
  const bodies = state.pens.map((p) => {
    const spec = PEN_SPECS[p.penClass];
    const body = Matter.Bodies.rectangle(p.x, p.y, PEN_LEN, PEN_THICK, {
      angle: p.angle,
      restitution: 0.72,
      frictionAir: spec.frictionAir,
      mass: spec.mass,
    });
    Matter.Composite.add(engine.world, body);
    return body;
  });

  const spec = PEN_SPECS[active.penClass];
  const speed = 18 * clamped * spec.powerMult;
  Matter.Body.setVelocity(bodies[pIdx], { x: nx * speed, y: ny * speed });
  Matter.Body.setAngularVelocity(bodies[pIdx], (nx - ny) * 0.14);

  const lastFrames: PenKeyframe[][] = [
    bodies.map((b) => ({
      x: Math.round(b.position.x * 10) / 10,
      y: Math.round(b.position.y * 10) / 10,
      angle: Math.round(b.angle * 1000) / 1000,
    })),
  ];

  for (let t = 0; t < 180; t++) {
    Matter.Engine.update(engine, 1000 / 60);
    if (t % 2 === 1) {
      lastFrames.push(
        bodies.map((b) => ({
          x: Math.round(b.position.x * 10) / 10,
          y: Math.round(b.position.y * 10) / 10,
          angle: Math.round(b.angle * 1000) / 1000,
        }))
      );
    }
    const maxV = Math.max(
      ...bodies.map((b) => Math.hypot(b.velocity.x, b.velocity.y))
    );
    if (maxV < 0.15 && t > 16) {
      lastFrames.push(
        bodies.map((b) => ({
          x: Math.round(b.position.x * 10) / 10,
          y: Math.round(b.position.y * 10) / 10,
          angle: Math.round(b.angle * 1000) / 1000,
        }))
      );
      break;
    }
  }

  const pens = state.pens.map((p, i) => {
    const x = Math.round(bodies[i].position.x * 10) / 10;
    const y = Math.round(bodies[i].position.y * 10) / 10;
    const offDesk = x < 8 || x > DESK_W - 8 || y < 8 || y > DESK_H - 8;
    return { ...p, x, y, angle: bodies[i].angle, offDesk };
  });

  let winnerId: string | null = null;
  let banner = `${active.nickname} flicked!`;
  if (pens[1 - pIdx].offDesk && !pens[pIdx].offDesk) {
    winnerId = pens[pIdx].id;
    banner = `${pens[pIdx].nickname} knocked the rival off the desk!`;
  } else if (pens[pIdx].offDesk && !pens[1 - pIdx].offDesk) {
    winnerId = pens[1 - pIdx].id;
    banner = `${pens[pIdx].nickname} fell off the desk!`;
  } else if (pens[pIdx].offDesk && pens[1 - pIdx].offDesk) {
    winnerId = pens[pIdx].id;
    banner = 'Double knockout — attacker wins!';
  }

  const nextSeq = state.seq + 1;
  return {
    state: {
      ...state,
      pens,
      currentTurnIndex: winnerId ? pIdx : 1 - pIdx,
      lastBanner: banner,
      lastFrames,
      lastShotSeq: nextSeq,
      winnerId,
      seq: nextSeq,
    },
  };
}
