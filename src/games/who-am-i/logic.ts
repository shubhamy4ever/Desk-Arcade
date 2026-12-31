import { WHO_AM_I_POOL } from '../../data/party-packs/partyPacks';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export interface WhoAmIState {
  secretIdentity: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  guesserIndex: number;
  questions: Array<{ text: string; reply: 'Yes' | 'No' | 'Maybe' | 'Close' | null }>;
  maxQuestions: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type WhoAmIAction =
  | { type: 'ASK'; text: string }
  | { type: 'REPLY'; index: number; reply: 'Yes' | 'No' | 'Maybe' | 'Close' }
  | { type: 'SOLVED' };

export function createInitialWhoAmIState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): WhoAmIState {
  const players = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  const guesser = players[0];
  return {
    secretIdentity: WHO_AM_I_POOL[Math.floor(rng() * WHO_AM_I_POOL.length)],
    players,
    guesserIndex: 0,
    questions: [],
    maxQuestions: 20,
    lastBanner: `${guesser?.nickname ?? 'Guesser'} is guessing! Everyone else sees the secret identity.`,
    winnerId: null,
    seq: 0,
  };
}

export function reduceWhoAmI(
  state: WhoAmIState,
  action: WhoAmIAction,
  senderPlayerId: string
): { state: WhoAmIState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Round finished.' };
  const guesser = state.players[state.guesserIndex];
  const seq = state.seq + 1;

  if (action.type === 'ASK') {
    if (senderPlayerId !== guesser.id) return { state, error: 'Only the active Guesser asks.' };
    if (state.questions.length >= state.maxQuestions) {
      return { state, error: 'Out of questions! Make your final guess.' };
    }
    const clean = action.text.trim().slice(0, 100);
    if (!clean) return { state, error: 'Type a Yes/No question first.' };
    return {
      state: {
        ...state,
        questions: [...state.questions, { text: clean, reply: null }],
        lastBanner: `${guesser.nickname} asked Q${state.questions.length + 1}: "${clean}"`,
        seq,
      },
      events: [{ id: `wai_${seq}_ask`, type: 'ASK', payload: { message: `asked: "${clean}"` }, timestamp: Date.now() }],
    };
  }

  if (action.type === 'REPLY') {
    if (senderPlayerId === guesser.id) return { state, error: 'Guesser cannot answer own question.' };
    if (action.index < 0 || action.index >= state.questions.length) {
      return { state, error: 'Invalid question index.' };
    }
    const questions = state.questions.map((q, i) => (i === action.index ? { ...q, reply: action.reply } : q));
    return {
      state: {
        ...state,
        questions,
        lastBanner: `Q${action.index + 1} answered: ${action.reply}!`,
        seq,
      },
      events: [{ id: `wai_${seq}_rep`, type: 'REPLY', payload: { message: `answered Q${action.index + 1}: ${action.reply}` }, timestamp: Date.now() }],
    };
  }

  // SOLVED
  const players = state.players.map((p, i) =>
    i === state.guesserIndex ? { ...p, score: p.score + Math.max(1, state.maxQuestions - state.questions.length) } : p
  );
  return {
    state: {
      ...state,
      players,
      winnerId: guesser.id,
      lastBanner: `🎉 ${guesser.nickname} guessed it — "${state.secretIdentity}"!`,
      seq,
    },
    events: [{ id: `wai_${seq}_win`, type: 'SOLVED', payload: { message: `guessed "${state.secretIdentity}"!` }, timestamp: Date.now() }],
  };
}

export function projectWhoAmI(state: WhoAmIState, playerId: string) {
  const guesser = state.players[state.guesserIndex];
  const isGuesser = guesser.id === playerId;
  return {
    guesserId: guesser.id,
    guesserName: guesser.nickname,
    guesserColor: guesser.color,
    guesserEmoji: guesser.emoji,
    isGuesser,
    secretIdentity: isGuesser && !state.winnerId ? null : state.secretIdentity,
    players: state.players,
    questions: state.questions,
    maxQuestions: state.maxQuestions,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function formatWhoAmILog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return {
      id: e.id,
      text: String(p.message || e.type),
      tone: e.type === 'SOLVED' ? 'success' : 'info',
      timestamp: e.timestamp,
    };
  });
}
