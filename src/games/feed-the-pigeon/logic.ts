import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface CrumbProjectile {
  id: number;
  ownerId: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PigeonPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  laneAngle: number;
  score: number;
  cooldownUntilMs: number;
}

export interface PigeonState {
  players: PigeonPlayer[];
  pigeonAngle: number; // mouth direction
  pigeonSpeed: number;
  blockerAngle: number;
  crumbs: CrumbProjectile[];
  nextCrumbId: number;
  simTimeMs: number;
  timeLimitMs: number;
  goalFeeds: number;
  lastEvent: { seq: number; kind: 'fed' | 'blocked' | 'clash'; playerId: string } | null;
  winnerId: string | null;
  seq: number;
}

export type PigeonAction =
  | { type: 'FIRE' }
  | { type: 'TICK_SIM'; dtMs?: number };

const TAU = Math.PI * 2;
const CENTER = 150;
const RIM_R = 118;
const PIGEON_R = 30;
const BLOCKER_R = 66;
const CRUMB_SPEED = 240;

function normAngle(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, TAU - d);
}

export function createInitialPigeonState(roomPlayers: RoomPlayer[]): PigeonState {
  const list = roomPlayers.slice(0, 4);
  return {
    players: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      laneAngle: (i / list.length) * TAU,
      score: 0,
      cooldownUntilMs: 0,
    })),
    pigeonAngle: 0,
    pigeonSpeed: 1.45,
    blockerAngle: Math.PI * 0.5,
    crumbs: [],
    nextCrumbId: 1,
    simTimeMs: 0,
    timeLimitMs: 40000,
    goalFeeds: 5,
    lastEvent: null,
    winnerId: null,
    seq: 0,
  };
}

function stepPigeon(state: PigeonState, dtMs: number): PigeonState {
  const dt = Math.max(8, Math.min(80, dtMs));
  const dtSec = dt / 1000;
  let seq = state.seq + 1;
  let pigeonAngle = normAngle(state.pigeonAngle + state.pigeonSpeed * dtSec);
  const blockerAngle = normAngle(state.blockerAngle - 1.9 * dtSec);
  let lastEvent = state.lastEvent;

  const players = state.players.map((p) => ({ ...p }));
  let crumbs = state.crumbs.map((c) => ({
    ...c,
    x: c.x + c.vx * dtSec,
    y: c.y + c.vy * dtSec,
  }));

  // Mid-air crumb collisions
  const removed = new Set<number>();
  for (let i = 0; i < crumbs.length; i++) {
    for (let j = i + 1; j < crumbs.length; j++) {
      const a = crumbs[i];
      const b = crumbs[j];
      if (removed.has(a.id) || removed.has(b.id)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 13) {
        removed.add(a.id);
        removed.add(b.id);
        lastEvent = { seq, kind: 'clash', playerId: a.ownerId };
      }
    }
  }

  // Orbiting blocker positions (2 opposite shields)
  const blockers = [0, Math.PI].map((off) => ({
    x: CENTER + Math.cos(blockerAngle + off) * BLOCKER_R,
    y: CENTER + Math.sin(blockerAngle + off) * BLOCKER_R,
  }));

  for (const c of crumbs) {
    if (removed.has(c.id)) continue;
    // Blocker check
    if (blockers.some((b) => Math.hypot(c.x - b.x, c.y - b.y) < 18)) {
      removed.add(c.id);
      lastEvent = { seq, kind: 'blocked', playerId: c.ownerId };
      continue;
    }
    // Pigeon hit check
    const dx = c.x - CENTER;
    const dy = c.y - CENTER;
    if (Math.hypot(dx, dy) <= PIGEON_R + 6) {
      removed.add(c.id);
      const hitAngle = normAngle(Math.atan2(dy, dx));
      if (angleDiff(hitAngle, pigeonAngle) <= 0.72) {
        const owner = players.find((p) => p.id === c.ownerId);
        if (owner) {
          owner.score += 1;
          lastEvent = { seq, kind: 'fed', playerId: owner.id };
          pigeonAngle = normAngle(pigeonAngle + 1.9);
        }
      } else {
        lastEvent = { seq, kind: 'blocked', playerId: c.ownerId };
      }
    }
  }

  crumbs = crumbs.filter((c) => !removed.has(c.id));
  const simTimeMs = state.simTimeMs + dt;
  const reached = players.find((p) => p.score >= state.goalFeeds);
  const winnerId =
    reached?.id ??
    (simTimeMs >= state.timeLimitMs
      ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
      : null);

  return {
    ...state,
    players,
    pigeonAngle,
    blockerAngle,
    crumbs,
    simTimeMs,
    lastEvent,
    winnerId,
    seq,
  };
}

export function reducePigeon(
  state: PigeonState,
  action: PigeonAction,
  senderPlayerId: string
): { state: PigeonState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'TICK_SIM') {
    return { state: stepPigeon(state, action.dtMs ?? 33.33) };
  }
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const p = state.players[idx];
  if (state.simTimeMs < p.cooldownUntilMs) return { state };

  const sx = CENTER + Math.cos(p.laneAngle) * RIM_R;
  const sy = CENTER + Math.sin(p.laneAngle) * RIM_R;
  const vx = -Math.cos(p.laneAngle) * CRUMB_SPEED;
  const vy = -Math.sin(p.laneAngle) * CRUMB_SPEED;
  const players = state.players.map((pl, i) =>
    i === idx ? { ...pl, cooldownUntilMs: state.simTimeMs + 450 } : pl
  );
  const next: PigeonState = {
    ...state,
    players,
    crumbs: [
      ...state.crumbs,
      { id: state.nextCrumbId, ownerId: p.id, color: p.color, x: sx, y: sy, vx, vy },
    ],
    nextCrumbId: state.nextCrumbId + 1,
    seq: state.seq + 1,
  };
  return { state: stepPigeon(next, 33) };
}

export function getPigeonBotAction(
  state: PigeonState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): PigeonAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me) return null;
  if (state.simTimeMs < me.cooldownUntilMs) return { type: 'TICK_SIM', dtMs: 80 };
  const travelSec = (RIM_R - PIGEON_R) / CRUMB_SPEED;
  const futureBeak = normAngle(state.pigeonAngle + state.pigeonSpeed * travelSec);
  const tol = difficulty === 'smart' ? 0.5 : difficulty === 'normal' ? 0.85 : 1.3;
  if (angleDiff(futureBeak, me.laneAngle) <= tol) {
    return { type: 'FIRE' };
  }
  return { type: 'TICK_SIM', dtMs: 80 };
}

export function projectPigeon(state: PigeonState) {
  return state;
}
