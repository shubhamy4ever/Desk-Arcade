import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface EnergyOrb {
  id: number;
  ownerId: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  power: number; // 1 normal, 2.5 power orb
}

export interface BallPushState {
  ball: { x: number; y: number; vx: number; vy: number };
  turrets: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number; y: number; aimAngle: number; cooldownUntilMs: number }>;
  orbs: EnergyOrb[];
  nextOrbId: number;
  scores: [number, number];
  targetGoals: number;
  simTimeMs: number;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type BallPushAction =
  | { type: 'FIRE'; power?: number }
  | { type: 'STEP_SIM'; dtMs?: number };

const W = 280;
const H = 340;

export function createInitialBallPushState(roomPlayers: RoomPlayer[]): BallPushState {
  const list = roomPlayers.slice(0, 4);
  const t0 = list.filter((_, i) => i % 2 === 0);
  const t1 = list.filter((_, i) => i % 2 === 1);
  return {
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0 },
    turrets: list.map((p, i) => {
      const team = (i % 2) as 0 | 1;
      const group = team === 0 ? t0 : t1;
      const slot = group.indexOf(p);
      return {
        id: p.playerId,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        team,
        x: group.length === 1 ? W / 2 : slot === 0 ? 85 : W - 85,
        y: team === 0 ? H - 22 : 22,
        aimAngle: team === 0 ? -Math.PI / 2 : Math.PI / 2,
        cooldownUntilMs: 0,
      };
    }),
    orbs: [],
    nextOrbId: 1,
    scores: [0, 0],
    targetGoals: 3,
    simTimeMs: 0,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Tap to rapid-fire orbs — HOLD 0.6s for a 2.5× Power Orb!',
    winnerId: null,
    seq: 0,
  };
}

function stepBallPush(state: BallPushState, dtMs: number): BallPushState {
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
  const ball = { ...state.ball };
  const scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;
  let scorePauseMs = 0;
  let scoreOverlay: string | null = null;

  const turrets = state.turrets.map((t, idx) => {
    const base = t.team === 0 ? -Math.PI / 2 : Math.PI / 2;
    const sweep = Math.sin(simTimeMs / 650 + idx * 1.1) * 0.7;
    return { ...t, aimAngle: base + sweep };
  });

  const keepOrbs: EnergyOrb[] = [];
  for (const o of state.orbs) {
    const nx = o.x + o.vx * dtSec;
    const ny = o.y + o.vy * dtSec;
    let vx = o.vx;
    let vy = o.vy;
    if (nx < 6 || nx > W - 6) vx = -vx;
    const dx = ball.x - nx;
    const dy = ball.y - ny;
    const d = Math.hypot(dx, dy);
    if (d < 30 + o.power * 4) {
      const ux = dx / (d || 1);
      const uy = dy / (d || 1);
      ball.vx += ux * 95 * o.power;
      ball.vy += uy * 95 * o.power;
      continue;
    }
    if (ny > 0 && ny < H) {
      keepOrbs.push({ ...o, x: Math.max(6, Math.min(W - 6, nx)), y: ny, vx, vy });
    }
  }

  ball.x += ball.vx * dtSec;
  ball.y += ball.vy * dtSec;
  const damp = Math.pow(0.28, dtSec);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.x < 28) { ball.x = 28; ball.vx = Math.abs(ball.vx) * 0.85; }
  if (ball.x > W - 28) { ball.x = W - 28; ball.vx = -Math.abs(ball.vx) * 0.85; }

  let winnerId: string | null = null;
  if (ball.y < 32) {
    scores[0] += 1;
    const scorer = turrets.find((t) => t.team === 0)?.nickname ?? 'Bottom Team';
    banner = `💥 ${scorer} GOAL! (${scores[0]}–${scores[1]})`;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    if (scores[0] >= state.targetGoals) {
      winnerId = turrets.find((t) => t.team === 0)?.id ?? turrets[0].id;
    } else {
      scorePauseMs = 1500;
      scoreOverlay = `💥 GOAL! ${scorer.toUpperCase()}`;
    }
  } else if (ball.y > H - 32) {
    scores[1] += 1;
    const scorer = turrets.find((t) => t.team === 1)?.nickname ?? 'Top Team';
    banner = `💥 ${scorer} GOAL! (${scores[0]}–${scores[1]})`;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    if (scores[1] >= state.targetGoals) {
      winnerId = turrets.find((t) => t.team === 1)?.id ?? turrets[0].id;
    } else {
      scorePauseMs = 1500;
      scoreOverlay = `💥 GOAL! ${scorer.toUpperCase()}`;
    }
  }

  return { ...state, ball, turrets, orbs: keepOrbs, scores, simTimeMs, scorePauseMs, scoreOverlay, lastBanner: banner, winnerId, seq: state.seq + 1 };
}

export function reduceBallPush(
  state: BallPushState,
  action: BallPushAction,
  senderPlayerId: string
): { state: BallPushState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepBallPush(state, action.dtMs ?? 33.33) };
  const idx = state.turrets.findIndex((t) => t.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const t = state.turrets[idx];
  if (state.simTimeMs < t.cooldownUntilMs) return { state };
  const power = Math.max(1, Math.min(2.5, action.power ?? 1));
  const spd = 290;
  const turrets = state.turrets.map((tr, i) =>
    i === idx ? { ...tr, cooldownUntilMs: state.simTimeMs + 220 } : tr
  );
  const orb: EnergyOrb = {
    id: state.nextOrbId,
    ownerId: t.id,
    color: t.color,
    x: t.x + Math.cos(t.aimAngle) * 18,
    y: t.y + Math.sin(t.aimAngle) * 18,
    vx: Math.cos(t.aimAngle) * spd,
    vy: Math.sin(t.aimAngle) * spd,
    power,
  };
  return {
    state: stepBallPush(
      { ...state, turrets, orbs: [...state.orbs.slice(-24), orb], nextOrbId: state.nextOrbId + 1 },
      33
    ),
  };
}

export function getBallPushBotAction(
  state: BallPushState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): BallPushAction | null {
  if (state.winnerId) return null;
  const t = state.turrets.find((x) => x.id === botId);
  if (!t || state.simTimeMs < t.cooldownUntilMs) return { type: 'STEP_SIM', dtMs: 50 };
  const power = difficulty === 'smart' && Math.random() < 0.28 ? 2.5 : 1;
  return { type: 'FIRE', power };
}

export function projectBallPush(state: BallPushState) {
  return state;
}
