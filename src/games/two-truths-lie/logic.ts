import type { RoomPlayer } from '../../types/protocol';

export interface TwoTruthsState {
  phase: 'submit' | 'vote' | 'reveal' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  authorIndex: number;
  statements: string[];
  lieIndex: number;
  votes: Record<string, number>;
  winnerId: string | null;
  seq: number;
}

export type TwoTruthsAction =
  | { type: 'SUBMIT'; statements: [string, string, string]; lieIndex: number }
  | { type: 'VOTE'; index: number }
  | { type: 'NEXT' };

export function createInitialTwoTruthsState(roomPlayers: RoomPlayer[]): TwoTruthsState {
  return {
    phase: 'submit',
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji, score: 0 })),
    authorIndex: 0,
    statements: [],
    lieIndex: 0,
    votes: {},
    winnerId: null,
    seq: 0,
  };
}

export function reduceTwoTruths(state: TwoTruthsState, action: TwoTruthsAction, senderPlayerId: string): { state: TwoTruthsState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const author = state.players[state.authorIndex];

  if (action.type === 'SUBMIT') {
    if (senderPlayerId !== author.id) return { state, error: 'Not your turn to write.' };
    if (action.statements.some((s) => !s.trim())) return { state, error: 'Fill all 3 statements.' };
    return {
      state: {
        ...state,
        statements: action.statements.map((s) => s.trim().slice(0, 100)),
        lieIndex: Math.max(0, Math.min(2, action.lieIndex)),
        votes: {},
        phase: 'vote',
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'VOTE') {
    if (state.phase !== 'vote') return { state, error: 'Not voting phase.' };
    if (senderPlayerId === author.id) return { state, error: 'Author cannot vote.' };
    const votes = { ...state.votes, [senderPlayerId]: action.index };
    const voters = state.players.filter((p) => p.id !== author.id);
    if (!voters.every((p) => votes[p.id] !== undefined)) {
      return { state: { ...state, votes, seq: state.seq + 1 } };
    }
    let fooled = 0;
    const players = state.players.map((p) => {
      if (p.id === author.id) return p;
      const right = votes[p.id] === state.lieIndex;
      if (!right) fooled += 1;
      return { ...p, score: p.score + (right ? 10 : 0) };
    });
    const authorIdx = players.findIndex((p) => p.id === author.id);
    players[authorIdx] = { ...players[authorIdx], score: players[authorIdx].score + fooled * 5 };
    return { state: { ...state, players, votes, phase: 'reveal', seq: state.seq + 1 } };
  }

  // NEXT
  const nextAuthor = state.authorIndex + 1;
  if (nextAuthor >= state.players.length) {
    const winnerId = [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
    return { state: { ...state, phase: 'finished', winnerId, seq: state.seq + 1 } };
  }
  return {
    state: {
      ...state,
      authorIndex: nextAuthor,
      statements: [],
      votes: {},
      phase: 'submit',
      seq: state.seq + 1,
    },
  };
}

export function projectTwoTruths(state: TwoTruthsState, playerId: string) {
  const author = state.players[state.authorIndex];
  return {
    phase: state.phase,
    players: state.players,
    authorId: author.id,
    isAuthor: author.id === playerId,
    statements: state.statements,
    lieIndex: state.phase === 'reveal' || state.phase === 'finished' || author.id === playerId ? state.lieIndex : null,
    votedIds: Object.keys(state.votes),
    winnerId: state.winnerId,
  };
}

