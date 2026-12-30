import { ANTAKSHARI_LETTERS } from '../../data/party-packs/partyPacks';
import type { RoomPlayer } from '../../types/protocol';

export interface AntakshariConfig {
  timerSec: 20 | 30 | 45;
}

export const DEFAULT_ANTAKSHARI_CONFIG: AntakshariConfig = { timerSec: 30 };

export interface AntakshariState {
  config: AntakshariConfig;
  currentLetter: string;
  usedSongs: string[];
  teams: Array<{ name: string; score: number; passes: number }>;
  activeTeam: 0 | 1;
  winnerId: string | null;
  players: Array<{ id: string; nickname: string; color: string; emoji: string }>;
  seq: number;
}

export type AntakshariAction =
  | { type: 'SPIN' }
  | { type: 'LOG_SONG'; title: string }
  | { type: 'PASS' }
  | { type: 'END_GAME' };

export function createInitialAntakshariState(
  roomPlayers: RoomPlayer[],
  config: AntakshariConfig = DEFAULT_ANTAKSHARI_CONFIG
): AntakshariState {
  return {
    config: { ...DEFAULT_ANTAKSHARI_CONFIG, ...config },
    currentLetter: 'M',
    usedSongs: [],
    teams: [
      { name: 'Team A', score: 0, passes: 0 },
      { name: 'Team B', score: 0, passes: 0 },
    ],
    activeTeam: 0,
    winnerId: null,
    players: roomPlayers.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji })),
    seq: 0,
  };
}

export function reduceAntakshari(
  state: AntakshariState,
  action: AntakshariAction,
  _senderPlayerId: string,
  rng: () => number = Math.random
): { state: AntakshariState; error?: string } {
  if (state.winnerId) return { state, error: 'Game ended.' };

  if (action.type === 'SPIN') {
    const letter = ANTAKSHARI_LETTERS[Math.floor(rng() * ANTAKSHARI_LETTERS.length)];
    return { state: { ...state, currentLetter: letter, seq: state.seq + 1 } };
  }
  if (action.type === 'LOG_SONG') {
    const clean = action.title.trim();
    if (!clean) return { state, error: 'Enter song title.' };
    const norm = clean.toLowerCase();
    if (state.usedSongs.includes(norm)) return { state, error: 'Duplicate song! Already sung.' };
    const teams = state.teams.map((t, i) => (i === state.activeTeam ? { ...t, score: t.score + 1 } : t));
    return {
      state: {
        ...state,
        teams,
        usedSongs: [...state.usedSongs, norm],
        activeTeam: (1 - state.activeTeam) as 0 | 1,
        seq: state.seq + 1,
      },
    };
  }
  if (action.type === 'PASS') {
    const teams = state.teams.map((t, i) => (i === state.activeTeam ? { ...t, passes: t.passes + 1 } : t));
    return { state: { ...state, teams, activeTeam: (1 - state.activeTeam) as 0 | 1, seq: state.seq + 1 } };
  }
  return { state: { ...state, winnerId: state.players[0]?.id ?? 'done', seq: state.seq + 1 } };
}

