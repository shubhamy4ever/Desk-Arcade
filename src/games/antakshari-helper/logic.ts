import { ANTAKSHARI_LETTERS } from '../../data/party-packs/partyPacks';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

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
  roundDeadline: number;
  lastBanner: string;
  winnerId: string | null;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1 }>;
  seq: number;
}

export type AntakshariAction =
  | { type: 'SPIN' }
  | { type: 'LOG_SONG'; title: string }
  | { type: 'PASS' }
  | { type: 'END_GAME' };

function pickFreshLetter(current: string, rng: () => number): string {
  const pool = ANTAKSHARI_LETTERS.filter((l) => l !== current);
  const src = pool.length > 0 ? pool : ANTAKSHARI_LETTERS;
  return src[Math.floor(rng() * src.length)];
}

export function createInitialAntakshariState(
  roomPlayers: RoomPlayer[],
  config: AntakshariConfig = DEFAULT_ANTAKSHARI_CONFIG,
  rng: () => number = Math.random
): AntakshariState {
  const safe: AntakshariConfig = { ...DEFAULT_ANTAKSHARI_CONFIG, ...config };
  const letter = ANTAKSHARI_LETTERS[Math.floor(rng() * ANTAKSHARI_LETTERS.length)] || 'M';
  return {
    config: safe,
    currentLetter: letter,
    usedSongs: [],
    teams: [
      { name: 'Team A', score: 0, passes: 0 },
      { name: 'Team B', score: 0, passes: 0 },
    ],
    activeTeam: 0,
    roundDeadline: Date.now() + safe.timerSec * 1000,
    lastBanner: `Team A starts with letter "${letter}"!`,
    winnerId: null,
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
    })),
    seq: 0,
  };
}

export function reduceAntakshari(
  state: AntakshariState,
  action: AntakshariAction,
  _senderPlayerId: string,
  rng: () => number = Math.random
): { state: AntakshariState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Game ended.' };
  const seq = state.seq + 1;
  const now = Date.now();
  const nextDeadline = now + state.config.timerSec * 1000;

  if (action.type === 'SPIN') {
    const letter = pickFreshLetter(state.currentLetter, rng);
    return {
      state: {
        ...state,
        currentLetter: letter,
        roundDeadline: nextDeadline,
        lastBanner: `🎡 New letter: "${letter}" — ${state.teams[state.activeTeam].name}, sing!`,
        seq,
      },
      events: [{ id: `ant_${seq}_spin`, type: 'SPIN', payload: { message: `Spun letter "${letter}"` }, timestamp: now }],
    };
  }

  if (action.type === 'LOG_SONG') {
    const clean = action.title.trim().slice(0, 60);
    if (!clean) return { state, error: 'Enter song title.' };
    const norm = clean.toLowerCase();
    if (state.usedSongs.includes(norm)) return { state, error: 'Duplicate song! Already sung.' };
    const scoringTeam = state.teams[state.activeTeam].name;
    const teams = state.teams.map((t, i) =>
      i === state.activeTeam ? { ...t, score: t.score + 1 } : t
    );
    const nextTeam = (1 - state.activeTeam) as 0 | 1;
    // Also suggest last letter if alphabetic
    const lastAlpha = clean.toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
    return {
      state: {
        ...state,
        teams,
        usedSongs: [...state.usedSongs, norm],
        activeTeam: nextTeam,
        currentLetter: lastAlpha || state.currentLetter,
        roundDeadline: nextDeadline,
        lastBanner: `🎵 "${clean}" logged (+1 ${scoringTeam})! Next: ${state.teams[nextTeam].name} on "${lastAlpha || state.currentLetter}"`,
        seq,
      },
      events: [{ id: `ant_${seq}_song`, type: 'SONG', payload: { message: `${scoringTeam} sang "${clean}" (+1)` }, timestamp: now }],
    };
  }

  if (action.type === 'PASS') {
    const passedTeam = state.teams[state.activeTeam].name;
    const teams = state.teams.map((t, i) =>
      i === state.activeTeam ? { ...t, passes: t.passes + 1 } : t
    );
    const nextTeam = (1 - state.activeTeam) as 0 | 1;
    return {
      state: {
        ...state,
        teams,
        activeTeam: nextTeam,
        roundDeadline: nextDeadline,
        lastBanner: `⏭️ ${passedTeam} passed! ${state.teams[nextTeam].name}'s turn.`,
        seq,
      },
      events: [{ id: `ant_${seq}_pass`, type: 'PASS', payload: { message: `${passedTeam} passed` }, timestamp: now }],
    };
  }

  // END_GAME — pick winner from the leading team!
  const winningTeam: 0 | 1 = state.teams[1].score > state.teams[0].score ? 1 : 0;
  const winnerPlayer =
    state.players.find((p) => p.team === winningTeam) || state.players[0];
  return {
    state: {
      ...state,
      winnerId: winnerPlayer?.id ?? 'done',
      lastBanner:
        state.teams[0].score === state.teams[1].score
          ? `🤝 Tie game (${state.teams[0].score}–${state.teams[1].score})!`
          : `🏆 ${state.teams[winningTeam].name} wins (${state.teams[0].score}–${state.teams[1].score})!`,
      seq,
    },
    events: [{ id: `ant_${seq}_end`, type: 'END', payload: { message: `Ended ${state.teams[0].score}–${state.teams[1].score}` }, timestamp: now }],
  };
}

export function formatAntakshariLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return {
      id: e.id,
      text: String(p.message || e.type),
      tone: e.type === 'SONG' ? 'success' : e.type === 'PASS' ? 'warning' : 'info',
      timestamp: e.timestamp,
    };
  });
}
