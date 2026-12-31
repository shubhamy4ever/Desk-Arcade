import type { PlayerProfile } from '../types/protocol';
import { AVATAR_EMOJIS, PLAYER_COLORS } from '../engine/colors';

const KEY_PROFILE = 'desk_arcade_profile_v1';
const KEY_LAST_ROOM = 'desk_arcade_last_room_v1';
const KEY_PREFS = 'desk_arcade_prefs_v1';
const KEY_FAVORITES = 'desk_arcade_favorites_v1';
const KEY_RECENTS = 'desk_arcade_recents_v1';

export interface SavedRoomTarget {
  host: string;
  httpPort: number;
  wsPort: number;
  savedAt: number;
}

export interface UserPreferences {
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  reducedMotion: boolean;
  keepScreenOn: boolean;
  showFpsMeter: boolean;
}

export const DEFAULT_PREFS: UserPreferences = {
  hapticsEnabled: true,
  soundEnabled: false,
  soundVolume: 0.7,
  reducedMotion: false,
  keepScreenOn: false,
  showFpsMeter: false,
};

function createPlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `p_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadOrCreateProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(KEY_PROFILE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed.playerId && typeof parsed.playerId === 'string') {
        return {
          playerId: parsed.playerId,
          nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
          color: typeof parsed.color === 'string' ? parsed.color : PLAYER_COLORS[0],
          emoji: typeof parsed.emoji === 'string' ? parsed.emoji : AVATAR_EMOJIS[0],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const randomIdx = Math.floor(Math.random() * AVATAR_EMOJIS.length);
  const profile: PlayerProfile = {
    playerId: createPlayerId(),
    nickname: '',
    color: PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)],
    emoji: AVATAR_EMOJIS[randomIdx],
  };
  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(KEY_PREFS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : false,
        soundVolume:
          typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
            ? Math.max(0, Math.min(1, parsed.soundVolume))
            : 0.7,
        reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : false,
        keepScreenOn: typeof parsed.keepScreenOn === 'boolean' ? parsed.keepScreenOn : false,
        showFpsMeter: typeof parsed.showFpsMeter === 'boolean' ? parsed.showFpsMeter : false,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_PREFS };
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(KEY_PREFS, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function triggerHaptic(pattern: number | number[] = 25): void {
  const prefs = loadPreferences();
  if (!prefs.hapticsEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}

export function loadLastRoom(): SavedRoomTarget | null {
  try {
    const raw = localStorage.getItem(KEY_LAST_ROOM);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRoomTarget;
    if (parsed && typeof parsed.host === 'string' && parsed.httpPort && parsed.wsPort) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveLastRoom(target: SavedRoomTarget): void {
  try {
    localStorage.setItem(KEY_LAST_ROOM, JSON.stringify(target));
  } catch {
    // ignore
  }
}

export function loadFavoriteGames(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FAVORITES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavoriteGames(ids: string[]): void {
  try {
    localStorage.setItem(KEY_FAVORITES, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function loadRecentGames(): string[] {
  try {
    const raw = localStorage.getItem(KEY_RECENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function recordRecentGame(gameId: string): string[] {
  const next = [gameId, ...loadRecentGames().filter((id) => id !== gameId)].slice(0, 4);
  try {
    localStorage.setItem(KEY_RECENTS, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function parseHostAddress(input: string): { host: string; httpPort: number } | null {
  const trimmed = input.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  const host = parts[0]?.trim();
  if (!host) return null;
  const port = parts[1] ? Number(parts[1]) : 8080;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, httpPort: port };
}
