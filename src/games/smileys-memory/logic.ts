import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type SmileySpeed = 'normal' | 'turbo' | 'insane';

export interface SmileyConfig {
  rounds: 3 | 5;
  speed: SmileySpeed;
  extraShells: boolean;
}

export const DEFAULT_SMILEY_CONFIG: SmileyConfig = {
  rounds: 3,
  speed: 'normal',
  extraShells: false,
};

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
  /** Escalating swap waves — Round 3+ runs 2 simultaneous disjoint pairs spinning together! */
  swapWaves: Array<Array<[number, number]>>;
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

// Escalating wave count & base speed per round (R1->R5 gets MUCH faster & adds double swaps!)
const WAVE_COUNTS = [7, 11, 15, 19, 23];
const BASE_DURATIONS = [410, 300, 225, 175, 138];
const SPEED_MULT: Record<SmileySpeed, number> = {
  normal: 1.0,
  turbo: 0.78,
  insane: 0.58,
};

function setupRound(
  players: SmileyShuffleState['players'],
  round: number,
  config: SmileyConfig,
  rng: () => number
): {
  initialCupOrder: Array<string | null>;
  cupOrder: Array<string | null>;
  swaps: Array<[number, number]>;
  swapWaves: Array<Array<[number, number]>>;
  swapDurationMs: number;
} {
  // Grow total shells dramatically as rounds escalate (up to 10 shells!)
  const extra = config.extraShells ? 2 : 0;
  const numCups = Math.min(10, Math.max(5, players.length + 1 + round + extra));
  const initialCupOrder: Array<string | null> = Array.from({ length: numCups }, (_, i) =>
    i < players.length ? players[i].id : null
  );
  for (let i = initialCupOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [initialCupOrder[i], initialCupOrder[j]] = [initialCupOrder[j], initialCupOrder[i]];
  }

  const cupOrder = [...initialCupOrder];
  const rIdx = Math.min(WAVE_COUNTS.length - 1, Math.max(0, round - 1));
  const waveCount = WAVE_COUNTS[rIdx];
  const swapDurationMs = Math.max(
    95,
    Math.round(BASE_DURATIONS[rIdx] * (SPEED_MULT[config.speed] ?? 1))
  );

  const swaps: Array<[number, number]> = [];
  const swapWaves: Array<Array<[number, number]>> = [];
  for (let w = 0; w < waveCount; w++) {
    // Round 2 has occasional double swaps; Round 3+ runs 2 disjoint pairs spinning simultaneously!
    const wantPairs =
      round >= 4 && numCups >= 6
        ? 2
        : round >= 3 && numCups >= 4 && rng() < 0.75
          ? 2
          : round === 2 && numCups >= 4 && rng() < 0.35
            ? 2
            : 1;
    const used = new Set<number>();
    const wave: Array<[number, number]> = [];
    for (let k = 0; k < wantPairs; k++) {
      const avail = Array.from({ length: numCups }, (_, i) => i).filter((i) => !used.has(i));
      if (avail.length < 2) break;
      const ai = Math.floor(rng() * avail.length);
      const a = avail.splice(ai, 1)[0];
      const bi = Math.floor(rng() * avail.length);
      const b = avail[bi];
      used.add(a);
      used.add(b);
      wave.push([a, b]);
      swaps.push([a, b]);
      const tmp = cupOrder[a];
      cupOrder[a] = cupOrder[b];
      cupOrder[b] = tmp;
    }
    swapWaves.push(wave);
  }
  return { initialCupOrder, cupOrder, swaps, swapWaves, swapDurationMs };
}

export function createInitialSmileyState(
  roomPlayers: RoomPlayer[],
  rngOrConfig: (() => number) | Partial<SmileyConfig> = DEFAULT_SMILEY_CONFIG,
  maybeRng?: () => number
): SmileyShuffleState {
  const rng = typeof rngOrConfig === 'function' ? rngOrConfig : maybeRng ?? Math.random;
  const raw = typeof rngOrConfig === 'object' ? rngOrConfig : undefined;
  const config: SmileyConfig = {
    rounds: raw?.rounds === 5 ? 5 : 3,
    speed: raw?.speed === 'turbo' || raw?.speed === 'insane' ? raw.speed : 'normal',
    extraShells: Boolean(raw?.extraShells),
  };
  const players = roomPlayers.slice(0, 4).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  const { initialCupOrder, cupOrder, swaps, swapWaves, swapDurationMs } = setupRound(
    players,
    1,
    config,
    rng
  );
  return {
    config,
    phase: 'show',
    round: 1,
    maxRounds: config.rounds,
    players,
    initialCupOrder,
    cupOrder,
    swaps,
    swapWaves,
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
    const doubleCount = state.swapWaves.filter((w) => w.length > 1).length;
    return {
      state: {
        ...state,
        phase: 'shuffle',
        phaseStartedAt: now,
        lastBanner:
          doubleCount > 0
            ? `${state.swapWaves.length} FAST waves (${doubleCount}× DOUBLE spin)!`
            : `Watch closely — ${state.swaps.length} swaps!`,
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
    const { initialCupOrder, cupOrder, swaps, swapWaves, swapDurationMs } = setupRound(
      state.players,
      nextRound,
      state.config,
      rng
    );
    return {
      state: {
        ...state,
        phase: 'show',
        round: nextRound,
        initialCupOrder,
        cupOrder,
        swaps,
        swapWaves,
        swapDurationMs,
        phaseStartedAt: now,
        picks: {},
        lastBanner: `Round ${nextRound} — ${cupOrder.length} shells! FASTER!`,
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
      lastBanner: done ? 'Final shells revealed!' : 'Shells flipped — next round spins FASTER!',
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
