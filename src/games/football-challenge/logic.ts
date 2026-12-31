import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface FootballConfig {
  targetGoals: 3 | 5;
}

export const DEFAULT_FOOTBALL_CONFIG: FootballConfig = { targetGoals: 3 };

export interface FootballState {
  config: FootballConfig;
  ball: { x: number; y: number; vx: number; vy: number };
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number; y: number; vx: number; vy: number; angle: number; sprinting: boolean }>;
  scores: [number, number];
  simTimeMs: number;
  timeLimitMs: number;
  lastGoalSeq: number;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FootballAction =
  | { type: 'SPRINT_DOWN'; angle?: number }
  | { type: 'SPRINT_UP' }
  | { type: 'STEP_SIM'; dtMs?: number };

const W = 320;
const H = 220;
const SPIN = 2.6; // rad/s clockwise when NOT holding

function resetKickoff(players: FootballState['players']): FootballState['players'] {
  const t0 = players.filter((p) => p.team === 0);
  const t1 = players.filter((p) => p.team === 1);
  return players.map((p) => {
    if (p.team === 0) {
      const idx = t0.indexOf(p);
      return { ...p, x: 76, y: t0.length === 1 ? H / 2 : idx === 0 ? 74 : 146, vx: 0, vy: 0, angle: 0, sprinting: false };
    }
    const idx = t1.indexOf(p);
    return { ...p, x: W - 76, y: t1.length === 1 ? H / 2 : idx === 0 ? 74 : 146, vx: 0, vy: 0, angle: Math.PI, sprinting: false };
  });
}

export function createInitialFootballState(
  roomPlayers: RoomPlayer[],
  config: FootballConfig = DEFAULT_FOOTBALL_CONFIG
): FootballState {
  const safe: FootballConfig = { targetGoals: config?.targetGoals === 5 ? 5 : 3 };
  const raw = roomPlayers.slice(0, 4).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
    x: 80,
    y: H / 2,
    vx: 0,
    vy: 0,
    angle: 0,
    sprinting: false,
  }));
  return {
    config: safe,
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0 },
    players: resetKickoff(raw),
    scores: [0, 0],
    simTimeMs: 0,
    timeLimitMs: 90000,
    lastGoalSeq: 0,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Hold SPRINT to run forward & kick — release to spin clockwise!',
    winnerId: null,
    seq: 0,
  };
}

function stepFootball(state: FootballState, dtMs: number): FootballState {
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
  const ball = { ...state.ball };
  let players = state.players.map((p) => ({ ...p }));
  let scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;
  let lastGoalSeq = state.lastGoalSeq;
  let scorePauseMs = 0;
  let scoreOverlay: string | null = null;
  const seq = state.seq + 1;
  const simTimeMs = state.simTimeMs + dt;

  for (const p of players) {
    if (p.sprinting) {
      p.vx += Math.cos(p.angle) * 480 * dtSec;
      p.vy += Math.sin(p.angle) * 480 * dtSec;
    } else {
      p.angle = (p.angle + SPIN * dtSec) % (Math.PI * 2);
    }
    p.x = Math.max(16, Math.min(W - 16, p.x + p.vx * dtSec));
    p.y = Math.max(16, Math.min(H - 16, p.y + p.vy * dtSec));
    const damp = Math.pow(0.08, dtSec);
    p.vx *= damp;
    p.vy *= damp;

    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 25) {
      const nx = dx / d;
      const ny = dy / d;
      const kick = p.sprinting ? 230 : 120;
      ball.vx += nx * kick + p.vx * 0.45;
      ball.vy += ny * kick + p.vy * 0.45;
      ball.x = p.x + nx * 26;
      ball.y = p.y + ny * 26;
    }
  }

  ball.x += ball.vx * dtSec;
  ball.y += ball.vy * dtSec;
  const bdamp = Math.pow(0.32, dtSec);
  ball.vx *= bdamp;
  ball.vy *= bdamp;

  if (ball.y < 12) { ball.y = 12; ball.vy = Math.abs(ball.vy) * 0.88; }
  if (ball.y > H - 12) { ball.y = H - 12; ball.vy = -Math.abs(ball.vy) * 0.88; }

  const inMouth = ball.y >= 64 && ball.y <= 156;
  let winnerId: string | null = null;
  if (ball.x < 8 && inMouth) {
    scores[1] += 1;
    const scorer = players.find((p) => p.team === 1)?.nickname ?? 'Right Team';
    banner = `⚽ GOAL ${scorer}! (${scores[0]}–${scores[1]})`;
    lastGoalSeq = seq;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    players = resetKickoff(players);
    if (scores[1] >= state.config.targetGoals || simTimeMs >= state.timeLimitMs) {
      winnerId = players.find((p) => p.team === 1)?.id ?? players[0].id;
    } else {
      scorePauseMs = 3000;
      scoreOverlay = `⚽ GOAL! ${scorer.toUpperCase()}`;
    }
  } else if (ball.x > W - 8 && inMouth) {
    scores[0] += 1;
    const scorer = players.find((p) => p.team === 0)?.nickname ?? 'Left Team';
    banner = `⚽ GOAL ${scorer}! (${scores[0]}–${scores[1]})`;
    lastGoalSeq = seq;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    players = resetKickoff(players);
    if (scores[0] >= state.config.targetGoals || simTimeMs >= state.timeLimitMs) {
      winnerId = players.find((p) => p.team === 0)?.id ?? players[0].id;
    } else {
      scorePauseMs = 3000;
      scoreOverlay = `⚽ GOAL! ${scorer.toUpperCase()}`;
    }
  } else {
    if (ball.x < 12) { ball.x = 12; ball.vx = Math.abs(ball.vx) * 0.86; }
    if (ball.x > W - 12) { ball.x = W - 12; ball.vx = -Math.abs(ball.vx) * 0.86; }
    if (simTimeMs >= state.timeLimitMs && scores[0] !== scores[1]) {
      const winTeam = scores[0] > scores[1] ? 0 : 1;
      winnerId = players.find((p) => p.team === winTeam)?.id ?? players[0].id;
    }
  }

  return { ...state, ball, players, scores, simTimeMs, lastGoalSeq, scorePauseMs, scoreOverlay, lastBanner: banner, winnerId, seq };
}

export function reduceFootball(
  state: FootballState,
  action: FootballAction,
  senderPlayerId: string
): { state: FootballState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepFootball(state, action.dtMs ?? 33.33) };
  const players = state.players.map((p) => ({ ...p }));
  const me = players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };
  if (action.type === 'SPRINT_UP') {
    me.sprinting = false;
    return { state: { ...state, players, seq: state.seq + 1 } };
  }
  const dir = action.angle !== undefined ? action.angle : me.angle;
  me.angle = dir;
  me.sprinting = true;
  me.vx += Math.cos(dir) * 210;
  me.vy += Math.sin(dir) * 210;
  return { state: stepFootball({ ...state, players }, 33) };
}

export function getFootballBotAction(
  state: FootballState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): FootballAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me) return { type: 'STEP_SIM', dtMs: 50 };
  const oppGoalX = me.team === 0 ? W : 0;
  const close = Math.hypot(state.ball.x - me.x, state.ball.y - me.y) < 34;
  const tx = close ? oppGoalX : state.ball.x + (me.team === 0 ? -12 : 12);
  const ang = Math.atan2(state.ball.y - me.y, tx - me.x);
  const jitter = difficulty === 'smart' ? 0.08 : difficulty === 'normal' ? 0.25 : 0.55;
  return { type: 'SPRINT_DOWN', angle: ang + (Math.random() - 0.5) * jitter };
}

export function projectFootball(state: FootballState) {
  return state;
}
