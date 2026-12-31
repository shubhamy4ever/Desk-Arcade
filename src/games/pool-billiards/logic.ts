import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type PoolTableSize = 'auto' | 'standard' | 'large';

export interface PoolConfig {
  mode: 'color-pool' | '8-ball-7';
  tableSize?: PoolTableSize;
}

export const DEFAULT_POOL_CONFIG: PoolConfig = { mode: 'color-pool', tableSize: 'auto' };

export interface PoolBall {
  id: number; // 0 = cue
  ownerId: string | null; // playerId in color-pool mode
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  potted: boolean;
}

export interface PoolState {
  config: PoolConfig;
  tableW: number;
  tableH: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; potted: number; targetCount: number }>;
  balls: PoolBall[];
  turnIndex: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PoolAction = { type: 'SHOOT'; angle: number; power: number };

const W = 320;
const H = 200;
function makePoolPockets(w: number, h: number) {
  return [
    { x: 16, y: 16 }, { x: w / 2, y: 12 }, { x: w - 16, y: 16 },
    { x: 16, y: h - 16 }, { x: w / 2, y: h - 12 }, { x: w - 16, y: h - 16 },
  ];
}

export function createInitialPoolState(
  roomPlayers: RoomPlayer[],
  config: Partial<PoolConfig> = DEFAULT_POOL_CONFIG
): PoolState {
  const tableSize: PoolTableSize =
    config?.tableSize === 'standard' || config?.tableSize === 'large' ? config.tableSize : 'auto';
  const safe: PoolConfig = {
    mode: config?.mode === '8-ball-7' ? '8-ball-7' : 'color-pool',
    tableSize,
  };
  const list = roomPlayers.slice(0, 4);
  const useLarge = tableSize === 'large' || (tableSize === 'auto' && list.length >= 3);
  const tableW = useLarge ? 420 : W;
  const tableH = useLarge ? 260 : H;
  const sx = tableW / W;
  const sy = tableH / H;
  const players = list.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    potted: 0,
    targetCount: safe.mode === '8-ball-7' ? 3 : 3,
  }));

  const balls: PoolBall[] = [{ id: 0, ownerId: null, color: '#F8FAFC', x: Math.round(74 * sx), y: tableH / 2, vx: 0, vy: 0, potted: false }];
  let ballId = 1;
  if (safe.mode === '8-ball-7') {
    const pal = ['#FACC15', '#3B82F6', '#EF4444', '#A855F7', '#F97316', '#22C55E', '#EC4899'];
    for (let i = 0; i < 7; i++) {
      const col = i < 1 ? 0 : i < 3 ? 1 : i < 6 ? 2 : 3;
      const row = i === 0 ? 0 : i < 3 ? i - 1.5 : i < 6 ? i - 4 : 0;
      balls.push({
        id: i === 3 ? 8 : ballId++,
        ownerId: null,
        color: i === 3 ? '#0F172A' : pal[i],
        x: Math.round(210 * sx) + col * 20,
        y: tableH / 2 + row * 21,
        vx: 0,
        vy: 0,
        potted: false,
      });
    }
  } else {
    const total = players.length * 3;
    for (let i = 0; i < total; i++) {
      const owner = players[i % players.length];
      const col = Math.floor(i / 3);
      const row = i % 3;
      balls.push({
        id: ballId++,
        ownerId: owner.id,
        color: owner.color,
        x: Math.round(196 * sx) + col * 22,
        y: Math.round(78 * sy) + row * 22,
        vx: 0,
        vy: 0,
        potted: false,
      });
    }
  }

  return {
    config: safe,
    tableW,
    tableH,
    players,
    balls,
    turnIndex: 0,
    lastBanner:
      safe.mode === 'color-pool'
        ? 'Colour Pool! Pocket all 3 of YOUR colour balls to win!'
        : '8-Ball Rack! Pocket coloured balls, then sink the 8-ball!',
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
  cue.vx = Math.cos(action.angle) * (power * 460);
  cue.vy = Math.sin(action.angle) * (power * 460);

  let ownPotted = false;
  let scratched = false;
  let earlyEight = false;
  let won = false;

  // Deterministic sub-stepped elastic ball physics settling
  const tw = state.tableW || W;
  const th = state.tableH || H;
  const pockets = makePoolPockets(tw, th);
  const subDt = 0.016;
  for (let step = 0; step < 90; step++) {
    let anyMoving = false;
    for (const b of balls) {
      if (b.potted) continue;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.vx *= 0.965;
      b.vy *= 0.965;
      if (Math.hypot(b.vx, b.vy) < 4) { b.vx = 0; b.vy = 0; }
      else anyMoving = true;

      if (b.x < 18) { b.x = 18; b.vx = Math.abs(b.vx) * 0.85; }
      if (b.x > tw - 18) { b.x = tw - 18; b.vx = -Math.abs(b.vx) * 0.85; }
      if (b.y < 18) { b.y = 18; b.vy = Math.abs(b.vy) * 0.85; }
      if (b.y > th - 18) { b.y = th - 18; b.vy = -Math.abs(b.vy) * 0.85; }

      if (pockets.some((pk) => Math.hypot(b.x - pk.x, b.y - pk.y) < 18)) {
        if (b.id === 0) {
          scratched = true;
          b.x = Math.round(74 * (tw / W)); b.y = th / 2; b.vx = 0; b.vy = 0;
        } else {
          b.potted = true; b.vx = 0; b.vy = 0;
          if (state.config.mode === 'color-pool') {
            if (b.ownerId === me.id) ownPotted = true;
            const owner = players.find((pl) => pl.id === b.ownerId);
            if (owner) owner.potted += 1;
          } else if (b.id === 8) {
            const left = balls.filter((ob) => ob.id !== 0 && ob.id !== 8 && !ob.potted);
            if (left.length === 0) won = true;
            else earlyEight = true;
          } else {
            ownPotted = true;
            me.potted += 1;
          }
        }
      }
    }
    // Pairwise elastic collisions
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        if (a.potted || b.potted) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0 && d < 19) {
          const nx = dx / d;
          const ny = dy / d;
          const ov = (19 - d) * 0.5;
          a.x -= nx * ov; a.y -= ny * ov;
          b.x += nx * ov; b.y += ny * ov;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            a.vx += nx * vn; a.vy += ny * vn;
            b.vx -= nx * vn; b.vy -= ny * vn;
          }
        }
      }
    }
    if (!anyMoving) break;
  }

  let winnerId: string | null = null;
  if (state.config.mode === 'color-pool') {
    winnerId = players.find((p) => p.potted >= p.targetCount)?.id ?? null;
  } else if (won) {
    winnerId = me.id;
  } else if (earlyEight) {
    winnerId = players.find((p) => p.id !== me.id)?.id ?? me.id;
  }

  const keepTurn = !scratched && ownPotted && !winnerId;
  const nextTurn = keepTurn ? state.turnIndex : (state.turnIndex + 1) % players.length;

  return {
    state: {
      ...state,
      balls,
      players,
      turnIndex: winnerId ? state.turnIndex : nextTurn,
      lastBanner: winnerId
        ? `🏆 ${players.find((p) => p.id === winnerId)?.nickname} wins Pool!`
        : scratched
          ? `😬 Scratch! Cue ball respawned — ${players[nextTurn].nickname}'s turn.`
          : ownPotted
            ? `✨ Nice pot by ${me.nickname}! Extra turn!`
            : `${players[nextTurn].nickname}'s turn!`,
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
  const mine = state.balls.filter(
    (b) => b.id !== 0 && !b.potted && (state.config.mode === '8-ball-7' ? b.id !== 8 : b.ownerId === botId)
  );
  const target = mine[0] || state.balls.find((b) => b.id !== 0 && !b.potted) || cue;
  const ang = Math.atan2(target.y - cue.y, target.x - cue.x);
  const degNoise = difficulty === 'smart' ? 0.8 : difficulty === 'normal' ? 2.5 : 6;
  const radNoise = ((Math.random() - 0.5) * 2 * degNoise * Math.PI) / 180;
  return { type: 'SHOOT', angle: ang + radNoise, power: 0.9 };
}

export function projectPool(state: PoolState) {
  return state;
}
