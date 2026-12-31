import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type PingPongTableSize = 'auto' | 'standard' | 'large';

export interface PingPongConfig {
  targetPts: 5 | 7;
  tableSize?: PingPongTableSize;
}

export const DEFAULT_PING_PONG_CONFIG: PingPongConfig = { targetPts: 7, tableSize: 'auto' };

export interface PingPongState {
  config: PingPongConfig;
  tableW: number;
  tableH: number;
  ball: { x: number; y: number; vx: number; vy: number };
  paddles: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number }>;
  scores: [number, number];
  rallyCount: number;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PingPongAction =
  | { type: 'MOVE'; x: number }
  | { type: 'STEP_SIM'; dtMs?: number };

const W = 280;
const H = 320;
const PADDLE_W = 64;

export function createInitialPingPongState(
  roomPlayers: RoomPlayer[],
  config: Partial<PingPongConfig> = DEFAULT_PING_PONG_CONFIG
): PingPongState {
  const tableSize: PingPongTableSize =
    config?.tableSize === 'standard' || config?.tableSize === 'large' ? config.tableSize : 'auto';
  const safe: PingPongConfig = { targetPts: config?.targetPts === 5 ? 5 : 7, tableSize };
  const list = roomPlayers.slice(0, 4);
  const useLarge = tableSize === 'large' || (tableSize === 'auto' && list.length >= 3);
  const tableW = useLarge ? 380 : W;
  const tableH = useLarge ? 420 : H;
  return {
    config: safe,
    tableW,
    tableH,
    ball: { x: tableW / 2, y: tableH / 2, vx: 135, vy: 185 },
    paddles: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
      x: tableW / 2 + (i >= 2 ? (i % 2 === 0 ? -56 : 56) : 0),
    })),
    scores: [0, 0],
    rallyCount: 0,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Rally accelerates +7% per paddle hit — add spin with edge hits!',
    winnerId: null,
    seq: 0,
  };
}

function stepPingPong(state: PingPongState, dtMs: number): PingPongState {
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
  const scores: [number, number] = [...state.scores];
  let rallyCount = state.rallyCount;
  let banner = state.lastBanner;
  let scorePauseMs = 0;
  let scoreOverlay: string | null = null;

  const tw = state.tableW || W;
  const th = state.tableH || H;
  ball.x += ball.vx * dtSec;
  ball.y += ball.vy * dtSec;

  if (ball.x < 10) { ball.x = 10; ball.vx = Math.abs(ball.vx); }
  if (ball.x > tw - 10) { ball.x = tw - 10; ball.vx = -Math.abs(ball.vx); }

  for (const pad of state.paddles) {
    const py = pad.team === 0 ? th - 22 : 22;
    if (Math.abs(ball.y - py) < 15 && Math.abs(ball.x - pad.x) < PADDLE_W / 2 + 8) {
      const hitNorm = Math.max(-1, Math.min(1, (ball.x - pad.x) / (PADDLE_W / 2)));
      const angle = hitNorm * (55 * Math.PI) / 180;
      const spd = Math.min(440, Math.hypot(ball.vx, ball.vy) * 1.07);
      ball.vx = Math.sin(angle) * spd;
      ball.vy = (pad.team === 0 ? -1 : 1) * Math.max(120, Math.cos(angle) * spd);
      ball.y = pad.team === 0 ? py - 16 : py + 16;
      rallyCount += 1;
    }
  }

  let winnerId: string | null = null;
  if (ball.y < 6) {
    scores[0] += 1;
    rallyCount = 0;
    const scorer = state.paddles.find((p) => p.team === 0)?.nickname ?? 'Bottom';
    banner = `Point ${scorer}! (${scores[0]}–${scores[1]})`;
    ball.x = tw / 2; ball.y = th / 2; ball.vx = (Math.random() - 0.5) * 160; ball.vy = 185;
    if (scores[0] >= state.config.targetPts) {
      winnerId = state.paddles.find((p) => p.team === 0)?.id ?? state.paddles[0].id;
    } else {
      scorePauseMs = 2800;
      scoreOverlay = `POINT ${scorer.toUpperCase()}!`;
    }
  } else if (ball.y > th - 6) {
    scores[1] += 1;
    rallyCount = 0;
    const scorer = state.paddles.find((p) => p.team === 1)?.nickname ?? 'Top';
    banner = `Point ${scorer}! (${scores[0]}–${scores[1]})`;
    ball.x = tw / 2; ball.y = th / 2; ball.vx = (Math.random() - 0.5) * 160; ball.vy = -185;
    if (scores[1] >= state.config.targetPts) {
      winnerId = state.paddles.find((p) => p.team === 1)?.id ?? state.paddles[0].id;
    } else {
      scorePauseMs = 2800;
      scoreOverlay = `POINT ${scorer.toUpperCase()}!`;
    }
  }

  return { ...state, ball, scores, rallyCount, scorePauseMs, scoreOverlay, lastBanner: banner, winnerId, seq: state.seq + 1 };
}

export function reducePingPong(
  state: PingPongState,
  action: PingPongAction,
  senderPlayerId: string
): { state: PingPongState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepPingPong(state, action.dtMs ?? 33.33) };
  const tw = state.tableW || W;
  const paddles = state.paddles.map((p) =>
    p.id === senderPlayerId
      ? { ...p, x: Math.max(PADDLE_W / 2, Math.min(tw - PADDLE_W / 2, action.x)) }
      : p
  );
  return { state: stepPingPong({ ...state, paddles }, 33) };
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
