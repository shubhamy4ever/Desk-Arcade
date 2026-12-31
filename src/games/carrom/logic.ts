import Matter from 'matter-js';
import type { RoomPlayer } from '../../types/protocol';

export type CarromBoardSize = 'auto' | 'standard' | 'large';

export interface CarromConfig {
  boardSize?: CarromBoardSize;
}

export const DEFAULT_CARROM_CONFIG: CarromConfig = { boardSize: 'auto' };

export const CARROM_SIZE = 360;
const POCKET_R = 20;
const COIN_R = 11;
const STRIKER_R = 14;

export function makeCarromPockets(size: number): Array<[number, number]> {
  return [
    [22, 22],
    [size - 22, 22],
    [22, size - 22],
    [size - 22, size - 22],
  ];
}

export const POCKETS: Array<[number, number]> = makeCarromPockets(CARROM_SIZE);

export interface CarromCoin {
  id: string;
  kind: 'white' | 'black' | 'queen';
  x: number;
  y: number;
  pocketed: boolean;
}

export interface CarromKeyframe {
  striker: { x: number; y: number; visible: boolean };
  coins: Record<string, { x: number; y: number; pocketed: boolean }>;
}

export interface CarromState {
  config?: CarromConfig;
  boardPx: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; score: number }>;
  coins: CarromCoin[];
  currentTurnIndex: number;
  strikerX: number; // 70..290 along active baseline
  queenPocketedByTeam: 0 | 1 | null;
  queenCovered: boolean;
  lastFrames: CarromKeyframe[];
  lastShotSeq: number;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type CarromAction =
  | { type: 'SLIDE_STRIKER'; x: number }
  | { type: 'SHOOT'; dx: number; dy: number };

function spawnInitialCoins(boardPx: number): CarromCoin[] {
  const cx = boardPx / 2;
  const cy = boardPx / 2;
  const coins: CarromCoin[] = [{ id: 'q', kind: 'queen', x: cx, y: cy, pocketed: false }];
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    coins.push({
      id: `w${i}`,
      kind: i % 2 === 0 ? 'white' : 'black',
      x: cx + Math.cos(ang) * 25,
      y: cy + Math.sin(ang) * 25,
      pocketed: false,
    });
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3 + Math.PI / 6;
    coins.push({
      id: `b${i}`,
      kind: i % 2 === 0 ? 'black' : 'white',
      x: cx + Math.cos(ang) * 48,
      y: cy + Math.sin(ang) * 48,
      pocketed: false,
    });
  }
  return coins;
}

export function createInitialCarromState(
  roomPlayers: RoomPlayer[],
  config: Partial<CarromConfig> = DEFAULT_CARROM_CONFIG
): CarromState {
  const boardSize: CarromBoardSize =
    config?.boardSize === 'standard' || config?.boardSize === 'large' ? config.boardSize : 'auto';
  const count = roomPlayers.length >= 4 ? 4 : 2;
  const useLarge = boardSize === 'large' || (boardSize === 'auto' && count >= 4);
  const boardPx = useLarge ? 460 : CARROM_SIZE;
  return {
    config: { boardSize },
    boardPx,
    players: roomPlayers.slice(0, count).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
      score: 0,
    })),
    coins: spawnInitialCoins(boardPx),
    currentTurnIndex: 0,
    strikerX: boardPx / 2,
    queenPocketedByTeam: null,
    queenCovered: false,
    lastFrames: [],
    lastShotSeq: 0,
    lastBanner: 'Slide striker & aim for the pockets!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceCarrom(
  state: CarromState,
  action: CarromAction,
  senderPlayerId: string
): { state: CarromState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const boardPx = state.boardPx || CARROM_SIZE;
  const pockets = makeCarromPockets(boardPx);

  if (action.type === 'SLIDE_STRIKER') {
    const x = Math.max(70, Math.min(boardPx - 70, action.x));
    return { state: { ...state, strikerX: x, seq: state.seq + 1 } };
  }

  const mag = Math.hypot(action.dx, action.dy);
  if (mag < 0.02) return { state, error: 'Aim with more power.' };
  const clamped = Math.min(1, mag);
  const nx = (action.dx / mag) * clamped;
  const ny = (action.dy / mag) * clamped;

  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } });
  const wallT = 18;
  Matter.Composite.add(engine.world, [
    Matter.Bodies.rectangle(boardPx / 2, -wallT / 2 + 12, boardPx, wallT, { isStatic: true, restitution: 0.85 }),
    Matter.Bodies.rectangle(boardPx / 2, boardPx + wallT / 2 - 12, boardPx, wallT, { isStatic: true, restitution: 0.85 }),
    Matter.Bodies.rectangle(-wallT / 2 + 12, boardPx / 2, wallT, boardPx, { isStatic: true, restitution: 0.85 }),
    Matter.Bodies.rectangle(boardPx + wallT / 2 - 12, boardPx / 2, wallT, boardPx, { isStatic: true, restitution: 0.85 }),
  ]);

  const activeCoins = state.coins.filter((c) => !c.pocketed);
  const coinBodies = activeCoins.map((c) => {
    const b = Matter.Bodies.circle(c.x, c.y, COIN_R, {
      restitution: 0.86,
      frictionAir: 0.04,
      mass: 1,
    });
    Matter.Composite.add(engine.world, b);
    return { coin: c, body: b };
  });

  const baselineY = active.team === 0 ? boardPx - 56 : 56;
  const striker = Matter.Bodies.circle(state.strikerX, baselineY, STRIKER_R, {
    restitution: 0.88,
    frictionAir: 0.036,
    mass: 2.2,
  });
  Matter.Composite.add(engine.world, striker);
  Matter.Body.setVelocity(striker, { x: nx * (boardPx > CARROM_SIZE ? 26 : 22) * clamped, y: ny * (boardPx > CARROM_SIZE ? 26 : 22) * clamped });

  const pocketedIds = new Set<string>();
  let strikerFoul = false;

  const snapFrame = (): CarromKeyframe => {
    const coinsSnap: Record<string, { x: number; y: number; pocketed: boolean }> = {};
    for (const { coin, body } of coinBodies) {
      coinsSnap[coin.id] = {
        x: Math.round(body.position.x * 10) / 10,
        y: Math.round(body.position.y * 10) / 10,
        pocketed: pocketedIds.has(coin.id),
      };
    }
    return {
      striker: {
        x: Math.round(striker.position.x * 10) / 10,
        y: Math.round(striker.position.y * 10) / 10,
        visible: !strikerFoul,
      },
      coins: coinsSnap,
    };
  };

  const lastFrames: CarromKeyframe[] = [snapFrame()];

  for (let t = 0; t < 220; t++) {
    Matter.Engine.update(engine, 1000 / 60);
    for (const { coin, body } of coinBodies) {
      if (pocketedIds.has(coin.id)) continue;
      if (pockets.some(([px, py]) => Math.hypot(body.position.x - px, body.position.y - py) <= POCKET_R)) {
        pocketedIds.add(coin.id);
        Matter.Composite.remove(engine.world, body);
      }
    }
    if (
      !strikerFoul &&
      pockets.some(([px, py]) => Math.hypot(striker.position.x - px, striker.position.y - py) <= POCKET_R)
    ) {
      strikerFoul = true;
    }
    if (t % 2 === 1) {
      lastFrames.push(snapFrame());
    }
    const maxV = Math.max(
      Math.hypot(striker.velocity.x, striker.velocity.y),
      ...coinBodies.filter((x) => !pocketedIds.has(x.coin.id)).map((x) => Math.hypot(x.body.velocity.x, x.body.velocity.y))
    );
    if (maxV < 0.12 && t > 10) {
      lastFrames.push(snapFrame());
      break;
    }
  }

  let scored = 0;
  let queenPocketedByTeam = state.queenPocketedByTeam;
  let queenCovered = state.queenCovered;
  const posMap = new Map(coinBodies.map((x) => [x.coin.id, x.body.position]));
  const coins = state.coins.map((c) => {
    if (c.pocketed) return c;
    if (pocketedIds.has(c.id)) {
      if (c.kind === 'queen') {
        queenPocketedByTeam = active.team;
      } else {
        scored += c.kind === 'white' ? 2 : 1;
        if (queenPocketedByTeam === active.team && !queenCovered) {
          queenCovered = true;
          scored += 3;
        }
      }
      return { ...c, pocketed: true };
    }
    const p = posMap.get(c.id);
    return p ? { ...c, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 } : c;
  });

  const players = state.players.map((p, i) => {
    if (i !== pIdx) return p;
    const penalty = strikerFoul ? -1 : 0;
    return { ...p, score: Math.max(0, p.score + scored + penalty) };
  });

  const allDone = coins.every((c) => c.pocketed);
  const winnerId = allDone ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null : null;
  const extraTurn = scored > 0 && !strikerFoul;

  const nextSeq = state.seq + 1;
  return {
    state: {
      ...state,
      players,
      coins,
      queenPocketedByTeam,
      queenCovered,
      currentTurnIndex: winnerId || extraTurn ? pIdx : (pIdx + 1) % players.length,
      lastFrames,
      lastShotSeq: nextSeq,
      lastBanner: strikerFoul
        ? `${active.nickname} fouled the striker (−1 pt)!`
        : scored > 0
          ? `${active.nickname} scored +${scored} pts! (Extra turn)`
          : `${active.nickname} shot — next turn.`,
      winnerId,
      seq: nextSeq,
    },
  };
}
