import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SmileyConfig {
  rounds: 3 | 5;
}

export const DEFAULT_SMILEY_CONFIG: SmileyConfig = { rounds: 3 };

export interface SmileyShuffleState {
  config: SmileyConfig;
  phase: 'show' | 'shuffle' | 'pick' | 'reveal' | 'finished';
  round: number;
  maxRounds: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  cupOrder: Array<string | null>; // owner playerId or null decoy
  swaps: Array<[number, number]>;
  picks: Record<string, number>;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type SmileyAction =
  | { type: 'START_SHUFFLE' }
  | { type: 'START_PICK' }
  | { type: 'PICK'; slot: number }
  | { type: 'NEXT_ROUND' };

function setupRound(
  players: SmileyShuffleState['players'],
  round: number,
  rng: () => number
): { cupOrder: Array<string | null>; swaps: Array<[number, number]> } {
  const numCups = Math.min(8, Math.max(5, players.length + 1 + round));
  const cupOrder: Array<string | null> = Array.from({ length: numCups }, (_, i) =>
    i < players.length ? players[i].id : null
  );
  const swapCounts = [7, 11, 15, 17, 19];
  const swapCount = swapCounts[Math.min(swapCounts.length - 1, round - 1)];
  const swaps: Array<[number, number]> = [];
  for (let i = 0; i < swapCount; i++) {
    const a = Math.floor(rng() * numCups);
    let b = Math.floor(rng() * numCups);
    if (b === a) b = (b + 1) % numCups;
    swaps.push([a, b]);
    const tmp = cupOrder[a];
    cupOrder[a] = cupOrder[b];
    cupOrder[b] = tmp;
  }
  return { cupOrder, swaps };
}

export function createInitialSmileyState(
  roomPlayers: RoomPlayer[],
  rngOrConfig: (() => number) | SmileyConfig = DEFAULT_SMILEY_CONFIG,
  maybeRng?: () => number
): SmileyShuffleState {
  const rng = typeof rngOrConfig === 'function' ? rngOrConfig : maybeRng ?? Math.random;
  const config: SmileyConfig =
    typeof rngOrConfig === 'object' && rngOrConfig?.rounds === 5
      ? { rounds: 5 }
      : { rounds: 3 };
  const players = roomPlayers.slice(0, 4).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  const { cupOrder, swaps } = setupRound(players, 1, rng);
  return {
    config,
    phase: 'show',
    round: 1,
    maxRounds: config.rounds,
    players,
    cupOrder,
    swaps,
    picks: {},
    lastBanner: 'MEMORIZE YOUR SMILEY before the shells flip!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceSmiley(
  state: SmileyShuffleState,
  action: SmileyAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SmileyShuffleState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'START_SHUFFLE') {
    if (state.phase !== 'show') return { state };
    return {
      state: {
        ...state,
        phase: 'shuffle',
        lastBanner: `Shuffling (${state.swaps.length} swaps) — eyes locked!`,
        seq: state.seq + 1,
      },
    };
  }
  if (action.type === 'START_PICK') {
    if (state.phase !== 'shuffle') return { state };
    return {
      state: {
        ...state,
        phase: 'pick',
        lastBanner: 'Tap the shell hiding YOUR smiley colour!',
        seq: state.seq + 1,
      },
    };
  }
  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'reveal') return { state };
    const nextRound = state.round + 1;
    const { cupOrder, swaps } = setupRound(state.players, nextRound, rng);
    return {
      state: {
        ...state,
        phase: 'show',
        round: nextRound,
        cupOrder,
        swaps,
        picks: {},
        lastBanner: `Round ${nextRound} — MEMORIZE YOUR SMILEY!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'pick') return { state, error: 'Wait for shuffling to finish.' };
  if (state.picks[senderPlayerId] !== undefined) return { state, error: 'Already picked.' };
  const picks = { ...state.picks, [senderPlayerId]: action.slot };
  if (!state.players.every((p) => picks[p.id] !== undefined)) {
    return { state: { ...state, picks, seq: state.seq + 1 } };
  }

  const players = state.players.map((p) => ({
    ...p,
    score: p.score + (state.cupOrder[picks[p.id]] === p.id ? 1 : 0),
  }));
  const done = state.round >= state.maxRounds;
  const winnerId = done
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
    : null;
  return {
    state: {
      ...state,
      players,
      picks,
      phase: done ? 'finished' : 'reveal',
      lastBanner: done ? 'Final shells revealed!' : 'Shells flipped — check who tracked accurately!',
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getSmileyBotAction(
  state: SmileyShuffleState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SmileyAction | null {
  if (state.phase === 'show') return { type: 'START_SHUFFLE' };
  if (state.phase === 'shuffle') return { type: 'START_PICK' };
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  if (state.phase === 'pick' && state.picks[botId] === undefined) {
    const slipRate = difficulty === 'smart' ? 0.015 : difficulty === 'normal' ? 0.05 : 0.12;
    const stayProb = Math.pow(1 - slipRate, state.swaps.length);
    const correctSlot = state.cupOrder.indexOf(botId);
    const slot =
      correctSlot >= 0 && Math.random() < stayProb
        ? correctSlot
        : Math.floor(Math.random() * state.cupOrder.length);
    return { type: 'PICK', slot };
  }
  return null;
}

export function projectSmiley(state: SmileyShuffleState) {
  // SECURITY: Completely mask cup owners during shuffle & pick!
  return {
    ...state,
    cupOrder:
      state.phase === 'pick' || state.phase === 'shuffle'
        ? state.cupOrder.map(() => null)
        : state.cupOrder,
  };
}
