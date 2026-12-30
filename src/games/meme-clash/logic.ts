import { MEME_PROMPTS } from '../../data/party-packs/hiddenRolePacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface MemeClashState {
  phase: 'caption' | 'vote' | 'finished';
  round: number;
  prompt: (typeof MEME_PROMPTS)[number];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  captions: Record<string, string>;
  shuffledOrder: string[];
  votes: Record<string, string>;
  winnerId: string | null;
  seq: number;
}

export type MemeClashAction =
  | { type: 'SUBMIT'; text: string }
  | { type: 'VOTE'; authorId: string }
  | { type: 'NEXT_ROUND' };

export function createInitialMemeState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): MemeClashState {
  return {
    phase: 'caption',
    round: 1,
    prompt: MEME_PROMPTS[Math.floor(rng() * MEME_PROMPTS.length)],
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji, score: 0 })),
    captions: {},
    shuffledOrder: [],
    votes: {},
    winnerId: null,
    seq: 0,
  };
}

export function reduceMeme(
  state: MemeClashState,
  action: MemeClashAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: MemeClashState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  if (action.type === 'SUBMIT') {
    if (state.phase !== 'caption') return { state, error: 'Captions closed.' };
    const clean = action.text.trim().slice(0, 120);
    if (!clean) return { state, error: 'Write a funny caption!' };
    const captions = { ...state.captions, [senderPlayerId]: clean };
    const allIn = state.players.every((p) => Boolean(captions[p.id]));
    return {
      state: {
        ...state,
        captions,
        phase: allIn ? 'vote' : 'caption',
        shuffledOrder: allIn ? shuffleCards(Object.keys(captions), rng) : [],
        seq: state.seq + 1,
      },
    };
  }
  if (action.type === 'VOTE') {
    if (state.phase !== 'vote') return { state, error: 'Not voting phase.' };
    if (action.authorId === senderPlayerId) return { state, error: 'No self-voting!' };
    const votes = { ...state.votes, [senderPlayerId]: action.authorId };
    if (!state.players.every((p) => Boolean(votes[p.id]))) {
      return { state: { ...state, votes, seq: state.seq + 1 } };
    }
    const tally: Record<string, number> = {};
    for (const tid of Object.values(votes)) tally[tid] = (tally[tid] || 0) + 1;
    const players = state.players.map((p) => ({ ...p, score: p.score + (tally[p.id] || 0) * 100 }));
    if (state.round >= 3) {
      const winnerId = [...players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
      return { state: { ...state, players, votes, phase: 'finished', winnerId, seq: state.seq + 1 } };
    }
    return {
      state: {
        ...state,
        players,
        round: state.round + 1,
        prompt: MEME_PROMPTS[(state.round) % MEME_PROMPTS.length],
        captions: {},
        shuffledOrder: [],
        votes: {},
        phase: 'caption',
        seq: state.seq + 1,
      },
    };
  }
  return { state };
}

export function projectMeme(state: MemeClashState, playerId: string) {
  return {
    phase: state.phase,
    round: state.round,
    prompt: state.prompt,
    players: state.players,
    submittedIds: Object.keys(state.captions),
    votedIds: Object.keys(state.votes),
    blindEntries:
      state.phase === 'vote'
        ? state.shuffledOrder.map((authorId) => ({
            authorId,
            text: state.captions[authorId],
            isMine: authorId === playerId,
          }))
        : [],
    winnerId: state.winnerId,
  };
}

