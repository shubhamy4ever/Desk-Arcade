export type PlayStyle = 'silent' | 'hangout' | 'both';

export type GameCategory =
  | 'arcade'
  | 'grid'
  | 'cards'
  | 'simultaneous'
  | 'board'
  | 'physics'
  | 'party';

export type TurnTimerOption = 0 | 15 | 25 | 40;
export type BotDifficulty = 'chill' | 'normal' | 'smart';

export interface TournamentState {
  active: boolean;
  totalGames: number;
  queue: string[];
  currentIndex: number;
  scores: Record<string, number>;
  history: Array<{ gameId: string; winnerId: string | null }>;
  championId: string | null;
}

export interface PlayerProfile {
  playerId: string;
  nickname: string;
  color: string;
  emoji: string;
}

export interface RoomPlayer extends PlayerProfile {
  seat: number;
  isHost: boolean;
  isConnected: boolean;
  isBot?: boolean;
  isLocal?: boolean;
  lastSeenAt: number;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  color: string;
  emoji: string;
  wins: number;
  played: number;
  streak: number;
  bestStreak: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  color: string;
  text: string;
  isPing?: boolean;
  timestamp: number;
}

export const QUICK_PINGS = ['Wait 2m', 'Your turn', 'GG', 'Rematch?'] as const;

export interface GameEvent {
  id: string;
  type: string;
  payload?: unknown;
  timestamp: number;
}

export interface GameLogEntry {
  id: string;
  text: string;
  tone?: 'neutral' | 'info' | 'danger' | 'success' | 'warning';
  actorName?: string;
  actorColor?: string;
  timestamp: number;
}

export interface ReactionEvent {
  id: string;
  playerId: string;
  nickname: string;
  color: string;
  emoji: string;
  timestamp: number;
}

export type RoomPhase = 'lobby' | 'playing' | 'victory';

export interface LastActionSummary {
  eventId: number;
  actorId: string | null;
  actorName: string;
  verb: string;
  tone: 'neutral' | 'good' | 'danger' | 'special';
}

export interface ActiveGamePublicSnapshot {
  gameId: string;
  view: unknown;
  events: GameEvent[];
  log: GameLogEntry[];
  lastAction: LastActionSummary | null;
  winnerId: string | null;
  startedAt: number;
  turnDeadline: number | null;
  turnOwnerId: string | null;
}

export interface RoomPublicView {
  roomCode: string;
  phase: RoomPhase;
  hostPlayerId: string;
  selectedGameId: string;
  gameConfig: unknown;
  turnTimerSeconds: TurnTimerOption;
  botDifficulty: BotDifficulty;
  tournament: TournamentState | null;
  players: RoomPlayer[];
  spectators: RoomPlayer[];
  leaderboard: LeaderboardEntry[];
  chat: ChatMessage[];
  activeGame: ActiveGamePublicSnapshot | null;
  serverTime: number;
}

// Guest -> Host application messages (inside relay TO_HOST envelope)
export type ClientMessage =
  | { type: 'JOIN'; profile: PlayerProfile }
  | { type: 'UPDATE_PROFILE'; profile: PlayerProfile }
  | { type: 'GAME_ACTION'; action: unknown }
  | { type: 'REACTION'; emoji: string }
  | { type: 'CHAT'; text: string; isPing?: boolean }
  | { type: 'LEAVE' }
  | { type: 'PING'; ts: number };

// Host -> Guest application messages (inside relay FROM_HOST envelope)
export type HostMessage =
  | { type: 'SYNC_STATE'; room: RoomPublicView; youPlayerId: string }
  | { type: 'REACTION'; reaction: ReactionEvent }
  | { type: 'CHAT'; message: ChatMessage }
  | { type: 'ERROR'; message: string; code?: string }
  | { type: 'PONG'; ts: number }
  | { type: 'KICKED'; reason: string };

// Dumb Relay WebSocket Wire Protocol
export type RelayToServer =
  | { type: 'REGISTER_HOST' }
  | { type: 'TO_HOST'; payload: ClientMessage }
  | { type: 'FROM_HOST'; to: string | 'ALL'; payload: HostMessage };

export type RelayFromServer =
  | { type: 'WELCOME'; connectionId: string; role: 'host' | 'guest' }
  | {
      type: 'HOST_REGISTERED';
      connectionId: string;
      ips: string[];
      primaryIp: string;
      httpPort: number;
      wsPort: number;
    }
  | { type: 'CLIENT_CONNECTED'; connectionId: string }
  | { type: 'CLIENT_DISCONNECTED'; connectionId: string }
  | { type: 'TO_HOST'; from: string; payload: ClientMessage }
  | { type: 'FROM_HOST'; to: string | 'ALL'; payload: HostMessage }
  | { type: 'HOST_DISCONNECTED' }
  | { type: 'HOST_READY' }
  | { type: 'ERROR'; message: string };

export interface ServerInfo {
  ips: string[];
  primaryIp: string;
  httpPort: number;
  wsPort: number;
  mode: 'android-native' | 'dev-relay' | 'online' | 'guest';
  roomCode?: string;
  shareUrl?: string;
}

export const QUICK_REACTIONS = ['🔥', '😂', '💀', '👀', '👏'] as const;

