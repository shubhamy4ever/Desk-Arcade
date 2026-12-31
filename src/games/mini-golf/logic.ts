import { MINIGOLF_HOLES, type MiniGolfHoleDef, type MiniGolfRect } from '../../data/minigolf-holes';
import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type MiniGolfCourseSize = 'auto' | 'standard' | 'large';

export interface MiniGolfConfig {
  holeCount: 3 | 5;
  courseSize?: MiniGolfCourseSize;
}

export const DEFAULT_MINIGOLF_CONFIG: MiniGolfConfig = { holeCount: 3, courseSize: 'auto' };

export interface GolfPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lastX: number;
  lastY: number;
  strokes: number;
  totalStrokes: number;
  sunk: boolean;
}

export interface MiniGolfState {
  config: MiniGolfConfig;
  courseW: number;
  courseH: number;
  holeIndex: number;
  players: GolfPlayer[];
  simTimeMs: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type MiniGolfAction =
  | { type: 'PUTT'; angle: number; power: number }
  | { type: 'STEP_SIM'; dtMs?: number };

const W = 320;
const H = 240;
const MAX_STROKES = 8;

export function getScaledHole(hole: MiniGolfHoleDef, cw: number, ch: number): MiniGolfHoleDef {
  const sx = cw / W;
  const sy = ch / H;
  if (sx === 1 && sy === 1) return hole;
  const scaleRect = (r: MiniGolfRect): MiniGolfRect => ({
    x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy,
  });
  return {
    ...hole,
    tee: { x: hole.tee.x * sx, y: hole.tee.y * sy },
    cup: { x: hole.cup.x * sx, y: hole.cup.y * sy },
    walls: hole.walls.map(scaleRect),
    sand: hole.sand.map(scaleRect),
    water: hole.water.map(scaleRect),
    boost: hole.boost ? { ...scaleRect(hole.boost), fx: hole.boost.fx, fy: hole.boost.fy } : undefined,
    gate: hole.gate ? { ...scaleRect(hole.gate), ampY: hole.gate.ampY * sy, speed: hole.gate.speed } : undefined,
  };
}

function inRect(x: number, y: number, r: MiniGolfRect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function createInitialMiniGolfState(
  roomPlayers: RoomPlayer[],
  config: Partial<MiniGolfConfig> = DEFAULT_MINIGOLF_CONFIG
): MiniGolfState {
  const courseSize: MiniGolfCourseSize =
    config?.courseSize === 'standard' || config?.courseSize === 'large' ? config.courseSize : 'auto';
  const safe: MiniGolfConfig = { holeCount: config?.holeCount === 5 ? 5 : 3, courseSize };
  const list = roomPlayers.slice(0, 6);
  const useLarge = courseSize === 'large' || (courseSize === 'auto' && list.length >= 5);
  const courseW = useLarge ? 420 : W;
  const courseH = useLarge ? 310 : H;
  const hole = getScaledHole(MINIGOLF_HOLES[0], courseW, courseH);
  return {
    config: safe,
    courseW,
    courseH,
    holeIndex: 0,
    players: list.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      x: hole.tee.x,
      y: hole.tee.y,
      vx: 0,
      vy: 0,
      lastX: hole.tee.x,
      lastY: hole.tee.y,
      strokes: 0,
      totalStrokes: 0,
      sunk: false,
    })),
    simTimeMs: 0,
    lastBanner: `Hole 1/${safe.holeCount}: ${hole.name} — Simultaneous drag-to-putt!`,
    winnerId: null,
    seq: 0,
  };
}

function stepGolf(state: MiniGolfState, dtMs: number): MiniGolfState {
  const dt = Math.max(8, Math.min(80, dtMs));
  const simTimeMs = state.simTimeMs + dt;
  const subDt = dt / 1000 / 3;
  const cw = state.courseW || W;
  const ch = state.courseH || H;
  const hole = getScaledHole(MINIGOLF_HOLES[state.holeIndex], cw, ch);
  const gateY = hole.gate ? hole.gate.y + Math.sin((simTimeMs / 1000) * hole.gate.speed) * hole.gate.ampY : 0;
  let banner = state.lastBanner;

  const players = state.players.map((orig) => {
    if (orig.sunk) return orig;
    const p = { ...orig };
    for (let s = 0; s < 3; s++) {
      if (Math.hypot(p.vx, p.vy) < 4) { p.vx = 0; p.vy = 0; break; }
      p.x += p.vx * subDt;
      p.y += p.vy * subDt;

      if (p.x < 14) { p.x = 14; p.vx = Math.abs(p.vx) * 0.82; }
      if (p.x > cw - 14) { p.x = cw - 14; p.vx = -Math.abs(p.vx) * 0.82; }
      if (p.y < 14) { p.y = 14; p.vy = Math.abs(p.vy) * 0.82; }
      if (p.y > ch - 14) { p.y = ch - 14; p.vy = -Math.abs(p.vy) * 0.82; }

      for (const w of hole.walls) {
        if (inRect(p.x, p.y, w)) { p.vx = -p.vx * 0.8; p.vy = -p.vy * 0.8; }
      }
      if (hole.gate && inRect(p.x, p.y, { ...hole.gate, y: gateY })) {
        p.vx = -p.vx * 0.82;
      }

      if (hole.boost && inRect(p.x, p.y, hole.boost)) {
        p.vx += hole.boost.fx * 180 * subDt;
        p.vy += hole.boost.fy * 180 * subDt;
      }
      const friction = hole.sand.some((sr) => inRect(p.x, p.y, sr)) ? 0.03 : 0.25;
      const damp = Math.pow(friction, subDt);
      p.vx *= damp;
      p.vy *= damp;

      if (hole.water.some((wr) => inRect(p.x, p.y, wr))) {
        p.x = p.lastX;
        p.y = p.lastY;
        p.vx = 0;
        p.vy = 0;
        p.strokes = Math.min(MAX_STROKES, p.strokes + 1);
        p.totalStrokes += 1;
        banner = `💦 ${p.nickname} splashed in water (+1 penalty)!`;
        break;
      }

      // Cup capture when speed reasonable
      const dCup = Math.hypot(p.x - hole.cup.x, p.y - hole.cup.y);
      if (dCup <= 15 && Math.hypot(p.vx, p.vy) < 220) {
        p.x = hole.cup.x;
        p.y = hole.cup.y;
        p.vx = 0;
        p.vy = 0;
        p.sunk = true;
        banner = `⛳ ${p.nickname} sank it in ${p.strokes}!`;
        break;
      }
    }
    if (!p.sunk && p.strokes >= MAX_STROKES && Math.hypot(p.vx, p.vy) < 5) {
      p.sunk = true;
    }
    return p;
  });

  if (players.every((p) => p.sunk)) {
    if (state.holeIndex + 1 >= state.config.holeCount) {
      const winnerId = [...players].sort((a, b) => a.totalStrokes - b.totalStrokes)[0].id;
      return {
        ...state,
        players,
        simTimeMs,
        winnerId,
        lastBanner: `🏆 ${players.find((p) => p.id === winnerId)?.nickname} wins Mini Golf!`,
        seq: state.seq + 1,
      };
    }
    const nextIdx = state.holeIndex + 1;
    const nh = getScaledHole(MINIGOLF_HOLES[nextIdx], cw, ch);
    return {
      ...state,
      holeIndex: nextIdx,
      players: players.map((p) => ({
        ...p,
        x: nh.tee.x, y: nh.tee.y, lastX: nh.tee.x, lastY: nh.tee.y,
        vx: 0, vy: 0, strokes: 0, sunk: false,
      })),
      simTimeMs,
      lastBanner: `Hole ${nextIdx + 1}/${state.config.holeCount}: ${nh.name}!`,
      seq: state.seq + 1,
    };
  }

  return { ...state, players, simTimeMs, lastBanner: banner, seq: state.seq + 1 };
}

export function reduceMiniGolf(
  state: MiniGolfState,
  action: MiniGolfAction,
  senderPlayerId: string
): { state: MiniGolfState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepGolf(state, action.dtMs ?? 33.33) };
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const players = state.players.map((p) => ({ ...p }));
  const me = players[idx];
  if (me.sunk) return { state };
  const power = Math.max(0.2, Math.min(1, action.power));
  me.lastX = me.x;
  me.lastY = me.y;
  me.vx = Math.cos(action.angle) * (power * 340);
  me.vy = Math.sin(action.angle) * (power * 340);
  me.strokes += 1;
  me.totalStrokes += 1;
  return { state: stepGolf({ ...state, players }, 33) };
}

export function getMiniGolfBotAction(
  state: MiniGolfState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): MiniGolfAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me || me.sunk) return { type: 'STEP_SIM', dtMs: 60 };
  if (Math.hypot(me.vx, me.vy) > 10) return { type: 'STEP_SIM', dtMs: 60 };
  const cup = getScaledHole(MINIGOLF_HOLES[state.holeIndex], state.courseW || W, state.courseH || H).cup;
  const ang = Math.atan2(cup.y - me.y, cup.x - me.x);
  const d = Math.hypot(cup.x - me.x, cup.y - me.y);
  const jitter = difficulty === 'smart' ? 0.05 : difficulty === 'normal' ? 0.16 : 0.34;
  return {
    type: 'PUTT',
    angle: ang + (Math.random() - 0.5) * jitter,
    power: Math.max(0.28, Math.min(0.95, d / 230)),
  };
}

export function projectMiniGolf(state: MiniGolfState) {
  return state;
}
