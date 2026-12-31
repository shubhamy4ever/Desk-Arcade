import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SquaresConfig {
  rounds: 5 | 7;
}

export const DEFAULT_SQUARES_CONFIG: SquaresConfig = { rounds: 5 };

export interface SquaresBoardLayout {
  splitX: number; // 0.34..0.66
  splitYLeft: number;
  splitYRight: number;
  areas: [number, number, number, number]; // percentages summing to 100
  largestIndex: number;
}

export interface SquaresAreaState {
  config: SquaresConfig;
  phase: 'guessing' | 'reveal' | 'finished';
  round: number;
  layout: SquaresBoardLayout;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  lockedOut: string[];
  correctOrder: string[];
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type SquaresAreaAction =
  | { type: 'PICK'; index: number }
  | { type: 'NEXT_ROUND' };

function makeLayout(rng: () => number): SquaresBoardLayout {
  let sx = 0.42 + rng() * 0.16;
  let yl = 0.40 + rng() * 0.2;
  let yr = 0.40 + rng() * 0.2;
  // Nudge so there is always a clear unique winner (>= 1.5% difference)
  const raw = [sx * yl, (1 - sx) * yr, sx * (1 - yl), (1 - sx) * (1 - yr)];
  const maxVal = Math.max(...raw);
  if (raw.filter((v) => Math.abs(v - maxVal) < 0.014).length > 1) {
    sx = 0.57;
    yl = 0.58;
    yr = 0.43;
  }
  const finalRaw = [sx * yl, (1 - sx) * yr, sx * (1 - yl), (1 - sx) * (1 - yr)];
  const areas: [number, number, number, number] = [
    Math.round(finalRaw[0] * 1000) / 10,
    Math.round(finalRaw[1] * 1000) / 10,
    Math.round(finalRaw[2] * 1000) / 10,
    Math.round(finalRaw[3] * 1000) / 10,
  ];
  let best = 0;
  for (let i = 1; i < 4; i++) {
    if (areas[i] > areas[best]) best = i;
  }
  return { splitX: sx, splitYLeft: yl, splitYRight: yr, areas, largestIndex: best };
}

export function createInitialSquaresState(
  roomPlayers: RoomPlayer[],
  config: SquaresConfig = DEFAULT_SQUARES_CONFIG,
  rng: () => number = Math.random
): SquaresAreaState {
  const safe = { ...DEFAULT_SQUARES_CONFIG, ...config };
  return {
    config: safe,
    phase: 'guessing',
    round: 1,
    layout: makeLayout(rng),
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    lockedOut: [],
    correctOrder: [],
    lastBanner: 'Tap the colour region with the LARGEST true area!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceSquaresArea(
  state: SquaresAreaState,
  action: SquaresAreaAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SquaresAreaState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'reveal') return { state, error: 'Round not over.' };
    return {
      state: {
        ...state,
        phase: 'guessing',
        round: state.round + 1,
        layout: makeLayout(rng),
        lockedOut: [],
        correctOrder: [],
        lastBanner: `Round ${state.round + 1} — Spot the biggest region!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'guessing') return { state, error: 'Waiting for next round.' };
  if (state.lockedOut.includes(senderPlayerId) || state.correctOrder.includes(senderPlayerId)) {
    return { state, error: 'Already answered this round.' };
  }
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };

  const isCorrect = action.index === state.layout.largestIndex;
  const correctOrder = isCorrect ? [...state.correctOrder, senderPlayerId] : state.correctOrder;
  const lockedOut = isCorrect ? state.lockedOut : [...state.lockedOut, senderPlayerId];
  const pts = isCorrect ? Math.max(1, 4 - correctOrder.length) : 0; // +3, +2, +1
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, score: p.score + pts } : p
  );

  const allDone = players.every(
    (p) => correctOrder.includes(p.id) || lockedOut.includes(p.id)
  );
  const finished = allDone && state.round >= state.config.rounds;
  const winnerId = finished
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
    : null;

  return {
    state: {
      ...state,
      players,
      correctOrder,
      lockedOut,
      phase: finished ? 'finished' : allDone ? 'reveal' : 'guessing',
      lastBanner: isCorrect
        ? `✅ ${me.nickname} got it (+${pts})!`
        : `❌ ${me.nickname} picked wrong (locked for this round).`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getSquaresBotAction(
  state: SquaresAreaState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SquaresAreaAction | null {
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  if (state.phase !== 'guessing') return null;
  if (state.correctOrder.includes(botId) || state.lockedOut.includes(botId)) return null;
  const accuracy = difficulty === 'smart' ? 0.85 : difficulty === 'normal' ? 0.6 : 0.35;
  const pick =
    Math.random() < accuracy
      ? state.layout.largestIndex
      : Math.floor(Math.random() * 4);
  return { type: 'PICK', index: pick };
}

export function projectSquaresArea(state: SquaresAreaState) {
  return {
    ...state,
    layout: {
      ...state.layout,
      areas: state.phase === 'guessing' ? null : state.layout.areas,
    },
  };
}
