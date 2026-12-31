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
  /** Exact pre-shuffle starting layout (shown during 'show', stripped during 'shuffle'/'pick'). */
  initialCupOrder: Array<string | null>;
  /** Final post-shuffle layout (stripped during 'show'/'shuffle'/'pick', revealed in 'reveal'/'finished'). */
  cupOrder: Array<string | null>;
  swaps: Array<[number, number]>;
  swapDurationMs: number;
  phaseStartedAt: number;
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

const SWAP_COUNTS = [7, 11, 15, 17, 19];
const SWAP_DURATIONS = [460, 380, 310, 270, 240];

function setupRound(
  players: SmileyShuffleState['players'],
  round: number,
  rng: () => number
): {
  initialCupOrder: Array<string | null>;
  cupOrder: Array<string | null>;
  swaps: Array<[number, number]>;
  swapDurationMs: number;
} {
  const numCups = Math.min(8, Math.max(5, players.length + 1 + round));
  const initialCupOrder: Array<string | null> = Array.from({ length: numCups }, (_, i) =>
    i < players.length ? players[i].id : null
  );
  // Randomize starting slot placement so player smileys aren't always in slots 1..N
  for (let i = initialCupOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [initialCupOrder[i], initialCupOrder[j]] = [initialCupOrder[j], initialCupOrder[i]];
  }

  const cupOrder = [...initialCupOrder];
  const rIdx = Math.min(SWAP_COUNTS.length - 1, Math.max(0, round - 1));
  const swapCount = SWAP_COUNTS[rIdx];
  const swapDurationMs = SWAP_DURATIONS[rIdx];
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
  return { initialCupOrder, cupOrder, swaps, swapDurationMs };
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
  const { initialCupOrder, cupOrder, swaps, swapDurationMs } = setupRound(players, 1, rng);
  return {
    config,
    phase: 'show',
    round: 1,
    maxRounds: config.rounds,
    players,
    initialCupOrder,
    cupOrder,
    swaps,
    swapDurationMs,
    phaseStartedAt: Date.now(),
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

  const now = Date.now();

  if (action.type === 'START_SHUFFLE') {
    if (state.phase !== 'show') return { state };
    return {
      state: {
        ...state,
        phase: 'shuffle',
        phaseStartedAt: now,
        lastBanner: `Watch closely — ${state.swaps.length} swaps!`,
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
        phaseStartedAt: now,
        lastBanner: 'Tap the shell hiding YOUR smiley colour!',
        seq: state.seq + 1,
      },
    };
  }
  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'reveal') return { state };
    const nextRound = state.round + 1;
    const { initialCupOrder, cupOrder, swaps, swapDurationMs } = setupRound(state.players, nextRound, rng);
    return {
      state: {
        ...state,
        phase: 'show',
        round: nextRound,
        initialCupOrder,
        cupOrder,
        swaps,
        swapDurationMs,
        phaseStartedAt: now,
        picks: {},
        lastBanner: `Round ${nextRound} — MEMORIZE YOUR SMILEY!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'pick') return { state, error: 'Wait for shuffling to finish.' };
  if (state.picks[senderPlayerId] !== undefined) return { state, error: 'Already picked.' };
  if (action.slot < 0 || action.slot >= state.cupOrder.length) {
    return { state, error: 'Invalid shell.' };
  }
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
      phaseStartedAt: now,
      lastBanner: done ? 'Final shells revealed!' : 'Shells flipped — check who tracked accurately!',
      winnerId,
      seq: state.seq + 1,
    },
  };
}

/**
 * Bots ONLY pick during 'pick' phase — NEVER skip 'show' or 'shuffle' animations!
 * (Phase pacing is driven strictly by SmileyBoard's animation clock.)
 */
export function getSmileyBotAction(
  state: SmileyShuffleState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SmileyAction | null {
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

/** Fallback auto-advance helper for tests/watchdog only (never called by Host live scheduler). */
export function getSmileyAutoAction(
  state: SmileyShuffleState,
  botId: string
): SmileyAction | null {
  if (state.phase === 'show') return { type: 'START_SHUFFLE' };
  if (state.phase === 'shuffle') return { type: 'START_PICK' };
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  return getSmileyBotAction(state, botId, 'normal');
}

export function projectSmiley(state: SmileyShuffleState): SmileyShuffleState {
  // SECURITY:
  // - 'show': expose ONLY initialCupOrder so players memorize true starting positions; mask final cupOrder.
  // - 'shuffle' & 'pick': completely mask BOTH arrays (client animates swaps identically without knowing owners!).
  // - 'reveal' & 'finished': expose final cupOrder.
  if (state.phase === 'show') {
    return {
      ...state,
      cupOrder: state.cupOrder.map(() => null),
    };
  }
  if (state.phase === 'shuffle' || state.phase === 'pick') {
    return {
      ...state,
      initialCupOrder: state.initialCupOrder.map(() => null),
      cupOrder: state.cupOrder.map(() => null),
    };
  }
  return state;
}
