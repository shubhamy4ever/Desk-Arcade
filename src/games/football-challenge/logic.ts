import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface FootballState {
  ball: { x: number; y: number; vx: number; vy: number };
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number; y: number; vx: number; vy: number; angle: number }>;
  scores: [number, number];
  targetGoals: number;
  lastBanner: string;
  lastGoalAt: number;
  winnerId: string | null;
  seq: number;
}

export type FootballAction =
  | { type: 'DASH'; angle?: number }
  | { type: 'STEP_SIM' };

const W = 320;
const H = 220;

function resetKickoff(players: FootballState['players']): FootballState['players'] {
  const t0 = players.filter((p) => p.team === 0);
  const t1 = players.filter((p) => p.team === 1);
  return players.map((p) => {
    if (p.team === 0) {
      const idx = t0.indexOf(p);
      return { ...p, x: 75, y: t0.length === 1 ? H / 2 : idx === 0 ? 72 : 148, vx: 0, vy: 0, angle: 0 };
    }
    const idx = t1.indexOf(p);
    return { ...p, x: W - 75, y: t1.length === 1 ? H / 2 : idx === 0 ? 72 : 148, vx: 0, vy: 0, angle: Math.PI };
  });
}

export function createInitialFootballState(roomPlayers: RoomPlayer[]): FootballState {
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
  }));
  return {
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0 },
    players: resetKickoff(raw),
    scores: [0, 0],
    targetGoals: 3,
    lastBanner: 'Tap DASH-KICK to slam the neon ball into the rival goal!',
    lastGoalAt: 0,
    winnerId: null,
    seq: 0,
  };
}

function stepFootball(state: FootballState): FootballState {
  const ball = { ...state.ball };
  let players = state.players.map((p) => ({ ...p }));
  let scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;
  let lastGoalAt = state.lastGoalAt;

  // Move players
  for (const p of players) {
    p.x = Math.max(18, Math.min(W - 18, p.x + p.vx));
    p.y = Math.max(18, Math.min(H - 18, p.y + p.vy));
    p.vx *= 0.84;
    p.vy *= 0.84;
    if (Math.hypot(p.vx, p.vy) < 1) {
      p.angle = Math.atan2(ball.y - p.y, ball.x - p.x);
    }
    // Kick collision with ball
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 27) {
      const nx = dx / d;
      const ny = dy / d;
      ball.vx += nx * 10 + p.vx * 0.45;
      ball.vy += ny * 10 + p.vy * 0.45;
      ball.x = p.x + nx * 28;
      ball.y = p.y + ny * 28;
    }
  }

  // Move ball & bounce off walls (leave goal mouth open: y in [65..155])
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.vx *= 0.94;
  ball.vy *= 0.94;

  if (ball.y < 14) { ball.y = 14; ball.vy = Math.abs(ball.vy) * 0.9; }
  if (ball.y > H - 14) { ball.y = H - 14; ball.vy = -Math.abs(ball.vy) * 0.9; }

  const inGoalMouth = ball.y >= 64 && ball.y <= 156;
  let winnerId: string | null = null;
  if (ball.x < 10 && inGoalMouth) {
    scores[1] += 1;
    banner = `⚽ GOAL for Right Team! (${scores[0]}–${scores[1]})`;
    lastGoalAt = state.seq + 1;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    players = resetKickoff(players);
    if (scores[1] >= state.targetGoals) {
      winnerId = players.find((p) => p.team === 1)?.id ?? players[0].id;
    }
  } else if (ball.x > W - 10 && inGoalMouth) {
    scores[0] += 1;
    banner = `⚽ GOAL for Left Team! (${scores[0]}–${scores[1]})`;
    lastGoalAt = state.seq + 1;
    ball.x = W / 2; ball.y = H / 2; ball.vx = 0; ball.vy = 0;
    players = resetKickoff(players);
    if (scores[0] >= state.targetGoals) {
      winnerId = players.find((p) => p.team === 0)?.id ?? players[0].id;
    }
  } else {
    if (ball.x < 14) { ball.x = 14; ball.vx = Math.abs(ball.vx) * 0.85; }
    if (ball.x > W - 14) { ball.x = W - 14; ball.vx = -Math.abs(ball.vx) * 0.85; }
  }

  return {
    ...state,
    ball,
    players,
    scores,
    lastBanner: winnerId ? `🏆 ${players.find((p) => p.id === winnerId)?.nickname} wins the match!` : banner,
    lastGoalAt,
    winnerId,
    seq: state.seq + 1,
  };
}

export function reduceFootball(
  state: FootballState,
  action: FootballAction,
  senderPlayerId: string
): { state: FootballState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepFootball(state) };
  const players = state.players.map((p) => ({ ...p }));
  const me = players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };
  const dir = action.angle !== undefined ? action.angle : Math.atan2(state.ball.y - me.y, state.ball.x - me.x);
  me.angle = dir;
  me.vx += Math.cos(dir) * 20;
  me.vy += Math.sin(dir) * 20;
  return { state: stepFootball({ ...state, players }) };
}

export function getFootballBotAction(
  state: FootballState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): FootballAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me) return null;
  const goalX = me.team === 0 ? W : 0;
  const targetX = Math.hypot(state.ball.x - me.x, state.ball.y - me.y) < 35 ? goalX : state.ball.x;
  const ang = Math.atan2(state.ball.y - me.y, targetX - me.x);
  const jitter = difficulty === 'smart' ? 0.08 : difficulty === 'normal' ? 0.28 : 0.6;
  return { type: 'DASH', angle: ang + (Math.random() - 0.5) * jitter };
}

export function projectFootball(state: FootballState) {
  return state;
}

