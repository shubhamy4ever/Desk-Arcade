import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SmileyShuffleState {
  phase: 'show' | 'shuffle' | 'pick' | 'reveal' | 'finished';
  round: number;
  maxRounds: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  // cupOrder[slot] = owner playerId (or null for decoy cup)
  cupOrder: Array<string | null>;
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
  const numCups = Math.max(4, players.length + 1);
  const initial: Array<string | null> = Array.from({ length: numCups }, (_, i) =>
    i < players.length ? players[i].id : null
  );
  const cupOrder = [...initial];
  const swapCount = 4 + round * 2;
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
  rng: () => number = Math.random
): SmileyShuffleState {
  const players = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  const { cupOrder, swaps } = setupRound(players, 1, rng);
  return {
    phase: 'show',
    round: 1,
    maxRounds: 5,
    players,
    cupOrder,
    swaps,
    picks: {},
    lastBanner: 'Memorize your smiley slot before the cups shuffle!',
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
        lastBanner: 'Shuffling... keep your eyes locked!',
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
        lastBanner: 'Tap the cup hiding YOUR smiley colour!',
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
        lastBanner: `Round ${nextRound} — Watch closely!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'pick') return { state, error: 'Wait for cups to stop shuffling.' };
  if (state.picks[senderPlayerId] !== undefined) return { state, error: 'Already picked.' };
  const picks = { ...state.picks, [senderPlayerId]: action.slot };
  if (!state.players.every((p) => picks[p.id] !== undefined)) {
    return { state: { ...state, picks, seq: state.seq + 1 } };
  }

  const players = state.players.map((p) => {
    const pickedSlot = picks[p.id];
    const hit = state.cupOrder[pickedSlot] === p.id;
    return { ...p, score: p.score + (hit ? 1 : 0) };
  });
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
      lastBanner: done ? 'Final cups revealed!' : 'Round revealed — check who kept track!',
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
    const correctSlot = state.cupOrder.indexOf(botId);
    const acc = difficulty === 'smart' ? 0.85 : difficulty === 'normal' ? 0.58 : 0.3;
    const slot =
      correctSlot >= 0 && Math.random() < acc
        ? correctSlot
        : Math.floor(Math.random() * state.cupOrder.length);
    return { type: 'PICK', slot };
  }
  return null;
}

export function projectSmiley(state: SmileyShuffleState) {
  return {
    ...state,
    cupOrder:
      state.phase === 'pick' || state.phase === 'shuffle'
        ? state.cupOrder.map(() => null)
        : state.cupOrder,
  };
}

