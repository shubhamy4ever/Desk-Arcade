import { DRAW_WORD_PACKS } from '../../data/words/wordPacks';
import type { RoomPlayer } from '../../types/protocol';

export interface DrawStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
}

export interface DrawGuessState {
  phase: 'drawing' | 'finished';
  round: number;
  maxRounds: number;
  drawerIndex: number;
  secretWord: string;
  packName: string;
  strokes: DrawStroke[];
  guesses: Array<{ playerId: string; text: string; correct: boolean }>;
  guessedIds: string[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  winnerId: string | null;
  seq: number;
}

export type DrawGuessAction =
  | { type: 'STROKE'; stroke: DrawStroke }
  | { type: 'CLEAR' }
  | { type: 'GUESS'; text: string }
  | { type: 'NEXT_ROUND' };

function pickWord(packName: string, rng: () => number): string {
  const list = DRAW_WORD_PACKS[packName] || DRAW_WORD_PACKS.Everyday;
  return list[Math.floor(rng() * list.length)];
}

export function createInitialDrawState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): DrawGuessState {
  const packName = 'Everyday';
  return {
    phase: 'drawing',
    round: 1,
    maxRounds: Math.max(3, roomPlayers.length),
    drawerIndex: 0,
    secretWord: pickWord(packName, rng),
    packName,
    strokes: [],
    guesses: [],
    guessedIds: [],
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji, score: 0 })),
    winnerId: null,
    seq: 0,
  };
}

export function reduceDrawGuess(
  state: DrawGuessState,
  action: DrawGuessAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: DrawGuessState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const drawer = state.players[state.drawerIndex];

  if (action.type === 'STROKE') {
    if (drawer?.id !== senderPlayerId) return { state, error: 'Only the drawer can draw.' };
    return { state: { ...state, strokes: [...state.strokes.slice(-80), action.stroke], seq: state.seq + 1 } };
  }
  if (action.type === 'CLEAR') {
    if (drawer?.id !== senderPlayerId) return { state, error: 'Only the drawer can clear.' };
    return { state: { ...state, strokes: [], seq: state.seq + 1 } };
  }
  if (action.type === 'NEXT_ROUND') {
    if (state.round >= state.maxRounds) {
      const winnerId = [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
      return { state: { ...state, phase: 'finished', winnerId, seq: state.seq + 1 } };
    }
    return {
      state: {
        ...state,
        round: state.round + 1,
        drawerIndex: (state.drawerIndex + 1) % state.players.length,
        secretWord: pickWord(state.packName, rng),
        strokes: [],
        guesses: [],
        guessedIds: [],
        seq: state.seq + 1,
      },
    };
  }

  // GUESS
  if (drawer?.id === senderPlayerId) return { state, error: 'Drawer cannot guess.' };
  if (state.guessedIds.includes(senderPlayerId)) return { state, error: 'Already guessed correctly!' };
  const clean = action.text.trim().slice(0, 40);
  if (!clean) return { state };
  const correct = clean.toLowerCase() === state.secretWord.toLowerCase();
  const players = state.players.map((p) => {
    if (!correct) return p;
    if (p.id === senderPlayerId) return { ...p, score: p.score + 100 };
    if (p.id === drawer?.id) return { ...p, score: p.score + 40 };
    return p;
  });
  return {
    state: {
      ...state,
      players,
      guesses: [...state.guesses.slice(-15), { playerId: senderPlayerId, text: correct ? '★★★' : clean, correct }],
      guessedIds: correct ? [...state.guessedIds, senderPlayerId] : state.guessedIds,
      seq: state.seq + 1,
    },
  };
}

export function projectDrawGuess(state: DrawGuessState, playerId: string) {
  const drawer = state.players[state.drawerIndex];
  const isDrawer = drawer?.id === playerId;
  return {
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    drawerId: drawer?.id ?? '',
    secretWord: isDrawer || state.phase === 'finished' ? state.secretWord : state.secretWord.replace(/[a-z]/gi, '_'),
    isDrawer,
    strokes: state.strokes,
    guesses: state.guesses,
    players: state.players,
    guessedIds: state.guessedIds,
    winnerId: state.winnerId,
  };
}

