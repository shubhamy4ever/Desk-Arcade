import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export type RmcsRole = 'Raja' | 'Mantri' | 'Chor' | 'Sipahi';

export const RMCS_POINTS: Record<RmcsRole, number> = {
  Raja: 1000,
  Mantri: 800,
  Sipahi: 500,
  Chor: 0,
};

export interface RmcsConfig {
  rounds: 5 | 10;
}

export const DEFAULT_RMCS_CONFIG: RmcsConfig = { rounds: 5 };

export interface RmcsState {
  config: RmcsConfig;
  round: number;
  phase: 'raja-reveal' | 'mantri-guess' | 'round-result' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  roles: Record<string, RmcsRole>;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type RmcsAction =
  | { type: 'RAJA_REVEAL' }
  | { type: 'MANTRI_GUESS'; targetPlayerId: string }
  | { type: 'NEXT_ROUND' };

function dealRoles(players: RmcsState['players'], rng: () => number): Record<string, RmcsRole> {
  const deck = shuffleCards<RmcsRole>(['Raja', 'Mantri', 'Chor', 'Sipahi'], rng);
  const out: Record<string, RmcsRole> = {};
  players.forEach((p, i) => (out[p.id] = deck[i]));
  return out;
}

export function createInitialRmcsState(
  roomPlayers: RoomPlayer[],
  config: RmcsConfig = DEFAULT_RMCS_CONFIG,
  rng: () => number = Math.random
): RmcsState {
  const players = roomPlayers.slice(0, 4).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    score: 0,
  }));
  return {
    config: { ...DEFAULT_RMCS_CONFIG, ...config },
    round: 1,
    phase: 'raja-reveal',
    players,
    roles: dealRoles(players, rng),
    lastBanner: 'Raja, reveal yourself to start the round!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceRmcs(
  state: RmcsState,
  action: RmcsAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: RmcsState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'RAJA_REVEAL') {
    if (state.phase !== 'raja-reveal') return { state, error: 'Already revealed.' };
    if (state.roles[senderPlayerId] !== 'Raja') return { state, error: 'Only the Raja can trigger this!' };
    const raja = state.players.find((p) => p.id === senderPlayerId);
    return {
      state: {
        ...state,
        phase: 'mantri-guess',
        lastBanner: `${raja?.nickname} is the Raja! Mantri, catch the Chor!`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'MANTRI_GUESS') {
    if (state.phase !== 'mantri-guess') return { state, error: 'Not guessing phase.' };
    if (state.roles[senderPlayerId] !== 'Mantri') return { state, error: 'Only the Mantri can guess!' };
    const guessedRole = state.roles[action.targetPlayerId];
    if (!guessedRole || action.targetPlayerId === senderPlayerId || guessedRole === 'Raja') {
      return { state, error: 'Pick either the Chor or Sipahi.' };
    }
    const correct = guessedRole === 'Chor';
    const players = state.players.map((p) => {
      const r = state.roles[p.id];
      let pts = RMCS_POINTS[r];
      if (!correct) {
        if (r === 'Mantri') pts = RMCS_POINTS.Chor;
        if (r === 'Chor') pts = RMCS_POINTS.Mantri;
      }
      return { ...p, score: p.score + pts };
    });
    return {
      state: {
        ...state,
        players,
        phase: 'round-result',
        lastBanner: correct
          ? 'Mantri caught the CHOR! Points locked.'
          : 'Wrong guess! Mantri & Chor swap points!',
        seq: state.seq + 1,
      },
    };
  }

  // NEXT_ROUND
  if (state.phase !== 'round-result') return { state, error: 'Finish this round first.' };
  if (state.round >= state.config.rounds) {
    const winnerId = [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
    return { state: { ...state, phase: 'finished', winnerId, seq: state.seq + 1 } };
  }
  return {
    state: {
      ...state,
      round: state.round + 1,
      phase: 'raja-reveal',
      roles: dealRoles(state.players, rng),
      lastBanner: 'New chits dealt! Raja, reveal yourself!',
      seq: state.seq + 1,
    },
  };
}

export function projectRmcs(state: RmcsState, playerId: string) {
  const revealedRoles: Record<string, RmcsRole> = {};
  for (const p of state.players) {
    const role = state.roles[p.id];
    const show =
      p.id === playerId ||
      state.phase === 'round-result' ||
      state.phase === 'finished' ||
      (state.phase === 'mantri-guess' && (role === 'Raja' || (state.roles[playerId] === 'Raja' && role === 'Mantri')));
    if (show) revealedRoles[p.id] = role;
  }
  return {
    config: state.config,
    round: state.round,
    phase: state.phase,
    players: state.players,
    myRole: state.roles[playerId],
    revealedRoles,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

