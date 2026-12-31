import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface PingPongState {
  ball: { x: number; y: number; vx: number; vy: number };
  paddles: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number }>;
  scores: [number, number];
  targetPts: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PingPongAction =
  | { type: 'MOVE'; x: number }
  | { type: 'STEP_SIM' };

const W = 280;
const H = 320;
const PADDLE_W = 64;

export function createInitialPingPongState(roomPlayers: RoomPlayer[]): PingPongState {
  return {
    ball: { x: W / 2, y: H / 2, vx: 4.5, vy: 5.5 },
    paddles: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
      x: W / 2,
    })),
    scores: [0, 0],
    targetPts: 7,
    lastBanner: 'Rally faster — every return accelerates the ball!',
    winnerId: null,
    seq: 0,
  };
}

function stepPingPong(state: PingPongState): PingPongState {
  const ball = { ...state.ball };
  const scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;

  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.x < 10) { ball.x = 10; ball.vx = Math.abs(ball.vx); }
  if (ball.x > W - 10) { ball.x = W - 10; ball.vx = -Math.abs(ball.vx); }

  for (const pad of state.paddles) {
    const py = pad.team === 0 ? H - 22 : 22;
    if (Math.abs(ball.y - py) < 14 && Math.abs(ball.x - pad.x) < PADDLE_W / 2 + 8) {
      const spin = (ball.x - pad.x) * 0.14;
      ball.vx = Math.max(-11, Math.min(11, ball.vx + spin));
      ball.vy = (pad.team === 0 ? -1 : 1) * Math.min(13, Math.abs(ball.vy) * 1.07 + 0.3);
      ball.y = pad.team === 0 ? py - 15 : py + 15;
    }
  }

  let winnerId: string | null = null;
  if (ball.y < 6) {
    scores[0] += 1;
    banner = `Point Bottom Team! (${scores[0]}–${scores[1]})`;
    ball.x = W / 2; ball.y = H / 2; ball.vx = (Math.random() - 0.5) * 6; ball.vy = 5.5;
    if (scores[0] >= state.targetPts) winnerId = state.paddles.find((p) => p.team === 0)?.id ?? state.paddles[0].id;
  } else if (ball.y > H - 6) {
    scores[1] += 1;
    banner = `Point Top Team! (${scores[0]}–${scores[1]})`;
    ball.x = W / 2; ball.y = H / 2; ball.vx = (Math.random() - 0.5) * 6; ball.vy = -5.5;
    if (scores[1] >= state.targetPts) winnerId = state.paddles.find((p) => p.team === 1)?.id ?? state.paddles[0].id;
  }

  return { ...state, ball, scores, lastBanner: banner, winnerId, seq: state.seq + 1 };
}

export function reducePingPong(
  state: PingPongState,
  action: PingPongAction,
  senderPlayerId: string
): { state: PingPongState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepPingPong(state) };
  const paddles = state.paddles.map((p) =>
    p.id === senderPlayerId
      ? { ...p, x: Math.max(PADDLE_W / 2, Math.min(W - PADDLE_W / 2, action.x)) }
      : p
  );
  return { state: stepPingPong({ ...state, paddles }) };
}

export function getPingPongBotAction(
  state: PingPongState,
  _botId: string,
  difficulty: BotDifficulty = 'normal'
): PingPongAction | null {
  if (state.winnerId) return null;
  const err = difficulty === 'smart' ? 4 : difficulty === 'normal' ? 18 : 42;
  return { type: 'MOVE', x: state.ball.x + (Math.random() - 0.5) * err };
}

export function projectPingPong(state: PingPongState) {
  return state;
}

