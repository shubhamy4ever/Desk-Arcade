import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface PinballBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PinballBumper {
  x: number;
  y: number;
  r: number;
}

export interface PinballState {
  balls: PinballBall[];
  nextBallId: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; score: number; flipperHeld: boolean; side: 'bottom' | 'top' | 'left' | 'right' }>;
  bumpers: PinballBumper[];
  bumperHits: number;
  lastHitBumper: number;
  multiballFlash: boolean;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PinballAction =
  | { type: 'FLIP_DOWN' }
  | { type: 'FLIP_UP' }
  | { type: 'STEP_SIM'; dtMs?: number };

const SIZE = 300;

function spawnBall(id: number): PinballBall {
  const ang = Math.random() * Math.PI * 2;
  return { id, x: 150, y: 150, vx: Math.cos(ang) * 165, vy: Math.sin(ang) * 165 };
}

export function createInitialPinballState(roomPlayers: RoomPlayer[]): PinballState {
  const sides: Array<'bottom' | 'top' | 'left' | 'right'> = ['bottom', 'top', 'left', 'right'];
  return {
    balls: [spawnBall(1)],
    nextBallId: 2,
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      lives: 5,
      score: 0,
      flipperHeld: false,
      side: sides[i % 4],
    })),
    bumpers: [
      { x: 150, y: 150, r: 22 },
      { x: 92, y: 105, r: 16 },
      { x: 208, y: 105, r: 16 },
      { x: 92, y: 195, r: 16 },
      { x: 208, y: 195, r: 16 },
    ],
    bumperHits: 0,
    lastHitBumper: -1,
    multiballFlash: false,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Hold FLIP to raise your flippers — every 8 bumper hits triggers MULTIBALL!',
    winnerId: null,
    seq: 0,
  };
}

function stepPinball(state: PinballState, dtMs: number): PinballState {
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
  const players = state.players.map((p) => ({ ...p }));
  let balls = state.balls.map((b) => ({ ...b }));
  let nextBallId = state.nextBallId;
  let bumperHits = state.bumperHits;
  let lastHitBumper = -1;
  let multiballFlash = false;
  let scorePauseMs = 0;
  let scoreOverlay: string | null = null;
  let banner = state.lastBanner;

  for (const ball of balls) {
    ball.x += ball.vx * dtSec;
    ball.y += ball.vy * dtSec;

    state.bumpers.forEach((b, idx) => {
      const dx = ball.x - b.x;
      const dy = ball.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < b.r + 10) {
        const nx = dx / d;
        const ny = dy / d;
        const spd = Math.min(340, Math.max(185, Math.hypot(ball.vx, ball.vy) * 1.06));
        ball.vx = nx * spd;
        ball.vy = ny * spd;
        ball.x = b.x + nx * (b.r + 11);
        ball.y = b.y + ny * (b.r + 11);
        bumperHits += 1;
        lastHitBumper = idx;
      }
    });

    const handleEdge = (side: 'bottom' | 'top' | 'left' | 'right') => {
      const owner = players.find((p) => p.side === side && p.lives > 0);
      if (!owner) {
        if (side === 'left') { ball.x = 12; ball.vx = Math.abs(ball.vx); }
        if (side === 'right') { ball.x = SIZE - 12; ball.vx = -Math.abs(ball.vx); }
        if (side === 'top') { ball.y = 12; ball.vy = Math.abs(ball.vy); }
        if (side === 'bottom') { ball.y = SIZE - 12; ball.vy = -Math.abs(ball.vy); }
        return;
      }
      const inSlot = side === 'left' || side === 'right' ? ball.y >= 80 && ball.y <= 220 : ball.x >= 80 && ball.x <= 220;
      if (!inSlot || owner.flipperHeld) {
        if (inSlot && owner.flipperHeld) {
          owner.score += 1;
          banner = `⚡ ${owner.nickname} deflected!`;
        }
        if (side === 'left') { ball.x = 20; ball.vx = Math.abs(ball.vx) * 1.05; }
        if (side === 'right') { ball.x = SIZE - 20; ball.vx = -Math.abs(ball.vx) * 1.05; }
        if (side === 'top') { ball.y = 20; ball.vy = Math.abs(ball.vy) * 1.05; }
        if (side === 'bottom') { ball.y = SIZE - 20; ball.vy = -Math.abs(ball.vy) * 1.05; }
      } else {
        owner.lives -= 1;
        banner = `💥 Drained past ${owner.nickname}! (${owner.lives}❤️)`;
        scorePauseMs = 2400;
        scoreOverlay = `−1♥ ${owner.nickname.toUpperCase()}`;
        Object.assign(ball, spawnBall(ball.id));
      }
    };

    if (ball.x < 10) handleEdge('left');
    else if (ball.x > SIZE - 10) handleEdge('right');
    if (ball.y < 10) handleEdge('top');
    else if (ball.y > SIZE - 10) handleEdge('bottom');
  }

  // Trigger MULTIBALL every 8 bumper hits (up to 3 active balls)
  if (bumperHits > 0 && bumperHits % 8 === 0 && balls.length < 3) {
    balls.push(spawnBall(nextBallId++));
    multiballFlash = true;
    banner = `🔥 MULTIBALL (${balls.length} BALLS ACTIVE)!`;
  }

  const alive = players.filter((p) => p.lives > 0);
  const winnerId = alive.length === 1 && players.length > 1 ? alive[0].id : null;

  return {
    ...state,
    balls,
    nextBallId,
    players,
    bumperHits,
    lastHitBumper,
    multiballFlash,
    scorePauseMs: winnerId ? 0 : scorePauseMs,
    scoreOverlay: winnerId ? null : scoreOverlay,
    lastBanner: winnerId ? `🏆 ${alive[0].nickname} wins Pinball!` : banner,
    winnerId,
    seq: state.seq + 1,
  };
}

export function reducePinball(
  state: PinballState,
  action: PinballAction,
  senderPlayerId: string
): { state: PinballState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepPinball(state, action.dtMs ?? 33.33) };
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, flipperHeld: action.type === 'FLIP_DOWN' } : p
  );
  return { state: stepPinball({ ...state, players }, 33) };
}

export function getPinballBotAction(
  state: PinballState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): PinballAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me || me.lives <= 0) return { type: 'STEP_SIM', dtMs: 50 };
  const acc = difficulty === 'smart' ? 0.9 : difficulty === 'normal' ? 0.72 : 0.45;
  const nearEdge = state.balls.some((b) => {
    if (me.side === 'bottom') return b.y > 220 && b.vy > 0;
    if (me.side === 'top') return b.y < 80 && b.vy < 0;
    if (me.side === 'left') return b.x < 80 && b.vx < 0;
    return b.x > 220 && b.vx > 0;
  });
  if (nearEdge && Math.random() < acc) return { type: 'FLIP_DOWN' };
  if (me.flipperHeld && !nearEdge) return { type: 'FLIP_UP' };
  return { type: 'STEP_SIM', dtMs: 40 };
}

export function projectPinball(state: PinballState) {
  return state;
}
