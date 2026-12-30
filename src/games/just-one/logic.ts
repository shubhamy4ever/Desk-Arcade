import { ONE_WORD_POOL } from '../../data/party-packs/partyPacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface JustOneState {
  phase: 'clues' | 'guess' | 'finished';
  round: number;
  maxRounds: number;
  deck: string[];
  secretWord: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string }>;
  guesserIndex: number;
  clues: Record<string, string>;
  survivingClues: string[];
  coopScore: number;
  winnerId: string | null;
  seq: number;
}

export type JustOneAction =
  | { type: 'SUBMIT_CLUE'; word: string }
  | { type: 'GUESS'; word: string }
  | { type: 'SKIP' };

export function createInitialJustOneState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): JustOneState {
  const deck = shuffleCards(ONE_WORD_POOL, rng);
  return {
    phase: 'clues',
    round: 1,
    maxRounds: 10,
    deck,
    secretWord: deck.pop()!,
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji })),
    guesserIndex: 0,
    clues: {},
    survivingClues: [],
    coopScore: 0,
    winnerId: null,
    seq: 0,
  };
}

export function reduceJustOne(state: JustOneState, action: JustOneAction, senderPlayerId: string): { state: JustOneState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const guesser = state.players[state.guesserIndex];

  if (action.type === 'SUBMIT_CLUE') {
    if (state.phase !== 'clues') return { state, error: 'Clue phase closed.' };
    if (senderPlayerId === guesser.id) return { state, error: 'Guesser sits out!' };
    const word = action.word.trim().split(/\s+/)[0]?.slice(0, 20) || '';
    if (!word) return { state, error: 'Enter 1 word.' };
    const clues = { ...state.clues, [senderPlayerId]: word };
    const needed = state.players.filter((p) => p.id !== guesser.id);
    if (!needed.every((p) => Boolean(clues[p.id]))) {
      return { state: { ...state, clues, seq: state.seq + 1 } };
    }
    // Auto-cancel normalized duplicates & exact secret matches
    const counts: Record<string, number> = {};
    const secretNorm = state.secretWord.toLowerCase();
    for (const c of Object.values(clues)) {
      const n = c.toLowerCase();
      counts[n] = (counts[n] || 0) + 1;
    }
    const survivingClues = Object.values(clues).filter(
      (c) => counts[c.toLowerCase()] === 1 && c.toLowerCase() !== secretNorm
    );
    return { state: { ...state, clues, survivingClues, phase: 'guess', seq: state.seq + 1 } };
  }

  if (state.phase !== 'guess') return { state, error: 'Wait for clues.' };
  if (senderPlayerId !== guesser.id) return { state, error: 'Only the Guesser submits.' };

  const hit = action.type === 'GUESS' && action.word.trim().toLowerCase() === state.secretWord.toLowerCase();
  const coopScore = state.coopScore + (hit ? 1 : 0);
  if (state.round >= state.maxRounds) {
    return { state: { ...state, coopScore, phase: 'finished', winnerId: state.players[0].id, seq: state.seq + 1 } };
  }
  const deck = state.deck.length > 0 ? [...state.deck] : shuffleCards(ONE_WORD_POOL);
  return {
    state: {
      ...state,
      coopScore,
      round: state.round + 1,
      deck,
      secretWord: deck.pop()!,
      guesserIndex: (state.guesserIndex + 1) % state.players.length,
      clues: {},
      survivingClues: [],
      phase: 'clues',
      seq: state.seq + 1,
    },
  };
}

export function projectJustOne(state: JustOneState, playerId: string) {
  const guesser = state.players[state.guesserIndex];
  const isGuesser = guesser.id === playerId;
  return {
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    guesserId: guesser.id,
    isGuesser,
    secretWord: isGuesser && state.phase !== 'finished' ? null : state.secretWord,
    submittedIds: Object.keys(state.clues),
    survivingClues: state.phase === 'guess' ? state.survivingClues : [],
    coopScore: state.coopScore,
    players: state.players,
    winnerId: state.winnerId,
  };
}

