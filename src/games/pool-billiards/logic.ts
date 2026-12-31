import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface PoolConfig {
  rackSize: 7 | 15;
}

export const DEFAULT_POOL_CONFIG: PoolConfig = { rackSize: 7 };

export interface PoolBall {
  id: number; // 0 = cue, 8 = eight-ball, odd/even = solids/stripes
  x: number;
  y: number;
  color: string;
  potted: boolean;
}

export interface PoolState {
  config: PoolConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; potted: number }>;
  balls: PoolBall[];
  turnIndex: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PoolAction = { type: 'SHOOT'; angle: number; power: number };

const POCKETS = [
  { x: 16, y: 16 },
  { x: 160, y: 12 },
  { x: 304, y: 16 },
  { x: 16, y: 184 },
  { x: 160, y: 188 },
  { x: 304, y: 184 },
];

export function createInitialPoolState(
  roomPlayers: RoomPlayer[],
  config: PoolConfig = DEFAULT_POOL_CONFIG
): PoolState {
  const safe = { ...DEFAULT_POOL_CONFIG, ...config };
  const rackCount = safe.rackSize === 15 ? 15 : 7;
  const palette = ['#FACC15', '#3B82F6', '#EF4444', '#A855F7', '#F97316', '#22C55E', '#EC4899'];
  const balls: PoolBall[] = [{ id: 0, x: 75, y: 100, color: '#F8FAFC', potted: false }];
  let n = 1;
  const rows = rackCount === 15 ? 5 : 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= r; c++) {
      if (balls.length > rackCount) break;
      const isEight = balls.length === Math.ceil(rackCount / 2);
      balls.push({
        id: isEight ? 8 : n++,
        x: 215 + r * 20,
        y: 100 + (c - r / 2) * 21,
        color: isEight ? '#0F172A' : palette[(balls.length - 1) % palette.length],
        potted: false,
      });
    }
  }
  return {
    config: safe,
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
      potted: 0,
    })),
    balls,
    turnIndex: 0,
    lastBanner: `Quick ${rackCount}-Ball Rack — Aim the cue ball & sink coloured balls before the 8-ball!`,
    winnerId: null,
    seq: 0,
  };
}

export function reducePool(
  state: PoolState,
  action: PoolAction,
  senderPlayerId: string
): { state: PoolState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const cur = state.players[state.turnIndex];
  if (!cur || cur.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const balls = state.balls.map((b) => ({ ...b }));
  const players = state.players.map((p) => ({ ...p }));
  const me = players[state.turnIndex];
  const cue = balls.find((b) => b.id === 0)!;
  const power = Math.max(0.25, Math.min(1, action.power));
  const dx = Math.cos(action.angle);
  const dy = Math.sin(action.angle);

  // Move cue ball along aim line & detect first impacted object ball
  let hitBall: PoolBall | null = null;
  for (let step = 12; step <= 210 * power; step += 12) {
    const cx = cue.x + dx * step;
    const cy = cue.y + dy * step;
    const found = balls.find((b) => b.id !== 0 && !b.potted && Math.hypot(b.x - cx, b.y - cy) < 22);
    if (found) {
      hitBall = found;
      cue.x = Math.max(24, Math.min(296, cx - dx * 16));
      cue.y = Math.max(24, Math.min(176, cy - dy * 16));
      break;
    }
  }
  if (!hitBall) {
    cue.x = Math.max(24, Math.min(296, cue.x + dx * 120 * power));
    cue.y = Math.max(24, Math.min(176, cue.y + dy * 120 * power));
    return {
      state: {
        ...state,
        balls,
        players,
        turnIndex: (state.turnIndex + 1) % players.length,
        lastBanner: `${me.nickname} missed the rack.`,
        seq: state.seq + 1,
      },
    };
  }

  // Push object ball along impulse
  hitBall.x = Math.max(16, Math.min(304, hitBall.x + dx * 95 * power));
  hitBall.y = Math.max(16, Math.min(184, hitBall.y + dy * 95 * power));
  const nearPocket = POCKETS.some((pk) => Math.hypot(hitBall!.x - pk.x, hitBall!.y - pk.y) < 34);
  let winnerId: string | null = null;
  let banner = `${me.nickname} struck ball #${hitBall.id}!`;

  if (nearPocket) {
    hitBall.potted = true;
    const remainingObjects = balls.filter((b) => b.id !== 0 && b.id !== 8 && !b.potted);
    if (hitBall.id === 8) {
      if (remainingObjects.length === 0) {
        winnerId = me.id;
        banner = `🎱 ${me.nickname} sank the 8-ball legally — VICTORY!`;
      } else {
        const opp = players.find((p) => p.id !== me.id) ?? me;
        winnerId = opp.id;
        banner = `💥 Early 8-ball scratch by ${me.nickname}! ${opp.nickname} wins!`;
      }
    } else {
      me.potted += 1;
      banner = `✨ ${me.nickname} pocketed ball #${hitBall.id}! Extra turn!`;
      if (remainingObjects.length === 0) {
        // Leave 8-ball clearly lined up
        const eight = balls.find((b) => b.id === 8);
        if (eight && eight.potted) winnerId = me.id;
      }
    }
  }

  return {
    state: {
      ...state,
      balls,
      players,
      turnIndex: winnerId || nearPocket ? state.turnIndex : (state.turnIndex + 1) % players.length,
      lastBanner: banner,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getPoolBotAction(
  state: PoolState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): PoolAction | null {
  if (state.winnerId || state.players[state.turnIndex]?.id !== botId) return null;
  const cue = state.balls.find((b) => b.id === 0)!;
  const objs = state.balls.filter((b) => b.id !== 0 && b.id !== 8 && !b.potted);
  const target = objs[0] || state.balls.find((b) => b.id === 8 && !b.potted) || cue;
  const ang = Math.atan2(target.y - cue.y, target.x - cue.x);
  const jitter = difficulty === 'smart' ? 0.04 : difficulty === 'normal' ? 0.14 : 0.3;
  return { type: 'SHOOT', angle: ang + (Math.random() - 0.5) * jitter, power: 0.9 };
}

export function projectPool(state: PoolState) {
  return state;
}
