import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface PinballBumper {
  x: number;
  y: number;
  r: number;
  pts: number;
}

export interface PinballState {
  ball: { x: number; y: number; vx: number; vy: number };
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; score: number; flipperActiveUntil: number; side: 'bottom' | 'top' | 'left' | 'right' }>;
  bumpers: PinballBumper[];
  lastHitBumper: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PinballAction =
  | { type: 'FLIP' }
  | { type: 'STEP_SIM' };

const SIZE = 300;

export function createInitialPinballState(roomPlayers: RoomPlayer[]): PinballState {
  const sides: Array<'bottom' | 'top' | 'left' | 'right'> = ['bottom', 'top', 'left', 'right'];
  return {
    ball: { x: 150, y: 150, vx: 5.5, vy: 6.2 },
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      lives: 3,
      score: 0,
      flipperActiveUntil: 0,
      side: sides[i % 4],
    })),
    bumpers: [
      { x: 150, y: 150, r: 22, pts: 10 },
      { x: 92, y: 105, r: 16, pts: 5 },
      { x: 208, y: 105, r: 16, pts: 5 },
      { x: 92, y: 195, r: 16, pts: 5 },
      { x: 208, y: 195, r: 16, pts: 5 },
    ],
    lastHitBumper: -1,
    lastBanner: 'Tap FLIP to slam the neon pinball past rivals’ goals!',
    winnerId: null,
    seq: 0,
  };
}

function stepPinball(state: PinballState): PinballState {
  const now = Date.now();
  const ball = { ...state.ball };
  const players = state.players.map((p) => ({ ...p }));
  let lastHitBumper = -1;
  let banner = state.lastBanner;

  ball.x += ball.vx;
  ball.y += ball.vy;

  // Bumper bounces
  state.bumpers.forEach((b, idx) => {
    const dx = ball.x - b.x;
    const dy = ball.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < b.r + 10) {
      const nx = dx / d;
      const ny = dy / d;
      const spd = Math.min(13, Math.max(7.5, Math.hypot(ball.vx, ball.vy) * 1.05));
      ball.vx = nx * spd;
      ball.vy = ny * spd;
      ball.x = b.x + nx * (b.r + 11);
      ball.y = b.y + ny * (b.r + 11);
      lastHitBumper = idx;
    }
  });

  // Edge goal check
  const checkEdge = (side: 'bottom' | 'top' | 'left' | 'right') => {
    const owner = players.find((p) => p.side === side && p.lives > 0);
    if (!owner) {
      // Closed wall bounce
      if (side === 'left') { ball.x = 12; ball.vx = Math.abs(ball.vx); }
      if (side === 'right') { ball.x = SIZE - 12; ball.vx = -Math.abs(ball.vx); }
      if (side === 'top') { ball.y = 12; ball.vy = Math.abs(ball.vy); }
      if (side === 'bottom') { ball.y = SIZE - 12; ball.vy = -Math.abs(ball.vy); }
      return;
    }
    if (now <= owner.flipperActiveUntil) {
      // Deflected!
      owner.score += 1;
      banner = `🔥 ${owner.nickname} deflected with the flipper (+1)!`;
      if (side === 'left') { ball.x = 24; ball.vx = Math.abs(ball.vx) + 1.5; }
      if (side === 'right') { ball.x = SIZE - 24; ball.vx = -(Math.abs(ball.vx) + 1.5); }
      if (side === 'top') { ball.y = 24; ball.vy = Math.abs(ball.vy) + 1.5; }
      if (side === 'bottom') { ball.y = SIZE - 24; ball.vy = -(Math.abs(ball.vy) + 1.5); }
    } else {
      owner.lives -= 1;
      banner = `💥 Ball slipped past ${owner.nickname}! (${owner.lives} lives left)`;
      ball.x = 150; ball.y = 150;
      ball.vx = (Math.random() < 0.5 ? -1 : 1) * 5.8;
      ball.vy = (Math.random() < 0.5 ? -1 : 1) * 6.0;
    }
  };

  if (ball.x < 10) checkEdge('left');
  else if (ball.x > SIZE - 10) checkEdge('right');
  else if (ball.y < 10) checkEdge('top');
  else if (ball.y > SIZE - 10) checkEdge('bottom');

  const alive = players.filter((p) => p.lives > 0);
  const scorer = players.find((p) => p.score >= 5);
  const winnerId = scorer?.id ?? (alive.length === 1 && players.length > 1 ? alive[0].id : null);

  return {
    ...state,
    ball,
    players,
    lastHitBumper,
    lastBanner: winnerId
      ? `🏆 ${players.find((p) => p.id === winnerId)?.nickname} wins Pinball!`
      : banner,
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
  if (action.type === 'STEP_SIM') return { state: stepPinball(state) };
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, flipperActiveUntil: Date.now() + 900 } : p
  );
  return { state: stepPinball({ ...state, players }) };
}

export function getPinballBotAction(
  state: PinballState,
  _botId: string,
  difficulty: BotDifficulty = 'normal'
): PinballAction | null {
  if (state.winnerId) return null;
  const flipChance = difficulty === 'smart' ? 0.9 : difficulty === 'normal' ? 0.65 : 0.4;
  return Math.random() < flipChance ? { type: 'FLIP' } : { type: 'STEP_SIM' };
}

export function projectPinball(state: PinballState) {
  return state;
}

