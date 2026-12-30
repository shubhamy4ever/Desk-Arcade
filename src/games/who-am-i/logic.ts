import { WHO_AM_I_POOL } from '../../data/party-packs/partyPacks';
import type { RoomPlayer } from '../../types/protocol';

export interface WhoAmIState {
  secretIdentity: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string }>;
  guesserIndex: number;
  questions: Array<{ text: string; reply: 'Yes' | 'No' | 'Maybe' | 'Close' | null }>;
  winnerId: string | null;
  seq: number;
}

export type WhoAmIAction =
  | { type: 'ASK'; text: string }
  | { type: 'REPLY'; index: number; reply: 'Yes' | 'No' | 'Maybe' | 'Close' }
  | { type: 'SOLVED' };

export function createInitialWhoAmIState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): WhoAmIState {
  return {
    secretIdentity: WHO_AM_I_POOL[Math.floor(rng() * WHO_AM_I_POOL.length)],
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji })),
    guesserIndex: 0,
    questions: [],
    winnerId: null,
    seq: 0,
  };
}

export function reduceWhoAmI(state: WhoAmIState, action: WhoAmIAction, senderPlayerId: string): { state: WhoAmIState; error?: string } {
  if (state.winnerId) return { state, error: 'Round finished.' };
  const guesser = state.players[state.guesserIndex];

  if (action.type === 'ASK') {
    if (senderPlayerId !== guesser.id) return { state, error: 'Only the active Guesser asks.' };
    const clean = action.text.trim().slice(0, 100);
    if (!clean) return { state };
    return {
      state: { ...state, questions: [...state.questions, { text: clean, reply: null }], seq: state.seq + 1 },
    };
  }
  if (action.type === 'REPLY') {
    if (senderPlayerId === guesser.id) return { state, error: 'Guesser cannot answer own question.' };
    const questions = state.questions.map((q, i) => (i === action.index ? { ...q, reply: action.reply } : q));
    return { state: { ...state, questions, seq: state.seq + 1 } };
  }
  return { state: { ...state, winnerId: guesser.id, seq: state.seq + 1 } };
}

export function projectWhoAmI(state: WhoAmIState, playerId: string) {
  const guesser = state.players[state.guesserIndex];
  const isGuesser = guesser.id === playerId;
  return {
    guesserId: guesser.id,
    isGuesser,
    secretIdentity: isGuesser && !state.winnerId ? null : state.secretIdentity,
    players: state.players,
    questions: state.questions,
    winnerId: state.winnerId,
  };
}

