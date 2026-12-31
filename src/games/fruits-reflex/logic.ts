import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

const TWELVE_FRUITS = ['🍎', '🍌', '🍉', '🍇', '🍓', '🍍', '🍊', '🍒', '🥝', '🥭', '🍋', '🥥'];

export interface FruitsReflexState {
  phase: 'memorize' | 'pick' | 'reveal' | 'finished';
  promptIndex: number; // 0..5 (6 prompts)
  plates: string[]; // 12 distinct fruits — masked in projectForPlayer during pick!
  callOrder: string[]; // 6 distinct target fruits
  targetFruit: string;
  targetPlateIndex: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  lockedOut: string[];
  correctOrder: string[];
  revealAtMs: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FruitsAction =
  | { type: 'COVER_PLATES' }
  | { type: 'PICK_PLATE'; index: number }
  | { type: 'NEXT_PROMPT' };

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createInitialFruitsState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): FruitsReflexState {
  const plates = shuffle(TWELVE_FRUITS, rng);
  const callOrder = shuffle(plates, rng).slice(0, 6);
  const targetFruit = callOrder[0];
  return {
    phase: 'memorize',
    promptIndex: 0,
    plates,
    callOrder,
    targetFruit,
    targetPlateIndex: plates.indexOf(targetFruit),
    players: roomPlayers.slice(0, 4).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    lockedOut: [],
    correctOrder: [],
    revealAtMs: Date.now() + 4000,
    lastBanner: 'MEMORIZE all 12 fruit plates before the cloches drop!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceFruits(
  state: FruitsReflexState,
  action: FruitsAction,
  senderPlayerId: string
): { state: FruitsReflexState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'COVER_PLATES') {
    if (state.phase !== 'memorize') return { state };
    return {
      state: {
        ...state,
        phase: 'pick',
        lastBanner: `Find ${state.targetFruit}! First correct = +2, others = +1.`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'NEXT_PROMPT') {
    if (state.phase !== 'reveal') return { state };
    const nextIdx = state.promptIndex + 1;
    if (nextIdx >= state.callOrder.length) {
      const winnerId = [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
      return { state: { ...state, phase: 'finished', winnerId, seq: state.seq + 1 } };
    }
    const targetFruit = state.callOrder[nextIdx];
    return {
      state: {
        ...state,
        phase: 'pick',
        promptIndex: nextIdx,
        targetFruit,
        targetPlateIndex: state.plates.indexOf(targetFruit),
        lockedOut: [],
        correctOrder: [],
        lastBanner: `Prompt ${nextIdx + 1}/6 — Where was ${targetFruit}?`,
        seq: state.seq + 1,
      },
    };
  }

  // PICK_PLATE
  if (state.phase !== 'pick') return { state, error: 'Not picking phase.' };
  if (state.lockedOut.includes(senderPlayerId) || state.correctOrder.includes(senderPlayerId)) {
    return { state, error: 'Already tried this prompt.' };
  }
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };

  const hit = action.index === state.targetPlateIndex;
  const correctOrder = hit ? [...state.correctOrder, senderPlayerId] : state.correctOrder;
  const lockedOut = hit ? state.lockedOut : [...state.lockedOut, senderPlayerId];
  const pts = hit ? (correctOrder.length === 1 ? 2 : 1) : 0;
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, score: p.score + pts } : p
  );
  const allDone = players.every(
    (p) => correctOrder.includes(p.id) || lockedOut.includes(p.id)
  );
  const finished = allDone && state.promptIndex + 1 >= state.callOrder.length;
  const winnerId = finished
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
    : null;

  return {
    state: {
      ...state,
      players,
      correctOrder,
      lockedOut,
      phase: finished ? 'finished' : allDone ? 'reveal' : 'pick',
      lastBanner: hit
        ? `✅ ${me.nickname} found ${state.targetFruit} (+${pts})!`
        : `❌ ${me.nickname} lifted the wrong cloche!`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getFruitsBotAction(
  state: FruitsReflexState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): FruitsAction | null {
  if (state.phase === 'memorize') return { type: 'COVER_PLATES' };
  if (state.phase === 'reveal') return { type: 'NEXT_PROMPT' };
  if (state.phase !== 'pick') return null;
  if (state.correctOrder.includes(botId) || state.lockedOut.includes(botId)) return null;
  const recall = difficulty === 'smart' ? 0.93 : difficulty === 'normal' ? 0.75 : 0.45;
  const index =
    Math.random() < recall ? state.targetPlateIndex : Math.floor(Math.random() * 12);
  return { type: 'PICK_PLATE', index };
}

export function projectFruits(state: FruitsReflexState) {
  // SECURITY: Strip unrevealed fruits while cloches are closed!
  const plates = state.plates.map((fruit, idx) =>
    state.phase === 'memorize' ||
    state.phase === 'finished' ||
    (state.phase === 'reveal' && idx === state.targetPlateIndex)
      ? fruit
      : null
  );
  return {
    phase: state.phase,
    promptIndex: state.promptIndex,
    totalPrompts: state.callOrder.length,
    plates,
    targetFruit: state.targetFruit,
    targetPlateIndex: state.phase === 'pick' ? -1 : state.targetPlateIndex,
    players: state.players,
    lockedOut: state.lockedOut,
    correctOrder: state.correctOrder,
    revealAtMs: state.revealAtMs,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}
