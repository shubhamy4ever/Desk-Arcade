import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface GolfHole {
  name: string;
  tee: { x: number; y: number };
  cup: { x: number; y: number };
  wall?: { x: number; y: number; w: number; h: number };
}

export const GOLF_HOLES: GolfHole[] = [
  { name: 'Warmup Green', tee: { x: 60, y: 120 }, cup: { x: 260, y: 120 } },
  { name: 'Center Pillar', tee: { x: 55, y: 180 }, cup: { x: 265, y: 60 }, wall: { x: 145, y: 75, w: 28, h: 95 } },
  { name: 'Bank Shot Alley', tee: { x: 60, y: 60 }, cup: { x: 260, y: 185 }, wall: { x: 120, y: 120, w: 90, h: 20 } },
  { name: 'Dogleg Bend', tee: { x: 55, y: 195 }, cup: { x: 260, y: 55 }, wall: { x: 100, y: 105, w: 120, h: 18 } },
  { name: 'Final Cup', tee: { x: 50, y: 120 }, cup: { x: 270, y: 120 }, wall: { x: 150, y: 40, w: 18, h: 110 } },
];

export interface MiniGolfState {
  holeIndex: number;
  maxHoles: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; x: number; y: number; strokes: number; totalStrokes: number; sunk: boolean }>;
  turnIndex: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type MiniGolfAction = { type: 'PUTT'; angle: number; power: number }; // power 0.2..1.0

export function createInitialMiniGolfState(roomPlayers: RoomPlayer[]): MiniGolfState {
  const hole = GOLF_HOLES[0];
  return {
    holeIndex: 0,
    maxHoles: 3,
    players: roomPlayers.slice(0, 4).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      x: hole.tee.x,
      y: hole.tee.y,
      strokes: 0,
      totalStrokes: 0,
      sunk: false,
    })),
    turnIndex: 0,
    lastBanner: `Hole 1: ${hole.name} — Aim & putt toward the glowing cup!`,
    winnerId: null,
    seq: 0,
  };
}

export function reduceMiniGolf(
  state: MiniGolfState,
  action: MiniGolfAction,
  senderPlayerId: string
): { state: MiniGolfState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const cur = state.players[state.turnIndex];
  if (!cur || cur.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const hole = GOLF_HOLES[state.holeIndex];
  const power = Math.max(0.2, Math.min(1, action.power));
  const distMove = power * 185;
  let nx = cur.x + Math.cos(action.angle) * distMove;
  let ny = cur.y + Math.sin(action.angle) * distMove;

  // Bank off borders
  if (nx < 16) nx = 32 - nx;
  if (nx > 304) nx = 608 - nx;
  if (ny < 16) ny = 32 - ny;
  if (ny > 224) ny = 448 - ny;
  nx = Math.max(16, Math.min(304, nx));
  ny = Math.max(16, Math.min(224, ny));

  // Simple wall deflection
  if (hole.wall) {
    const w = hole.wall;
    if (nx > w.x - 8 && nx < w.x + w.w + 8 && ny > w.y - 8 && ny < w.y + w.h + 8) {
      nx = cur.x + Math.cos(action.angle) * (distMove * 0.35);
      ny = cur.y + Math.sin(action.angle) * (distMove * 0.35);
    }
  }

  const sunk = Math.hypot(nx - hole.cup.x, ny - hole.cup.y) <= 22 || cur.strokes + 1 >= 5;
  let players = state.players.map((p, i) =>
    i === state.turnIndex
      ? {
          ...p,
          x: sunk ? hole.cup.x : nx,
          y: sunk ? hole.cup.y : ny,
          strokes: p.strokes + 1,
          totalStrokes: p.totalStrokes + 1,
          sunk,
        }
      : p
  );

  const allSunk = players.every((p) => p.sunk);
  if (allSunk) {
    if (state.holeIndex + 1 >= state.maxHoles) {
      const winnerId = [...players].sort((a, b) => a.totalStrokes - b.totalStrokes)[0].id;
      return {
        state: {
          ...state,
          players,
          winnerId,
          lastBanner: `🏆 ${players.find((p) => p.id === winnerId)?.nickname} wins Mini Golf!`,
          seq: state.seq + 1,
        },
      };
    }
    const nextHoleIdx = state.holeIndex + 1;
    const nextHole = GOLF_HOLES[nextHoleIdx];
    players = players.map((p) => ({
      ...p,
      x: nextHole.tee.x,
      y: nextHole.tee.y,
      strokes: 0,
      sunk: false,
    }));
    return {
      state: {
        ...state,
        holeIndex: nextHoleIdx,
        players,
        turnIndex: 0,
        lastBanner: `Hole ${nextHoleIdx + 1}: ${nextHole.name}!`,
        seq: state.seq + 1,
      },
    };
  }

  let nextTurn = state.turnIndex;
  for (let i = 1; i <= players.length; i++) {
    const idx = (state.turnIndex + i) % players.length;
    if (!players[idx].sunk) {
      nextTurn = idx;
      break;
    }
  }

  return {
    state: {
      ...state,
      players,
      turnIndex: nextTurn,
      lastBanner: sunk
        ? `⛳ ${cur.nickname} sank it in ${cur.strokes + 1} strokes!`
        : `${cur.nickname} putted (stroke #${cur.strokes + 1})`,
      seq: state.seq + 1,
    },
  };
}

export function getMiniGolfBotAction(
  state: MiniGolfState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): MiniGolfAction | null {
  if (state.winnerId || state.players[state.turnIndex]?.id !== botId) return null;
  const me = state.players[state.turnIndex];
  const cup = GOLF_HOLES[state.holeIndex].cup;
  const ang = Math.atan2(cup.y - me.y, cup.x - me.x);
  const d = Math.hypot(cup.x - me.x, cup.y - me.y);
  const jitter = difficulty === 'smart' ? 0.05 : difficulty === 'normal' ? 0.18 : 0.35;
  return {
    type: 'PUTT',
    angle: ang + (Math.random() - 0.5) * jitter,
    power: Math.max(0.25, Math.min(1, d / 185)),
  };
}

export function projectMiniGolf(state: MiniGolfState) {
  return state;
}

