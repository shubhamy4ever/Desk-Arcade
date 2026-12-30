import { ATLAS_PLACE_SET } from '../../data/words/atlasPlaces';
import type { RoomPlayer } from '../../types/protocol';

export interface AtlasConfig {
  mode: 'classic' | 'bomb';
}

export const DEFAULT_ATLAS_CONFIG: AtlasConfig = { mode: 'bomb' };

export interface AtlasState {
  config: AtlasConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; eliminated: boolean }>;
  usedPlaces: string[];
  requiredLetter: string;
  currentTurnIndex: number;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type AtlasAction = { type: 'SUBMIT'; place: string } | { type: 'TIMEOUT' };

export function createInitialAtlasState(
  roomPlayers: RoomPlayer[],
  config: AtlasConfig = DEFAULT_ATLAS_CONFIG
): AtlasState {
  return {
    config: { ...DEFAULT_ATLAS_CONFIG, ...config },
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
    lastBanner: 'Name a place starting with "I"!',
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
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'TIMEOUT') {
    const players = state.players.map((p, i) => {
      if (i !== pIdx) return p;
      const lives = p.lives - 1;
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
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  const norm = action.place.trim().toLowerCase();
  if (!norm.startsWith(state.requiredLetter.toLowerCase())) {
    return { state, error: `Place must start with "${state.requiredLetter.toUpperCase()}"!` };
  }
  if (state.usedPlaces.includes(norm)) {
    return { state, error: 'Already used!' };
  }
  if (!ATLAS_PLACE_SET.has(norm)) {
    return { state, error: `"${action.place}" is not in the offline Atlas list.` };
  }

  const lastChar = norm[norm.length - 1].toUpperCase();
  return {
    state: {
      ...state,
      usedPlaces: [...state.usedPlaces, norm],
      requiredLetter: lastChar,
      currentTurnIndex: nextAlive(state.players, pIdx),
      lastBanner: `${active.nickname} played "${action.place.trim()}" → next: ${lastChar}`,
      seq: state.seq + 1,
    },
  };
}

