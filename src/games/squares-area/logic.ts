import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SquaresConfig {
  rounds: 5 | 7;
}

export const DEFAULT_SQUARES_CONFIG: SquaresConfig = { rounds: 5 };

export interface Point2D {
  x: number;
  y: number;
}

export interface SquaresBoardLayout {
  polygons: Point2D[][]; // 4 non-overlapping polygons filling [0..400, 0..400]
  centroids: Point2D[];
  areas: [number, number, number, number]; // true percentages summing to 100
  largestIndex: number;
}

export interface SquaresAreaState {
  config: SquaresConfig;
  phase: 'guessing' | 'reveal' | 'finished';
  round: number;
  deadlineAt: number;
  layout: SquaresBoardLayout;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  picks: Record<string, number>; // secret until reveal!
  pickOrder: string[];
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type SquaresAreaAction =
  | { type: 'PICK'; index: number }
  | { type: 'TIMEOUT_REVEAL' }
  | { type: 'NEXT_ROUND' };

const BOARD = 400;

/** Exact geometric polygon area via Shoelace formula. */
export function polygonArea(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function polygonCentroid(pts: Point2D[]): Point2D {
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  return { x: cx / pts.length, y: cy / pts.length };
}

/**
 * Generates 4 deceptive, non-overlapping polygons filling 100% of [0..400, 0..400]
 * using varied optical-illusion cut families (skewed star quads, diagonal strips,
 * and asymmetric 5-vertex shapes), strictly calibrated to a razor-thin 1.2%..3.8%
 * margin between largest and 2nd-largest so eyeballing is genuinely tough!
 */
export function makeCalibratedLayout(rng: () => number): SquaresBoardLayout {
  const total = BOARD * BOARD;
  for (let attempt = 0; attempt < 220; attempt++) {
    const family = Math.floor(rng() * 3);
    let polygons: Point2D[][];

    if (family === 0) {
      // Family A: Skewed Star-Hub Quads (sharp diagonal shear -> strong illusion)
      const cX = Math.round(BOARD * (0.28 + rng() * 0.44));
      const cY = Math.round(BOARD * (0.28 + rng() * 0.44));
      const tX = Math.round(BOARD * (0.2 + rng() * 0.6));
      const bX = Math.round(BOARD * (0.2 + rng() * 0.6));
      const lY = Math.round(BOARD * (0.2 + rng() * 0.6));
      const rY = Math.round(BOARD * (0.2 + rng() * 0.6));
      polygons = [
        [{ x: 0, y: 0 }, { x: tX, y: 0 }, { x: cX, y: cY }, { x: 0, y: lY }],
        [{ x: tX, y: 0 }, { x: BOARD, y: 0 }, { x: BOARD, y: rY }, { x: cX, y: cY }],
        [{ x: 0, y: lY }, { x: cX, y: cY }, { x: bX, y: BOARD }, { x: 0, y: BOARD }],
        [{ x: cX, y: cY }, { x: BOARD, y: rY }, { x: BOARD, y: BOARD }, { x: bX, y: BOARD }],
      ];
    } else if (family === 1) {
      // Family B: Angled Vertical + Offset Horizontal Slices (wide vs tall illusion)
      const topSplit = Math.round(BOARD * (0.34 + rng() * 0.32));
      const midSplit = Math.round(BOARD * (0.34 + rng() * 0.32));
      const botSplit = Math.round(BOARD * (0.34 + rng() * 0.32));
      const leftY = Math.round(BOARD * (0.3 + rng() * 0.4));
      const rightY = Math.round(BOARD * (0.3 + rng() * 0.4));
      polygons = [
        [{ x: 0, y: 0 }, { x: topSplit, y: 0 }, { x: midSplit, y: leftY }, { x: 0, y: leftY }],
        [{ x: topSplit, y: 0 }, { x: BOARD, y: 0 }, { x: BOARD, y: rightY }, { x: midSplit, y: leftY }],
        [{ x: 0, y: leftY }, { x: midSplit, y: leftY }, { x: botSplit, y: BOARD }, { x: 0, y: BOARD }],
        [{ x: midSplit, y: leftY }, { x: BOARD, y: rightY }, { x: BOARD, y: BOARD }, { x: botSplit, y: BOARD }],
      ];
    } else {
      // Family C: Asymmetric Guillotine Strips with Slanted Interior Cuts (4 tricky trapezoids)
      const x1 = Math.round(BOARD * (0.2 + rng() * 0.14));
      const x2 = Math.round(BOARD * (0.44 + rng() * 0.14));
      const x3 = Math.round(BOARD * (0.68 + rng() * 0.14));
      const bx1 = Math.round(BOARD * (0.18 + rng() * 0.18));
      const bx2 = Math.round(BOARD * (0.42 + rng() * 0.18));
      const bx3 = Math.round(BOARD * (0.66 + rng() * 0.18));
      if (!(bx1 < bx2 - 40 && bx2 < bx3 - 40 && x1 < x2 - 40 && x2 < x3 - 40)) continue;
      polygons = [
        [{ x: 0, y: 0 }, { x: x1, y: 0 }, { x: bx1, y: BOARD }, { x: 0, y: BOARD }],
        [{ x: x1, y: 0 }, { x: x2, y: 0 }, { x: bx2, y: BOARD }, { x: bx1, y: BOARD }],
        [{ x: x2, y: 0 }, { x: x3, y: 0 }, { x: bx3, y: BOARD }, { x: bx2, y: BOARD }],
        [{ x: x3, y: 0 }, { x: BOARD, y: 0 }, { x: BOARD, y: BOARD }, { x: bx3, y: BOARD }],
      ];
    }

    const pct = polygons.map((poly) => (polygonArea(poly) / total) * 100);
    const sumPct = pct.reduce((a, b) => a + b, 0);
    if (Math.abs(sumPct - 100) > 0.25) continue;
    const sorted = [...pct].sort((a, b) => b - a);
    const diff = sorted[0] - sorted[1];
    if (diff >= 1.2 && diff <= 3.8 && sorted[3] >= 16) {
      const areas: [number, number, number, number] = [
        Math.round(pct[0] * 10) / 10,
        Math.round(pct[1] * 10) / 10,
        Math.round(pct[2] * 10) / 10,
        Math.round(pct[3] * 10) / 10,
      ];
      let largestIndex = 0;
      for (let i = 1; i < 4; i++) {
        if (areas[i] > areas[largestIndex]) largestIndex = i;
      }
      return {
        polygons,
        centroids: polygons.map(polygonCentroid),
        areas,
        largestIndex,
      };
    }
  }

  // Deterministic guaranteed-tight fallback: [27.5%, 25.5%, 23.9%, 23.1%] -> exact 2.0% razor margin!
  const polygons: Point2D[][] = [
    [{ x: 0, y: 0 }, { x: 220, y: 0 }, { x: 196, y: 220 }, { x: 0, y: 202 }],
    [{ x: 220, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 206 }, { x: 196, y: 220 }],
    [{ x: 0, y: 202 }, { x: 196, y: 220 }, { x: 210, y: 400 }, { x: 0, y: 400 }],
    [{ x: 196, y: 220 }, { x: 400, y: 206 }, { x: 400, y: 400 }, { x: 210, y: 400 }],
  ];
  const pct = polygons.map((poly) => Math.round((polygonArea(poly) / total) * 1000) / 10) as [
    number,
    number,
    number,
    number,
  ];
  let largestIndex = 0;
  for (let i = 1; i < 4; i++) {
    if (pct[i] > pct[largestIndex]) largestIndex = i;
  }
  return {
    polygons,
    centroids: polygons.map(polygonCentroid),
    areas: pct,
    largestIndex,
  };
}

function finalizeReveal(state: SquaresAreaState, picks: Record<string, number>, pickOrder: string[]): SquaresAreaState {
  const correctInOrder = pickOrder.filter((id) => picks[id] === state.layout.largestIndex);
  const fastestCorrectId = correctInOrder[0] ?? null;

  const players = state.players.map((p) => {
    if (picks[p.id] !== state.layout.largestIndex) return p;
    const pts = p.id === fastestCorrectId ? 2 : 1;
    return { ...p, score: p.score + pts };
  });

  const finished = state.round >= state.config.rounds;
  const winnerId = finished
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null
    : null;
  const largestNames = ['Red', 'Blue', 'Green', 'Yellow'];
  return {
    ...state,
    players,
    picks,
    pickOrder,
    phase: finished ? 'finished' : 'reveal',
    lastBanner: `Largest was ${largestNames[state.layout.largestIndex]} (${state.layout.areas[state.layout.largestIndex].toFixed(1)}%)!`,
    winnerId,
    seq: state.seq + 1,
  };
}

export function createInitialSquaresState(
  roomPlayers: RoomPlayer[],
  config: SquaresConfig = DEFAULT_SQUARES_CONFIG,
  rng: () => number = Math.random
): SquaresAreaState {
  const safe: SquaresConfig = { rounds: config?.rounds === 7 ? 7 : 5 };
  return {
    config: safe,
    phase: 'guessing',
    round: 1,
    deadlineAt: Date.now() + 6000,
    layout: makeCalibratedLayout(rng),
    players: roomPlayers.slice(0, 8).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    picks: {},
    pickOrder: [],
    lastBanner: 'Which coloured shape has the LARGEST true area?',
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
    if (state.phase !== 'reveal') return { state, error: 'Not in reveal phase.' };
    return {
      state: {
        ...state,
        phase: 'guessing',
        round: state.round + 1,
        deadlineAt: Date.now() + 6000,
        layout: makeCalibratedLayout(rng),
        picks: {},
        pickOrder: [],
        lastBanner: `Round ${state.round + 1} — Pick the largest region!`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'TIMEOUT_REVEAL') {
    if (state.phase !== 'guessing') return { state };
    return { state: finalizeReveal(state, state.picks, state.pickOrder) };
  }

  if (state.phase !== 'guessing') return { state, error: 'Wait for next round.' };
  if (state.picks[senderPlayerId] !== undefined) return { state, error: 'Already picked.' };
  if (action.index < 0 || action.index > 3) return { state, error: 'Invalid region.' };

  const picks = { ...state.picks, [senderPlayerId]: action.index };
  const pickOrder = [...state.pickOrder, senderPlayerId];
  if (state.players.every((p) => picks[p.id] !== undefined)) {
    return { state: finalizeReveal(state, picks, pickOrder) };
  }
  return { state: { ...state, picks, pickOrder, seq: state.seq + 1 } };
}

export function getSquaresBotAction(
  state: SquaresAreaState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SquaresAreaAction | null {
  if (state.phase === 'reveal') return { type: 'NEXT_ROUND' };
  if (state.phase !== 'guessing' || state.picks[botId] !== undefined) return null;
  const sigma = difficulty === 'smart' ? 1.1 : difficulty === 'normal' ? 2.6 : 5.5;
  let best = 0;
  let bestEst = -999;
  for (let i = 0; i < 4; i++) {
    const est = state.layout.areas[i] + (Math.random() - 0.5) * 2 * sigma;
    if (est > bestEst) {
      bestEst = est;
      best = i;
    }
  }
  return { type: 'PICK', index: best };
}

export function projectSquaresArea(state: SquaresAreaState, playerId: string) {
  return {
    config: state.config,
    phase: state.phase,
    round: state.round,
    deadlineAt: state.deadlineAt,
    layout: {
      polygons: state.layout.polygons,
      centroids: state.layout.centroids,
      areas: state.phase === 'guessing' ? null : state.layout.areas,
      largestIndex: state.phase === 'guessing' ? -1 : state.layout.largestIndex,
    },
    players: state.players,
    pickedIds: Object.keys(state.picks),
    myPick: state.picks[playerId] ?? null,
    // SECURITY: Hide opponent picks during guessing phase!
    picks: state.phase === 'guessing' ? {} : state.picks,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}
