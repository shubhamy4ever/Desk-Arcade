import { UNDERCOVER_PACKS } from '../../data/party-packs/hiddenRolePacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface UndercoverConfig {
  packName: string;
  includeMrWhite: boolean;
}

export const DEFAULT_UC_CONFIG: UndercoverConfig = {
  packName: 'Office / Tech',
  includeMrWhite: false,
};

export type UcRole = 'civilian' | 'undercover' | 'mr-white';

export interface UndercoverState {
  config: UndercoverConfig;
  phase: 'clue' | 'vote' | 'finished';
  clueRound: number;
  civilianWord: string;
  undercoverWord: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; role: UcRole; eliminated: boolean }>;
  clues: Record<string, string[]>; // playerId -> clues given
  votes: Record<string, string>;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type UndercoverAction =
  | { type: 'SUBMIT_CLUE'; word: string }
  | { type: 'VOTE'; targetPlayerId: string };

export function createInitialUndercoverState(
  roomPlayers: RoomPlayer[],
  config: UndercoverConfig = DEFAULT_UC_CONFIG,
  rng: () => number = Math.random
): UndercoverState {
  const safe = { ...DEFAULT_UC_CONFIG, ...config };
  const pairs = UNDERCOVER_PACKS[safe.packName] || UNDERCOVER_PACKS['Office / Tech'];
  const pair = pairs[Math.floor(rng() * pairs.length)];
  const ids = shuffleCards(roomPlayers.map((p) => p.playerId), rng);
  const ucId = ids[0];
  const whiteId = safe.includeMrWhite && roomPlayers.length >= 4 ? ids[1] : null;

  return {
    config: safe,
    phase: 'clue',
    clueRound: 1,
    civilianWord: pair.civilian,
    undercoverWord: pair.undercover,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      role: p.playerId === ucId ? 'undercover' : p.playerId === whiteId ? 'mr-white' : 'civilian',
      eliminated: false,
    })),
    clues: {},
    votes: {},
    lastBanner: 'Submit a 1-word clue related to your secret word!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceUndercover(
  state: UndercoverState,
  action: UndercoverAction,
  senderPlayerId: string
): { state: UndercoverState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me || me.eliminated) return { state, error: 'You are eliminated.' };

  if (action.type === 'SUBMIT_CLUE') {
    if (state.phase !== 'clue') return { state, error: 'Vote phase active.' };
    const clean = action.word.trim().split(/\s+/)[0]?.slice(0, 20) || '';
    if (!clean) return { state, error: 'Enter a 1-word clue.' };
    const myClues = state.clues[senderPlayerId] || [];
    if (myClues.length >= state.clueRound) return { state, error: 'Clue already submitted.' };
    const clues = { ...state.clues, [senderPlayerId]: [...myClues, clean] };
    const alive = state.players.filter((p) => !p.eliminated);
    const allDone = alive.every((p) => (clues[p.id]?.length ?? 0) >= state.clueRound);

    if (!allDone) return { state: { ...state, clues, seq: state.seq + 1 } };
    if (state.clueRound < 2) {
      return {
        state: {
          ...state,
          clues,
          clueRound: state.clueRound + 1,
          lastBanner: 'Round 2 — submit one more clue!',
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        clues,
        phase: 'vote',
        lastBanner: 'Time to vote out the Undercover!',
        seq: state.seq + 1,
      },
    };
  }

  // VOTE
  if (state.phase !== 'vote') return { state, error: 'Finish clues first.' };
  const votes = { ...state.votes, [senderPlayerId]: action.targetPlayerId };
  const alive = state.players.filter((p) => !p.eliminated);
  if (!alive.every((p) => Boolean(votes[p.id]))) {
    return { state: { ...state, votes, seq: state.seq + 1 } };
  }

  const tally: Record<string, number> = {};
  for (const tid of Object.values(votes)) tally[tid] = (tally[tid] || 0) + 1;
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  // Tie vote results in no elimination so nobody is arbitrarily ejected.
  if (sorted.length >= 2 && sorted[0][1] === sorted[1][1]) {
    return {
      state: {
        ...state,
        votes: {},
        phase: 'clue',
        clueRound: state.clueRound + 1,
        lastBanner: 'Vote tied — nobody eliminated! Next clue round.',
        seq: state.seq + 1,
      },
    };
  }

  const outId = sorted[0][0];
  const players = state.players.map((p) => (p.id === outId ? { ...p, eliminated: true } : p));
  const outPlayer = players.find((p) => p.id === outId)!;
  const remaining = players.filter((p) => !p.eliminated);
  const ucAlive = remaining.some((p) => p.role === 'undercover');
  const whiteAlive = remaining.some((p) => p.role === 'mr-white');
  const intrudersAlive = ucAlive || whiteAlive;
  const civAlive = remaining.some((p) => p.role === 'civilian');

  let winnerId: string | null = null;
  let endNote = '';
  if (!intrudersAlive) {
    winnerId = players.find((p) => p.role === 'civilian')?.id ?? null;
    endNote = 'Civilians win!';
  } else if (remaining.length <= 2 || !civAlive) {
    // Intruders survive to final 2 (or outlast civilians): Undercover takes priority, else Mr. White!
    const intruderWinner =
      remaining.find((p) => p.role === 'undercover') ?? remaining.find((p) => p.role === 'mr-white');
    winnerId = intruderWinner?.id ?? null;
    endNote = intruderWinner?.role === 'mr-white' ? 'Mr. White wins!' : 'Undercover wins!';
  }

  return {
    state: {
      ...state,
      players,
      votes: {},
      phase: winnerId ? 'finished' : 'clue',
      clueRound: winnerId ? state.clueRound : state.clueRound + 1,
      lastBanner: winnerId
        ? `${outPlayer.nickname} was voted out (${outPlayer.role}). ${endNote}`
        : `${outPlayer.nickname} was eliminated (${outPlayer.role}). Next clue round!`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectUndercover(state: UndercoverState, playerId: string) {
  const me = state.players.find((p) => p.id === playerId);
  const myWord =
    !me ? null : me.role === 'civilian' ? state.civilianWord : me.role === 'undercover' ? state.undercoverWord : 'BLANK (Mr. White)';
  return {
    config: state.config,
    phase: state.phase,
    clueRound: state.clueRound,
    myWord,
    myRole: state.phase === 'finished' ? me?.role ?? null : null,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      eliminated: p.eliminated,
      clues: state.clues[p.id] || [],
      role: state.phase === 'finished' || p.eliminated ? p.role : null,
    })),
    votedIds: Object.keys(state.votes),
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

