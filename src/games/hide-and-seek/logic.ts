import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type HsTheme = 'house' | 'office' | 'school';

export interface HsConfig {
  theme: HsTheme;
  rounds: 2 | 4 | 6;
}

export const DEFAULT_HS_CONFIG: HsConfig = {
  theme: 'house',
  rounds: 4,
};

export interface HsSpot {
  id: string;
  label: string;
  emoji: string;
}

export const HS_SCENES: Record<HsTheme, { name: string; spots: HsSpot[] }> = {
  house: {
    name: 'House',
    spots: [
      { id: 'bed', label: 'Under Bed', emoji: '🛏️' },
      { id: 'closet', label: 'Closet', emoji: '🚪' },
      { id: 'sofa', label: 'Behind Sofa', emoji: '🛋️' },
      { id: 'bath', label: 'Bathtub', emoji: '🛁' },
      { id: 'balcony', label: 'Balcony', emoji: '🪴' },
      { id: 'table', label: 'Under Table', emoji: '🍽️' },
    ],
  },
  office: {
    name: 'Office',
    spots: [
      { id: 'server', label: 'Server Room', emoji: '🖥️' },
      { id: 'pantry', label: 'Pantry', emoji: '☕' },
      { id: 'cabin', label: 'Boss Cabin', emoji: '🚪' },
      { id: 'store', label: 'Store Room', emoji: '📦' },
      { id: 'lift', label: 'Elevator', emoji: '🛗' },
      { id: 'terrace', label: 'Terrace', emoji: '🌿' },
    ],
  },
  school: {
    name: 'School',
    spots: [
      { id: 'library', label: 'Library', emoji: '📚' },
      { id: 'bus', label: 'School Bus', emoji: '🚌' },
      { id: 'lab', label: 'Science Lab', emoji: '🔬' },
      { id: 'gym', label: 'Gym Court', emoji: '🏀' },
      { id: 'stage', label: 'Stage Curtain', emoji: '🎭' },
      { id: 'locker', label: 'Lockers', emoji: '🗄️' },
    ],
  },
};

export type HsPhase = 'hide' | 'seek' | 'round-over' | 'finished';

export interface HsPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  spotId: string | null;
  decoySpotId: string | null;
  caught: boolean;
  score: number;
}

export interface HsRevealRecord {
  spotId: string;
  outcome: 'caught' | 'decoy' | 'empty';
  foundNames: string[];
}

export interface HsState {
  config: HsConfig;
  round: number;
  phase: HsPhase;
  spots: HsSpot[];
  players: HsPlayerInternal[];
  seekerIndex: number;
  checksLeft: number;
  revealedSpots: Record<string, HsRevealRecord>;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface HsPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  locked: boolean;
  caught: boolean;
  score: number;
  spotId: string | null; // strictly null for hidden hiders when viewed by seeker!
}

export interface HsPublicView {
  config: HsConfig;
  round: number;
  maxRounds: number;
  phase: HsPhase;
  myRole: 'seeker' | 'hider';
  mySpotId: string | null;
  myDecoySpotId: string | null;
  spots: HsSpot[];
  players: HsPublicPlayer[];
  seekerId: string;
  checksLeft: number;
  revealedSpots: Record<string, HsRevealRecord>;
  lastBanner: string;
  winnerId: string | null;
}

export type HsAction =
  | { type: 'HIDE'; spotId: string }
  | { type: 'DECOY'; spotId: string }
  | { type: 'CHECK_SPOT'; spotId: string }
  | { type: 'NEXT_ROUND' };

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `hs_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function assignRoundRoles(players: HsPlayerInternal[], seekerIndex: number): HsPlayerInternal[] {
  return players.map((p, i) => ({
    ...p,
    role: i === seekerIndex ? 'seeker' : 'hider',
    spotId: null,
    decoySpotId: null,
    caught: false,
  }));
}

export function createInitialHsState(
  roomPlayers: RoomPlayer[],
  config: HsConfig = DEFAULT_HS_CONFIG
): HsState {
  const safe: HsConfig = {
    theme: config.theme === 'office' || config.theme === 'school' ? config.theme : 'house',
    rounds: config.rounds === 2 || config.rounds === 6 ? config.rounds : 4,
  };
  const scene = HS_SCENES[safe.theme];
  const base: HsPlayerInternal[] = roomPlayers.slice(0, 8).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    role: 'hider',
    spotId: null,
    decoySpotId: null,
    caught: false,
    score: 0,
  }));
  const players = assignRoundRoles(base, 0);
  const checksLeft = players.length <= 2 ? 2 : 3;

  return {
    config: safe,
    round: 1,
    phase: 'hide',
    spots: scene.spots,
    players,
    seekerIndex: 0,
    checksLeft,
    revealedSpots: {},
    lastBanner: `🙈 Hiders: secretly pick a hiding spot! (${players[0]?.nickname ?? 'Player'} is SEEKER)`,
    winnerId: null,
    seq: 1,
  };
}

function finishRound(state: HsState, reason: string, seq: number): HsState {
  // Award +50 survival points to every uncaught hider
  const players = state.players.map((p) =>
    p.role === 'hider' && !p.caught ? { ...p, score: p.score + 50 } : p
  );
  if (state.round >= state.config.rounds) {
    const champ = [...players].sort((a, b) => b.score - a.score)[0];
    return {
      ...state,
      players,
      phase: 'finished',
      winnerId: champ?.id ?? null,
      lastBanner: `🏆 ${champ?.nickname ?? 'Player'} wins Hide & Seek with ${champ?.score ?? 0} pts!`,
      seq,
    };
  }
  return {
    ...state,
    players,
    phase: 'round-over',
    lastBanner: `${reason} Surviving hiders get +50 pts!`,
    seq,
  };
}

export function reduceHs(
  state: HsState,
  action: HsAction,
  senderPlayerId: string
): { state: HsState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished!' };
  const seq = state.seq + 1;
  const seeker = state.players[state.seekerIndex];

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'round-over') return { state, error: 'Round still active.' };
    const nextSeekerIdx = (state.seekerIndex + 1) % state.players.length;
    const players = assignRoundRoles(state.players, nextSeekerIdx);
    const checksLeft = players.length <= 2 ? 2 : 3;
    return {
      state: {
        ...state,
        round: state.round + 1,
        phase: 'hide',
        players,
        seekerIndex: nextSeekerIdx,
        checksLeft,
        revealedSpots: {},
        lastBanner: `Round ${state.round + 1}: Hiders pick a spot! (${players[nextSeekerIdx].nickname} is SEEKER)`,
        seq,
      },
    };
  }

  if (action.type === 'HIDE') {
    if (state.phase !== 'hide') return { state, error: 'Not hiding phase!' };
    const me = state.players.find((p) => p.id === senderPlayerId);
    if (!me || me.role !== 'hider') return { state, error: 'Only Hiders can hide.' };
    if (!state.spots.some((s) => s.id === action.spotId)) return { state, error: 'Invalid hiding spot.' };

    const players = state.players.map((p) =>
      p.id === senderPlayerId ? { ...p, spotId: action.spotId } : p
    );
    const hiders = players.filter((p) => p.role === 'hider');
    const allLocked = hiders.every((h) => h.spotId !== null);

    return {
      state: {
        ...state,
        players,
        phase: allLocked ? 'seek' : 'hide',
        lastBanner: allLocked
          ? `🔦 Ready or not! ${seeker.nickname}, check ${state.checksLeft} spots!`
          : `🙈 ${hiders.filter((h) => h.spotId !== null).length}/${hiders.length} Hiders locked in...`,
        seq,
      },
    };
  }

  if (action.type === 'DECOY') {
    if (state.phase !== 'hide') return { state, error: 'Decoys can only be placed while hiding.' };
    const me = state.players.find((p) => p.id === senderPlayerId);
    if (!me || me.role !== 'hider') return { state, error: 'Only Hiders can plant decoys.' };
    if (!state.spots.some((s) => s.id === action.spotId)) return { state, error: 'Invalid spot.' };
    if (me.spotId === action.spotId) return { state, error: 'Pick a DIFFERENT spot for your decoy!' };

    const players = state.players.map((p) =>
      p.id === senderPlayerId ? { ...p, decoySpotId: action.spotId } : p
    );
    return {
      state: { ...state, players, seq },
    };
  }

  if (action.type === 'CHECK_SPOT') {
    if (state.phase !== 'seek') return { state, error: 'Wait for all Hiders to hide!' };
    if (seeker.id !== senderPlayerId) return { state, error: 'Only the Seeker can check spots!' };
    if (state.revealedSpots[action.spotId]) return { state, error: 'Spot already checked!' };
    const spot = state.spots.find((s) => s.id === action.spotId);
    if (!spot) return { state, error: 'Invalid spot.' };

    const foundHiders = state.players.filter(
      (p) => p.role === 'hider' && !p.caught && p.spotId === action.spotId
    );
    const decoyOwners = state.players.filter(
      (p) => p.role === 'hider' && p.decoySpotId === action.spotId
    );

    let outcome: HsRevealRecord['outcome'] = 'empty';
    let banner = `💨 ${spot.emoji} ${spot.label} was EMPTY!`;
    let players = state.players;
    const events: GameEvent[] = [];

    if (foundHiders.length > 0) {
      outcome = 'caught';
      const foundIds = new Set(foundHiders.map((h) => h.id));
      const names = foundHiders.map((h) => h.nickname).join(', ');
      players = players.map((p) => {
        if (foundIds.has(p.id)) return { ...p, caught: true };
        if (p.id === seeker.id) return { ...p, score: p.score + 100 * foundHiders.length };
        return p;
      });
      banner = `🚨 FOUND ${names} in ${spot.emoji} ${spot.label}! (+${100 * foundHiders.length} pts)`;
      events.push(makeEvent(seq, 'CAUGHT', { spot: spot.label, names, seeker: seeker.nickname }));
    } else if (decoyOwners.length > 0) {
      outcome = 'decoy';
      const ownerIds = new Set(decoyOwners.map((d) => d.id));
      players = players.map((p) => (ownerIds.has(p.id) ? { ...p, score: p.score + 40 } : p));
      banner = `🎭 TRICKED! Fake decoy speaker at ${spot.emoji} ${spot.label}!`;
      events.push(makeEvent(seq, 'DECOY', { spot: spot.label, seeker: seeker.nickname }));
    } else {
      events.push(makeEvent(seq, 'EMPTY', { spot: spot.label, seeker: seeker.nickname }));
    }

    const revealedSpots: Record<string, HsRevealRecord> = {
      ...state.revealedSpots,
      [action.spotId]: {
        spotId: action.spotId,
        outcome,
        foundNames: foundHiders.map((h) => h.nickname),
      },
    };
    const checksLeft = state.checksLeft - 1;
    const remainingHiders = players.filter((p) => p.role === 'hider' && !p.caught);

    if (remainingHiders.length === 0) {
      return {
        state: finishRound(
          { ...state, players, revealedSpots, checksLeft, seq },
          `🎉 ${seeker.nickname} caught EVERYONE!`,
          seq
        ),
        events,
      };
    }
    if (checksLeft <= 0) {
      return {
        state: finishRound(
          { ...state, players, revealedSpots, checksLeft: 0, seq },
          `🌅 Out of checks! ${remainingHiders.length} Hider(s) escaped!`,
          seq
        ),
        events,
      };
    }
    return {
      state: {
        ...state,
        players,
        revealedSpots,
        checksLeft,
        lastBanner: banner,
        seq,
      },
      events,
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectHsForPlayer(state: HsState, playerId: string): HsPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const isSeeker = me?.role === 'seeker';
  const revealAll = state.phase === 'round-over' || state.phase === 'finished';

  return {
    config: state.config,
    round: state.round,
    maxRounds: state.config.rounds,
    phase: state.phase,
    myRole: me?.role ?? 'hider',
    mySpotId: me?.spotId ?? null,
    myDecoySpotId: me?.decoySpotId ?? null,
    spots: state.spots,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      role: p.role,
      locked: p.role === 'hider' ? p.spotId !== null : true,
      caught: p.caught,
      score: p.score,
      spotId: revealAll || !isSeeker || p.id === playerId || p.caught ? p.spotId : null,
    })),
    seekerId: state.players[state.seekerIndex]?.id ?? '',
    checksLeft: state.checksLeft,
    revealedSpots: state.revealedSpots,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getHsBotMove(state: HsState, botId: string): HsAction | null {
  if (state.phase === 'finished' || state.phase === 'round-over') return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return null;

  if (state.phase === 'hide' && bot.role === 'hider') {
    if (!bot.spotId) {
      const pick = state.spots[Math.floor(Math.random() * state.spots.length)];
      return { type: 'HIDE', spotId: pick.id };
    }
    if (!bot.decoySpotId && Math.random() < 0.6) {
      const others = state.spots.filter((s) => s.id !== bot.spotId);
      const decoy = others[Math.floor(Math.random() * others.length)];
      if (decoy) return { type: 'DECOY', spotId: decoy.id };
    }
    return null;
  }

  if (state.phase === 'seek' && bot.role === 'seeker') {
    const unchecked = state.spots.filter((s) => !state.revealedSpots[s.id]);
    if (unchecked.length === 0) return null;
    const pick = unchecked[Math.floor(Math.random() * unchecked.length)];
    return { type: 'CHECK_SPOT', spotId: pick.id };
  }

  return null;
}

export function formatHsLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    if (e.type === 'CAUGHT') {
      return { id: e.id, text: `🚨 ${p.seeker} caught ${p.names} in ${p.spot}!`, tone: 'danger', timestamp: e.timestamp };
    }
    if (e.type === 'DECOY') {
      return { id: e.id, text: `🎭 ${p.seeker} fell for a Decoy at ${p.spot}!`, tone: 'warning', timestamp: e.timestamp };
    }
    return { id: e.id, text: `💨 ${p.spot} was empty`, tone: 'neutral', timestamp: e.timestamp };
  });
}
