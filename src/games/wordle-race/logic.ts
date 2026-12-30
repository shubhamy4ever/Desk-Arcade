import { WORDLE_WORDS } from '../../data/words/wordPacks';
import type { RoomPlayer } from '../../types/protocol';

export type TileColor = 'green' | 'yellow' | 'gray';

export interface WordleGuessEntry {
  word: string;
  colors: TileColor[];
}

export interface WordleRaceState {
  secret: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; guesses: WordleGuessEntry[]; solved: boolean; failed: boolean }>;
  winnerId: string | null;
  seq: number;
}

export type WordleRaceAction = { type: 'GUESS'; word: string };

export function evaluateWordleGuess(secret: string, guess: string): TileColor[] {
  const res: TileColor[] = ['gray', 'gray', 'gray', 'gray', 'gray'];
  const counts: Record<string, number> = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === secret[i]) {
      res[i] = 'green';
    } else {
      counts[secret[i]] = (counts[secret[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'green') continue;
    const ch = guess[i];
    if (counts[ch] > 0) {
      res[i] = 'yellow';
      counts[ch] -= 1;
    }
  }
  return res;
}

export function createInitialWordleState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): WordleRaceState {
  return {
    secret: WORDLE_WORDS[Math.floor(rng() * WORDLE_WORDS.length)],
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      guesses: [],
      solved: false,
      failed: false,
    })),
    winnerId: null,
    seq: 0,
  };
}

export function reduceWordle(
  state: WordleRaceState,
  action: WordleRaceAction,
  senderPlayerId: string
): { state: WordleRaceState; error?: string } {
  if (state.winnerId) return { state, error: 'Race finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };
  const me = state.players[pIdx];
  if (me.solved || me.failed) return { state, error: 'Your run is complete.' };

  const word = action.word.trim().toLowerCase();
  if (!/^[a-z]{5}$/.test(word)) return { state, error: 'Enter exactly 5 letters.' };

  const colors = evaluateWordleGuess(state.secret, word);
  const nextGuesses = [...me.guesses, { word, colors }];
  const solved = word === state.secret;
  const failed = !solved && nextGuesses.length >= 6;
  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, guesses: nextGuesses, solved, failed } : p
  );
  const winnerId = solved ? senderPlayerId : null;

  return { state: { ...state, players, winnerId, seq: state.seq + 1 } };
}

export function projectWordle(state: WordleRaceState, playerId: string) {
  // SECURITY: Never leak secret word or opponents' guessed letters — colours ONLY!
  return {
    secret: state.winnerId ? state.secret : null,
    winnerId: state.winnerId,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      solved: p.solved,
      failed: p.failed,
      rows: p.guesses.map((g) => ({
        colors: g.colors,
        word: p.id === playerId || state.winnerId ? g.word : null,
      })),
    })),
  };
}

