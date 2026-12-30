import { ATLAS_PLACES, ATLAS_PLACE_SET } from '../../data/words/atlasPlaces';
import type { RoomPlayer } from '../../types/protocol';

export interface AtlasConfig {
  mode: 'classic' | 'bomb';
  lenientGroupMode: boolean;
}

export const DEFAULT_ATLAS_CONFIG: AtlasConfig = {
  mode: 'bomb',
  lenientGroupMode: true,
};

export interface AtlasState {
  config: AtlasConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; eliminated: boolean }>;
  usedPlaces: string[];
  requiredLetter: string;
  currentTurnIndex: number;
  lastPlace: string | null;
  lastPlayerId: string | null;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type AtlasAction =
  | { type: 'SUBMIT'; place: string }
  | { type: 'DISPUTE' }
  | { type: 'TIMEOUT' };

function normalizePlace(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createInitialAtlasState(
  roomPlayers: RoomPlayer[],
  config: AtlasConfig = DEFAULT_ATLAS_CONFIG
): AtlasState {
  const safe: AtlasConfig = {
    mode: config.mode === 'classic' ? 'classic' : 'bomb',
    lenientGroupMode: config.lenientGroupMode ?? true,
  };
  return {
    config: safe,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      lives: 3,
      eliminated: false,
    })),
    usedPlaces: [],
    requiredLetter: 'I',
    currentTurnIndex: 0,
    lastPlace: null,
    lastPlayerId: null,
    lastBanner: 'Name any continent, country, state, or city starting with "I"!',
    winnerId: null,
    seq: 0,
  };
}

function nextAlive(players: AtlasState['players'], fromIdx: number): number {
  for (let s = 1; s <= players.length; s++) {
    const idx = (fromIdx + s) % players.length;
    if (!players[idx].eliminated) return idx;
  }
  return fromIdx;
}

export function reduceAtlas(
  state: AtlasState,
  action: AtlasAction,
  senderPlayerId: string
): { state: AtlasState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];

  if (action.type === 'DISPUTE') {
    if (!state.lastPlayerId || !state.lastPlace) return { state, error: 'Nothing to dispute.' };
    if (senderPlayerId === state.lastPlayerId) return { state, error: 'You cannot dispute your own answer.' };
    const idx = state.players.findIndex((p) => p.id === state.lastPlayerId);
    if (idx === -1) return { state, error: 'Player not found.' };
    const challenged = state.players[idx];
    const players = state.players.map((p, i) => {
      if (i !== idx) return p;
      const lives = Math.max(0, p.lives - 1);
      return { ...p, lives, eliminated: lives <= 0 };
    });
    const alive = players.filter((p) => !p.eliminated);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    return {
      state: {
        ...state,
        players,
        usedPlaces: state.usedPlaces.filter((w) => w !== state.lastPlace),
        lastBanner: `⚖️ Disputed! "${state.lastPlace}" rejected — ${challenged.nickname} lost a life!`,
        lastPlace: null,
        lastPlayerId: null,
        currentTurnIndex: winnerId ? pIdx : players[pIdx].eliminated ? nextAlive(players, pIdx) : pIdx,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'TIMEOUT') {
    const players = state.players.map((p, i) => {
      if (i !== pIdx) return p;
      const lives = Math.max(0, p.lives - 1);
      return { ...p, lives, eliminated: lives <= 0 };
    });
    const alive = players.filter((p) => !p.eliminated);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    return {
      state: {
        ...state,
        players,
        currentTurnIndex: winnerId ? pIdx : nextAlive(players, pIdx),
        lastBanner: `💥 ${active.nickname} lost a life!`,
        lastPlace: null,
        lastPlayerId: null,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  const norm = normalizePlace(action.place);
  if (norm.length < 2) {
    return { state, error: 'Enter a valid place name (at least 2 letters).' };
  }
  if (!norm.startsWith(state.requiredLetter.toLowerCase())) {
    return { state, error: `Place must start with "${state.requiredLetter.toUpperCase()}"!` };
  }
  if (state.usedPlaces.includes(norm)) {
    return { state, error: `"${action.place.trim()}" was already used!` };
  }
  if (!state.config.lenientGroupMode && !ATLAS_PLACE_SET.has(norm)) {
    return { state, error: `"${action.place.trim()}" is not in the strict Atlas list. Turn on Lenient Mode to allow all real places!` };
  }

  const alphaOnly = norm.replace(/[^a-z]/g, '');
  const lastChar = (alphaOnly[alphaOnly.length - 1] || state.requiredLetter).toUpperCase();
  const inDict = ATLAS_PLACE_SET.has(norm);
  return {
    state: {
      ...state,
      usedPlaces: [...state.usedPlaces, norm],
      requiredLetter: lastChar,
      lastPlace: norm,
      lastPlayerId: active.id,
      currentTurnIndex: nextAlive(state.players, pIdx),
      lastBanner: `${active.nickname} played "${action.place.trim()}"${inDict ? '' : ' (custom — opponents can dispute)'} → next: ${lastChar}`,
      seq: state.seq + 1,
    },
  };
}

export function getAtlasBotMove(state: AtlasState, botId: string): AtlasAction | null {
  if (state.winnerId) return null;
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== botId) return null;

  const used = new Set(state.usedPlaces);
  const req = state.requiredLetter.toLowerCase();
  const candidates = ATLAS_PLACES.filter((p) => p.startsWith(req) && !used.has(p));
  if (candidates.length === 0) {
    return { type: 'TIMEOUT' };
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const pretty = pick.replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { type: 'SUBMIT', place: pretty };
}
