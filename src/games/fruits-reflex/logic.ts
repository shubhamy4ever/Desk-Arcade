import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

const FRUITS = ['🍎', '🍌', '🍇', '🍉', '🍓', '🍍'];

export interface FruitItem {
  id: number;
  emoji: string;
  isBomb: boolean;
}

export interface FruitsReflexState {
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  targetFruit: string;
  board: FruitItem[];
  nextId: number;
  targetScore: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FruitsAction = { type: 'GRAB'; itemId: number };

function makeBoard(target: string, startId: number, rng: () => number): { board: FruitItem[]; nextId: number } {
  const board: FruitItem[] = [];
  let id = startId;
  const targetSlot = Math.floor(rng() * 6);
  for (let i = 0; i < 6; i++) {
    if (i === targetSlot) {
      board.push({ id: id++, emoji: target, isBomb: false });
    } else if (rng() < 0.24) {
      board.push({ id: id++, emoji: '💣', isBomb: true });
    } else {
      board.push({ id: id++, emoji: FRUITS[Math.floor(rng() * FRUITS.length)], isBomb: false });
    }
  }
  return { board, nextId: id };
}

export function createInitialFruitsState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): FruitsReflexState {
  const targetFruit = FRUITS[Math.floor(rng() * FRUITS.length)];
  const { board, nextId } = makeBoard(targetFruit, 1, rng);
  return {
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    targetFruit,
    board,
    nextId,
    targetScore: 10,
    lastBanner: `Grab ${targetFruit} fast — dodge 💣 bombs!`,
    winnerId: null,
    seq: 0,
  };
}

export function reduceFruits(
  state: FruitsReflexState,
  action: FruitsAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: FruitsReflexState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const item = state.board.find((b) => b.id === action.itemId);
  if (!item) return { state, error: 'Already snatched!' };
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };

  const delta = item.isBomb ? -2 : item.emoji === state.targetFruit ? 2 : 1;
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, score: Math.max(0, p.score + delta) } : p
  );
  const updated = players.find((p) => p.id === senderPlayerId)!;
  const nextTarget = FRUITS[Math.floor(rng() * FRUITS.length)];
  const { board, nextId } = makeBoard(nextTarget, state.nextId, rng);
  const won = updated.score >= state.targetScore;
  const banner = item.isBomb
    ? `💥 BOOM! ${me.nickname} hit a bomb (−2)!`
    : item.emoji === state.targetFruit
      ? `✨ ${me.nickname} sliced target ${item.emoji} (+2)!`
      : `🍉 ${me.nickname} grabbed ${item.emoji} (+1)!`;

  return {
    state: {
      ...state,
      players,
      targetFruit: nextTarget,
      board,
      nextId,
      lastBanner: won ? `🏆 ${updated.nickname} is the Fruit Dash champ!` : banner,
      winnerId: won ? updated.id : null,
      seq: state.seq + 1,
    },
  };
}

export function getFruitsBotAction(
  state: FruitsReflexState,
  _botId: string,
  difficulty: BotDifficulty = 'normal'
): FruitsAction | null {
  if (state.winnerId) return null;
  const exact = state.board.find((b) => b.emoji === state.targetFruit);
  const safe = state.board.filter((b) => !b.isBomb);
  if (difficulty === 'smart' && exact) return { type: 'GRAB', itemId: exact.id };
  const pool = safe.length > 0 && Math.random() < 0.85 ? safe : state.board;
  return pool.length > 0 ? { type: 'GRAB', itemId: pool[Math.floor(Math.random() * pool.length)].id } : null;
}

export function projectFruits(state: FruitsReflexState) {
  return state;
}

