import { ONE_WORD_POOL } from '../../data/party-packs/partyPacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface PasswordState {
  round: number;
  pointsAvailable: number;
  secretWord: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1 }>;
  activeTeam: 0 | 1;
  phase: 'clue' | 'guess' | 'finished';
  lastClue: string | null;
  scores: [number, number];
  winnerId: string | null;
  seq: number;
}

export type PasswordAction = { type: 'CLUE'; word: string } | { type: 'GUESS'; word: string };

export function createInitialPasswordState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): PasswordState {
  const deck = shuffleCards(ONE_WORD_POOL, rng);
  return {
    round: 1,
    pointsAvailable: 10,
    secretWord: deck[0],
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
    })),
    activeTeam: 0,
    phase: 'clue',
    lastClue: null,
    scores: [0, 0],
    winnerId: null,
    seq: 0,
  };
}

export function reducePassword(state: PasswordState, action: PasswordAction, senderPlayerId: string): { state: PasswordState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const sender = state.players.find((p) => p.id === senderPlayerId);
  if (!sender || sender.team !== state.activeTeam) return { state, error: 'Not your team’s turn.' };

  if (action.type === 'CLUE') {
    if (state.phase !== 'clue') return { state, error: 'Waiting for guess.' };
    const words = action.word.trim().split(/\s+/).filter(Boolean);
    if (words.length !== 1) return { state, error: 'Clue must be strictly 1 word.' };
    const w = words[0].toLowerCase();
    if (w === state.secretWord.toLowerCase()) return { state, error: 'Cannot give the secret word as a clue!' };
    return { state: { ...state, lastClue: words[0], phase: 'guess', seq: state.seq + 1 } };
  }

  // GUESS
  if (state.phase !== 'guess') return { state, error: 'Give a clue first.' };
  const hit = action.word.trim().toLowerCase() === state.secretWord.toLowerCase();
  if (hit) {
    const scores: [number, number] = [...state.scores];
    scores[state.activeTeam] += state.pointsAvailable;
    const winnerId = scores[state.activeTeam] >= 20 ? sender.id : null;
    const nextWord = ONE_WORD_POOL[(state.round + state.seq) % ONE_WORD_POOL.length];
    return {
      state: {
        ...state,
        scores,
        round: state.round + 1,
        pointsAvailable: 10,
        secretWord: nextWord,
        phase: winnerId ? 'finished' : 'clue',
        lastClue: null,
        activeTeam: (1 - state.activeTeam) as 0 | 1,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }
  const nextPts = Math.max(2, state.pointsAvailable - 2);
  return {
    state: {
      ...state,
      pointsAvailable: nextPts,
      activeTeam: (1 - state.activeTeam) as 0 | 1,
      phase: 'clue',
      seq: state.seq + 1,
    },
  };
}

export function projectPassword(state: PasswordState, playerId: string) {
  const giverIds = [
    state.players.find((p) => p.team === 0)?.id,
    state.players.find((p) => p.team === 1)?.id,
  ];
  const canSee = giverIds.includes(playerId) || state.phase === 'finished';
  return {
    round: state.round,
    pointsAvailable: state.pointsAvailable,
    secretWord: canSee ? state.secretWord : null,
    activeTeam: state.activeTeam,
    phase: state.phase,
    lastClue: state.lastClue,
    scores: state.scores,
    players: state.players,
    winnerId: state.winnerId,
  };
}

