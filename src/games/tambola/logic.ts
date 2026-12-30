import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export type TambolaClaim = 'early-5' | 'top-line' | 'mid-line' | 'bot-line' | 'full-house';

export interface TambolaConfig {
  speedSec: 0 | 3 | 5; // 0 = Manual
}

export const DEFAULT_TAMBOLA_CONFIG: TambolaConfig = { speedSec: 0 };

export interface TambolaPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  ticket: (number | null)[][]; // 3x9
  bogeys: number;
}

export interface TambolaState {
  config: TambolaConfig;
  players: TambolaPlayerInternal[];
  pool: number[];
  called: number[];
  claims: Partial<Record<TambolaClaim, string>>;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type TambolaAction =
  | { type: 'CALL_NEXT' }
  | { type: 'CLAIM'; claim: TambolaClaim };

/** Generate a valid 3x9 Tambola ticket (15 numbers, 5 per row, sorted within columns 1..90). */
export function generateTambolaTicket(rng: () => number = Math.random): (number | null)[][] {
  const cols = Array.from({ length: 9 }, (_, c) => {
    const start = c === 0 ? 1 : c * 10;
    const end = c === 8 ? 90 : c * 10 + 9;
    return shuffleCards(
      Array.from({ length: end - start + 1 }, (_, i) => start + i),
      rng
    );
  });

  const ticket: (number | null)[][] = Array.from({ length: 3 }, () => Array<number | null>(9).fill(null));
  for (let r = 0; r < 3; r++) {
    const chosenCols = shuffleCards([0, 1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, 5);
    for (const c of chosenCols) {
      ticket[r][c] = cols[c].pop()!;
    }
  }
  return ticket;
}

function isValidClaim(ticket: (number | null)[][], calledSet: Set<number>, claim: TambolaClaim): boolean {
  const rowMarked = (r: number) => ticket[r].filter((v) => v !== null).every((v) => calledSet.has(v!));
  const allMarkedCount = ticket.flat().filter((v) => v !== null && calledSet.has(v!)).length;
  switch (claim) {
    case 'early-5': return allMarkedCount >= 5;
    case 'top-line': return rowMarked(0);
    case 'mid-line': return rowMarked(1);
    case 'bot-line': return rowMarked(2);
    case 'full-house': return allMarkedCount === 15;
  }
}

export function createInitialTambolaState(
  roomPlayers: RoomPlayer[],
  config: TambolaConfig = DEFAULT_TAMBOLA_CONFIG,
  rng: () => number = Math.random
): TambolaState {
  const pool = shuffleCards(
    Array.from({ length: 90 }, (_, i) => i + 1),
    rng
  );
  return {
    config: { ...DEFAULT_TAMBOLA_CONFIG, ...config },
    players: roomPlayers.slice(0, 12).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      ticket: generateTambolaTicket(rng),
      bogeys: 0,
    })),
    pool,
    called: [],
    claims: {},
    lastBanner: 'Host calls numbers — claim Early 5, Lines & Full House!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceTambola(
  state: TambolaState,
  action: TambolaAction,
  senderPlayerId: string
): { state: TambolaState; error?: string } {
  if (state.winnerId) return { state, error: 'Full House already claimed!' };

  if (action.type === 'CALL_NEXT') {
    if (state.pool.length === 0) return { state, error: 'All 90 numbers called.' };
    const pool = [...state.pool];
    const next = pool.pop()!;
    return {
      state: {
        ...state,
        pool,
        called: [...state.called, next],
        lastBanner: `Called #${next}`,
        seq: state.seq + 1,
      },
    };
  }

  // CLAIM
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };
  if (state.claims[action.claim]) return { state, error: 'Already claimed!' };

  const calledSet = new Set(state.called);
  const player = state.players[pIdx];
  if (!isValidClaim(player.ticket, calledSet, action.claim)) {
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, bogeys: p.bogeys + 1 } : p));
    return {
      state: {
        ...state,
        players,
        lastBanner: `BOGEY! ${player.nickname}'s ${action.claim} claim rejected!`,
        seq: state.seq + 1,
      },
    };
  }

  const claims = { ...state.claims, [action.claim]: senderPlayerId };
  const winnerId = action.claim === 'full-house' ? senderPlayerId : null;
  return {
    state: {
      ...state,
      claims,
      winnerId,
      lastBanner: `🎉 ${player.nickname} claimed ${action.claim.toUpperCase()}!`,
      seq: state.seq + 1,
    },
  };
}

export function projectTambola(state: TambolaState, playerId: string) {
  const me = state.players.find((p) => p.id === playerId) || state.players[0];
  return {
    config: state.config,
    myTicket: me.ticket,
    called: state.called,
    remaining: state.pool.length,
    claims: state.claims,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      bogeys: p.bogeys,
    })),
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}
