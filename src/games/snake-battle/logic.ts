import type { RoomPlayer } from '../../types/protocol';

export const SNAKE_W = 16;
export const SNAKE_H = 16;

export type SnakeDir = 'up' | 'down' | 'left' | 'right';

export interface SnakeConfig {
  wrapWalls: boolean;
}

export const DEFAULT_SNAKE_CONFIG: SnakeConfig = { wrapWalls: true };

export interface SnakeEntity {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  body: Array<{ x: number; y: number }>;
  dir: SnakeDir;
  alive: boolean;
  score: number;
}

export interface SnakeBattleState {
  config: SnakeConfig;
  snakes: SnakeEntity[];
  food: { x: number; y: number };
  winnerId: string | null;
  seq: number;
}

export type SnakeBattleAction = { type: 'DIR'; dir: SnakeDir } | { type: 'TICK' };

const OPP: Record<SnakeDir, SnakeDir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<SnakeDir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function spawnFood(snakes: SnakeEntity[], rng: () => number): { x: number; y: number } {
  const occupied = new Set(snakes.flatMap((s) => s.body.map((b) => `${b.x},${b.y}`)));
  for (let t = 0; t < 100; t++) {
    const x = Math.floor(rng() * SNAKE_W);
    const y = Math.floor(rng() * SNAKE_H);
    if (!occupied.has(`${x},${y}`)) return { x, y };
  }
  return { x: 8, y: 8 };
}

export function createInitialSnakeState(
  roomPlayers: RoomPlayer[],
  config: SnakeConfig = DEFAULT_SNAKE_CONFIG,
  rng: () => number = Math.random
): SnakeBattleState {
  const starts: Array<{ x: number; y: number; dir: SnakeDir }> = [
    { x: 3, y: 3, dir: 'right' },
    { x: 12, y: 12, dir: 'left' },
    { x: 12, y: 3, dir: 'down' },
    { x: 3, y: 12, dir: 'up' },
    { x: 8, y: 2, dir: 'down' },
    { x: 8, y: 13, dir: 'up' },
  ];
  const snakes: SnakeEntity[] = roomPlayers.slice(0, 6).map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    body: [{ x: starts[i].x, y: starts[i].y }],
    dir: starts[i].dir,
    alive: true,
    score: 0,
  }));
  return {
    config: { ...DEFAULT_SNAKE_CONFIG, ...config },
    snakes,
    food: spawnFood(snakes, rng),
    winnerId: null,
    seq: 0,
  };
}

export function reduceSnakeBattle(
  state: SnakeBattleState,
  action: SnakeBattleAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SnakeBattleState; error?: string } {
  if (state.winnerId) return { state };
  if (action.type === 'DIR') {
    const snakes = state.snakes.map((s) =>
      s.id === senderPlayerId && s.alive && OPP[s.dir] !== action.dir
        ? { ...s, dir: action.dir }
        : s
    );
    return { state: { ...state, snakes, seq: state.seq + 1 } };
  }

  // TICK
  let food = state.food;
  let ateFood = false;
  const snakes = state.snakes.map((s) => ({ ...s, body: s.body.map((b) => ({ ...b })) }));

  for (const s of snakes) {
    if (!s.alive) continue;
    const [dx, dy] = DELTA[s.dir];
    let nx = s.body[0].x + dx;
    let ny = s.body[0].y + dy;
    if (state.config.wrapWalls) {
      nx = (nx + SNAKE_W) % SNAKE_W;
      ny = (ny + SNAKE_H) % SNAKE_H;
    } else if (nx < 0 || nx >= SNAKE_W || ny < 0 || ny >= SNAKE_H) {
      s.alive = false;
      continue;
    }
    const ate = nx === food.x && ny === food.y;
    s.body.unshift({ x: nx, y: ny });
    if (ate) {
      s.score += 1;
      ateFood = true;
    } else {
      s.body.pop();
    }
  }

  // Self/other body collisions
  for (const s of snakes) {
    if (!s.alive) continue;
    const head = s.body[0];
    for (const o of snakes) {
      const start = o.id === s.id ? 1 : 0;
      for (let i = start; i < o.body.length; i++) {
        if (o.body[i].x === head.x && o.body[i].y === head.y) {
          s.alive = false;
        }
      }
    }
  }

  if (ateFood) food = spawnFood(snakes, rng);
  const alive = snakes.filter((s) => s.alive);
  const winnerId = alive.length === 1 ? alive[0].id : alive.length === 0 ? [...snakes].sort((a, b) => b.score - a.score)[0]?.id ?? null : null;

  return { state: { ...state, snakes, food, winnerId, seq: state.seq + 1 } };
}

