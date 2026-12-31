import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export type MafiaRole = 'mafia' | 'doctor' | 'detective' | 'villager';

export interface MafiaState {
  phase: 'night' | 'day-vote' | 'finished';
  day: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; role: MafiaRole; alive: boolean }>;
  nightActions: Record<string, string>; // playerId -> targetPlayerId
  votes: Record<string, string>;
  detectiveResult: string | null;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type MafiaAction =
  | { type: 'NIGHT_ACT'; targetPlayerId: string }
  | { type: 'VOTE'; targetPlayerId: string };

export function createInitialMafiaState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): MafiaState {
  const n = roomPlayers.length;
  const roles: MafiaRole[] = ['mafia', 'doctor', 'detective'];
  while (roles.length < n) roles.push('villager');
  const shuffled = shuffleCards(roles, rng);
  return {
    phase: 'night',
    day: 1,
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      role: shuffled[i],
      alive: true,
    })),
    nightActions: {},
    votes: {},
    detectiveResult: null,
    lastBanner: 'Night 1 — Special roles act silently!',
    winnerId: null,
    seq: 0,
  };
}

function checkMafiaWinner(players: MafiaState['players']): string | null {
  const mafiaAlive = players.filter((p) => p.alive && p.role === 'mafia');
  const townAlive = players.filter((p) => p.alive && p.role !== 'mafia');
  if (mafiaAlive.length === 0) return townAlive[0]?.id ?? null;
  if (mafiaAlive.length >= townAlive.length) return mafiaAlive[0]?.id ?? null;
  return null;
}

export function reduceMafia(
  state: MafiaState,
  action: MafiaAction,
  senderPlayerId: string
): { state: MafiaState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me || !me.alive) return { state, error: 'Eliminated players cannot act.' };

  if (action.type === 'NIGHT_ACT') {
    if (state.phase !== 'night') return { state, error: 'Not night phase.' };
    if (me.role === 'villager') return { state, error: 'Villagers sleep during night.' };
    const nightActions = { ...state.nightActions, [senderPlayerId]: action.targetPlayerId };
    const activeNightRoles = state.players.filter((p) => p.alive && p.role !== 'villager');
    if (!activeNightRoles.every((p) => Boolean(nightActions[p.id]))) {
      return { state: { ...state, nightActions, seq: state.seq + 1 } };
    }

    const mafia = state.players.find((p) => p.alive && p.role === 'mafia');
    const doctor = state.players.find((p) => p.alive && p.role === 'doctor');
    const detective = state.players.find((p) => p.alive && p.role === 'detective');
    const killId = mafia ? nightActions[mafia.id] : null;
    const saveId = doctor ? nightActions[doctor.id] : null;
    const inspectId = detective ? nightActions[detective.id] : null;
    const inspected = inspectId ? state.players.find((p) => p.id === inspectId) : null;
    const detNote = inspected ? `${inspected.nickname} is ${inspected.role === 'mafia' ? 'MAFIA' : 'NOT Mafia'}.` : null;

    let players = state.players.map((p) => ({ ...p }));
    let banner = 'Daybreak — nobody was eliminated last night!';
    if (killId && killId !== saveId) {
      const victim = players.find((p) => p.id === killId);
      if (victim) {
        victim.alive = false;
        banner = `Daybreak — ${victim.nickname} was eliminated!`;
      }
    }
    const winnerId = checkMafiaWinner(players);
    return {
      state: {
        ...state,
        players,
        nightActions: {},
        detectiveResult: detNote,
        phase: winnerId ? 'finished' : 'day-vote',
        lastBanner: banner,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  // VOTE
  if (state.phase !== 'day-vote') return { state, error: 'Not voting phase.' };
  const votes = { ...state.votes, [senderPlayerId]: action.targetPlayerId };
  const alive = state.players.filter((p) => p.alive);
  if (!alive.every((p) => Boolean(votes[p.id]))) {
    return { state: { ...state, votes, seq: state.seq + 1 } };
  }
  const tally: Record<string, number> = {};
  for (const tid of Object.values(votes)) tally[tid] = (tally[tid] || 0) + 1;
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  // Vote tie results in no-lynch and clears stale detective result for next night!
  if (sorted.length >= 2 && sorted[0][1] === sorted[1][1]) {
    return {
      state: {
        ...state,
        votes: {},
        detectiveResult: null,
        day: state.day + 1,
        phase: 'night',
        lastBanner: `Vote tied — nobody was eliminated. Night ${state.day + 1} begins.`,
        seq: state.seq + 1,
      },
    };
  }
  const outId = sorted[0][0];
  const players = state.players.map((p) => (p.id === outId ? { ...p, alive: false } : p));
  const out = players.find((p) => p.id === outId);
  const winnerId = checkMafiaWinner(players);

  return {
    state: {
      ...state,
      players,
      votes: {},
      detectiveResult: null,
      day: state.day + 1,
      phase: winnerId ? 'finished' : 'night',
      lastBanner: winnerId
        ? `${out?.nickname} voted out! Game over.`
        : `${out?.nickname} was voted out. Night ${state.day + 1} begins.`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectMafia(state: MafiaState, playerId: string) {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    day: state.day,
    myRole: me?.role ?? 'villager',
    detectiveResult: me?.role === 'detective' ? state.detectiveResult : null,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      alive: p.alive,
      role: state.phase === 'finished' || p.id === playerId ? p.role : null,
    })),
    actedIds: state.phase === 'night' ? Object.keys(state.nightActions) : Object.keys(state.votes),
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

