import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type FishKind = 'goldfish' | 'koi' | 'puffer';

export interface FishItem {
  id: number;
  kind: FishKind;
  angle: number; // 0..2PI
  speed: number;
}

export interface GrabFishState {
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number; laneAngle: number; stunnedUntil: number }>;
  fish: FishItem[];
  nextFishId: number;
  targetScore: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type GrabFishAction =
  | { type: 'SNATCH'; fishId?: number }
  | { type: 'TICK_POND' };

function makeFish(id: number, rng: () => number): FishItem {
  const r = rng();
  const kind: FishKind = r < 0.56 ? 'goldfish' : r < 0.8 ? 'koi' : 'puffer';
  return {
    id,
    kind,
    angle: rng() * Math.PI * 2,
    speed: (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.55),
  };
}

export function createInitialGrabFishState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): GrabFishState {
  const count = roomPlayers.length;
  return {
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      laneAngle: (i / count) * Math.PI * 2,
      stunnedUntil: 0,
    })),
    fish: [makeFish(1, rng), makeFish(2, rng), makeFish(3, rng), makeFish(4, rng)],
    nextFishId: 5,
    targetScore: 7,
    lastBanner: 'Snatch Goldfish (+1) & Koi (+2) — dodge spiky Pufferfish (−1)!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceGrabFish(
  state: GrabFishState,
  action: GrabFishAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: GrabFishState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_POND') {
    const fish = state.fish.map((f) => ({
      ...f,
      angle: ((f.angle + f.speed * 0.35) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2),
    }));
    return { state: { ...state, fish, seq: state.seq + 1 } };
  }

  const now = Date.now();
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };
  if (now < me.stunnedUntil) return { state, error: 'Stunned by Pufferfish!' };

  // Find target fish (explicit ID if close or nearest fish)
  const target =
    (action.fishId !== undefined ? state.fish.find((f) => f.id === action.fishId) : undefined) ||
    state.fish[0];
  if (!target) return { state };

  const delta = target.kind === 'goldfish' ? 1 : target.kind === 'koi' ? 2 : -1;
  const players = state.players.map((p) =>
    p.id === senderPlayerId
      ? {
          ...p,
          score: Math.max(0, p.score + delta),
          stunnedUntil: target.kind === 'puffer' ? now + 1800 : p.stunnedUntil,
        }
      : p
  );
  const updated = players.find((p) => p.id === senderPlayerId)!;
  const fish = state.fish.map((f) =>
    f.id === target.id ? makeFish(state.nextFishId, rng) : f
  );
  const won = updated.score >= state.targetScore;
  const banner =
    target.kind === 'koi'
      ? `✨ ${me.nickname} caught a Golden Koi (+2)!`
      : target.kind === 'goldfish'
        ? `🐟 ${me.nickname} grabbed a Goldfish (+1)!`
        : `🐡 OUCH! ${me.nickname} grabbed a Pufferfish (−1, stunned)!`;

  return {
    state: {
      ...state,
      players,
      fish,
      nextFishId: state.nextFishId + 1,
      lastBanner: won ? `🏆 ${updated.nickname} wins the pond catch!` : banner,
      winnerId: won ? updated.id : null,
      seq: state.seq + 1,
    },
  };
}

export function getGrabFishBotAction(
  state: GrabFishState,
  _botId: string,
  difficulty: BotDifficulty = 'normal'
): GrabFishAction | null {
  if (state.winnerId) return null;
  const good = state.fish.filter((f) => f.kind !== 'puffer');
  const pool =
    difficulty === 'smart' && good.length > 0
      ? good
      : difficulty === 'normal' && good.length > 0 && Math.random() < 0.78
        ? good
        : state.fish;
  if (pool.length === 0) return null;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return { type: 'SNATCH', fishId: pick.id };
}

export function projectGrabFish(state: GrabFishState) {
  return state;
}
