import { create } from 'zustand';
import type { GameLogEntry, RoomPlayer } from '../types/protocol';

export interface BannerItem {
  id: string;
  text: string;
  tone: 'neutral' | 'good' | 'danger' | 'special';
  createdAt: number;
}

export interface LastActionSnapshot {
  eventId: number;
  actorId: string | null;
  verb: string;
  detail?: string;
  tone?: 'neutral' | 'good' | 'danger' | 'special';
}

export interface GameUiStoreState {
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting';
  turnPlayerId: string | null;
  turnDeadline: number | null;
  players: RoomPlayer[];
  logCount: number;
  chatCount: number;
  latestLogEntry: GameLogEntry | null;
  lastAction: LastActionSnapshot | null;
  bannerQueue: BannerItem[];
  showFpsMeter: boolean;

  syncHotRoomState: (patch: {
    connectionStatus?: 'idle' | 'connecting' | 'connected' | 'reconnecting';
    turnPlayerId?: string | null;
    turnDeadline?: number | null;
    players?: RoomPlayer[];
    logCount?: number;
    chatCount?: number;
    latestLogEntry?: GameLogEntry | null;
    lastAction?: LastActionSnapshot | null;
  }) => void;
  pushBanner: (item: Omit<BannerItem, 'id' | 'createdAt'>) => void;
  shiftBanner: () => void;
  setShowFpsMeter: (show: boolean) => void;
  resetMatchUi: () => void;
}

/**
 * Atomic Zustand store for high-frequency HUD state.
 * Subscribing via narrow selectors (e.g. useGameStore(s => s.turnDeadline))
 * guarantees a timer tick, log append, or reconnect pill update NEVER
 * re-renders the active game board or canvas.
 */
export const useGameStore = create<GameUiStoreState>((set) => ({
  connectionStatus: 'idle',
  turnPlayerId: null,
  turnDeadline: null,
  players: [],
  logCount: 0,
  chatCount: 0,
  latestLogEntry: null,
  lastAction: null,
  bannerQueue: [],
  showFpsMeter: false,

  syncHotRoomState: (patch) =>
    set((prev) => {
      let changed = false;
      const next: Partial<GameUiStoreState> = {};
      if (patch.connectionStatus !== undefined && patch.connectionStatus !== prev.connectionStatus) {
        next.connectionStatus = patch.connectionStatus;
        changed = true;
      }
      if (patch.turnPlayerId !== undefined && patch.turnPlayerId !== prev.turnPlayerId) {
        next.turnPlayerId = patch.turnPlayerId;
        changed = true;
      }
      if (patch.turnDeadline !== undefined && patch.turnDeadline !== prev.turnDeadline) {
        next.turnDeadline = patch.turnDeadline;
        changed = true;
      }
      if (patch.players !== undefined && patch.players !== prev.players) {
        next.players = patch.players;
        changed = true;
      }
      if (patch.logCount !== undefined && patch.logCount !== prev.logCount) {
        next.logCount = patch.logCount;
        changed = true;
      }
      if (patch.chatCount !== undefined && patch.chatCount !== prev.chatCount) {
        next.chatCount = patch.chatCount;
        changed = true;
      }
      if (patch.latestLogEntry !== undefined && patch.latestLogEntry !== prev.latestLogEntry) {
        next.latestLogEntry = patch.latestLogEntry;
        changed = true;
      }
      if (patch.lastAction !== undefined && patch.lastAction !== prev.lastAction) {
        next.lastAction = patch.lastAction;
        changed = true;
      }
      return changed ? next : prev;
    }),

  pushBanner: (item) =>
    set((prev) => ({
      bannerQueue: [
        ...prev.bannerQueue.slice(-3),
        {
          ...item,
          id: `bn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        },
      ],
    })),

  shiftBanner: () =>
    set((prev) => ({
      bannerQueue: prev.bannerQueue.slice(1),
    })),

  setShowFpsMeter: (showFpsMeter) => set({ showFpsMeter }),

  resetMatchUi: () =>
    set({
      turnPlayerId: null,
      turnDeadline: null,
      logCount: 0,
      latestLogEntry: null,
      lastAction: null,
      bannerQueue: [],
    }),
}));
