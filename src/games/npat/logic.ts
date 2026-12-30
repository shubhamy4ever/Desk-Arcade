import type { RoomPlayer } from '../../types/protocol';

export interface NpatConfig {
  durationSec: 30 | 45 | 60;
  extraCategories: string[];
  rounds: number;
}

export const DEFAULT_NPAT_CONFIG: NpatConfig = {
  durationSec: 30,
  extraCategories: [],
  rounds: 3,
};

const LETTERS = 'ABCDEFGHIJKLMNOPRSTW';

export interface NpatState {
  config: NpatConfig;
  categories: string[];
  phase: 'typing' | 'review' | 'finished';
  round: number;
  usedLetters: string[];
  letter: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  submissions: Record<string, Record<string, string>>;
  rejected: Record<string, string[]>; // key: `${playerId}:${cat}` -> voterIds
  winnerId: string | null;
  seq: number;
}

export type NpatAction =
  | { type: 'SUBMIT'; answers: Record<string, string> }
  | { type: 'TOGGLE_REJECT'; targetPlayerId: string; category: string }
  | { type: 'FINISH_REVIEW' };

function pickLetter(used: string[], rng: () => number): string {
  const pool = LETTERS.split('').filter((l) => !used.includes(l));
  const list = pool.length > 0 ? pool : LETTERS.split('');
  return list[Math.floor(rng() * list.length)];
}

export function createInitialNpatState(
  roomPlayers: RoomPlayer[],
  config: NpatConfig = DEFAULT_NPAT_CONFIG,
  rng: () => number = Math.random
): NpatState {
  const safe: NpatConfig = { ...DEFAULT_NPAT_CONFIG, ...config };
  const extras = (safe.extraCategories || []).filter(Boolean).slice(0, 2);
  const categories = ['Name', 'Place', 'Animal', 'Thing', ...extras];
  const letter = pickLetter([], rng);
  return {
    config: safe,
    categories,
    phase: 'typing',
    round: 1,
    usedLetters: [letter],
    letter,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    submissions: {},
    rejected: {},
    winnerId: null,
    seq: 0,
  };
}

export function reduceNpat(
  state: NpatState,
  action: NpatAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: NpatState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'SUBMIT') {
    if (state.phase !== 'typing') return { state, error: 'Typing round closed.' };
    const clean: Record<string, string> = {};
    for (const cat of state.categories) {
      clean[cat] = String(action.answers[cat] ?? '').trim().slice(0, 28);
    }
    const submissions = { ...state.submissions, [senderPlayerId]: clean };
    const allIn = state.players.every((p) => Boolean(submissions[p.id]));
    return {
      state: {
        ...state,
        submissions,
        phase: allIn ? 'review' : 'typing',
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'TOGGLE_REJECT') {
    if (state.phase !== 'review') return { state, error: 'Not in review phase.' };
    const key = `${action.targetPlayerId}:${action.category}`;
    const prev = state.rejected[key] || [];
    const next = prev.includes(senderPlayerId)
      ? prev.filter((id) => id !== senderPlayerId)
      : [...prev, senderPlayerId];
    return {
      state: { ...state, rejected: { ...state.rejected, [key]: next }, seq: state.seq + 1 },
    };
  }

  // FINISH_REVIEW: score 10 unique, 5 duplicate, 0 blank/wrong-letter/majority-rejected
  if (state.phase !== 'review') return { state, error: 'Not in review phase.' };
  const majority = Math.floor(state.players.length / 2) + 1;
  const delta: Record<string, number> = {};
  state.players.forEach((p) => (delta[p.id] = 0));

  for (const cat of state.categories) {
    const validAnswers: Array<{ pid: string; norm: string }> = [];
    for (const p of state.players) {
      const raw = (state.submissions[p.id]?.[cat] || '').trim();
      const norm = raw.toLowerCase();
      const voters = state.rejected[`${p.id}:${cat}`] || [];
      const isRejected = voters.length >= majority;
      if (norm && norm.startsWith(state.letter.toLowerCase()) && !isRejected) {
        validAnswers.push({ pid: p.id, norm });
      }
    }
    const counts: Record<string, number> = {};
    for (const a of validAnswers) counts[a.norm] = (counts[a.norm] || 0) + 1;
    for (const a of validAnswers) {
      delta[a.pid] += counts[a.norm] === 1 ? 10 : 5;
    }
  }

  const players = state.players.map((p) => ({ ...p, score: p.score + (delta[p.id] || 0) }));
  if (state.round >= state.config.rounds) {
    const winnerId = [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
    return {
      state: { ...state, players, phase: 'finished', winnerId, seq: state.seq + 1 },
    };
  }

  const nextLetter = pickLetter(state.usedLetters, rng);
  return {
    state: {
      ...state,
      players,
      phase: 'typing',
      round: state.round + 1,
      usedLetters: [...state.usedLetters, nextLetter],
      letter: nextLetter,
      submissions: {},
      rejected: {},
      seq: state.seq + 1,
    },
  };
}

export function projectNpat(state: NpatState, playerId: string) {
  // Hide other players' typed answers until review phase!
  return {
    config: state.config,
    categories: state.categories,
    phase: state.phase,
    round: state.round,
    letter: state.letter,
    players: state.players,
    submittedIds: Object.keys(state.submissions),
    myAnswers: state.submissions[playerId] ?? null,
    submissions: state.phase === 'review' ? state.submissions : {},
    rejected: state.rejected,
    winnerId: state.winnerId,
  };
}
