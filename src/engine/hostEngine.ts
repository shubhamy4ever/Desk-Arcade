import type {
  BotDifficulty,
  ChatMessage,
  GameEvent,
  GameLogEntry,
  LastActionSummary,
  LeaderboardEntry,
  PlayerProfile,
  ReactionEvent,
  RoomPhase,
  RoomPlayer,
  RoomPublicView,
  TournamentState,
  TurnTimerOption,
} from '../types/protocol';
import type { GamePlugin } from '../games/types';
import { pickDistinctColor } from './colors';

const MAX_LOG_ENTRIES = 200;
const MAX_CHAT_MESSAGES = 50;
const EMPTY_EVENTS: GameEvent[] = [];
const EMPTY_LOG: GameLogEntry[] = [];
/** High-frequency real-time simulation/pointer actions must never spam logs, GC arrays, or SFX. */
const HIGH_FREQ_ACTIONS = new Set([
  'STEP_SIM',
  'TICK_SIM',
  'TICK',
  'MOVE_MALLET',
  'MOVE',
  'AIM',
  'CHARGE_DOWN',
  'CHARGE_UP',
  'SPRINT_DOWN',
  'SPRINT_UP',
  'FLIP_DOWN',
  'FLIP_UP',
]);
const BOT_NAMES = ['Byte', 'Pixel', 'Nova', 'Zed', 'Echo', 'Chip', 'Volt'];
const BOT_EMOJIS = ['🤖', '🦾', '⚙️', '🛸', '🎯', '💻', '🔋'];
const LOCAL_NAMES = ['Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6', 'Player 7', 'Player 8'];
const LOCAL_EMOJIS = ['😎', '🦊', '🐼', '🐯', '🦁', '🐸', '🐙'];

export interface HostRoomState {
  roomCode: string;
  phase: RoomPhase;
  hostPlayerId: string;
  selectedGameId: string;
  gameConfigs: Record<string, unknown>;
  turnTimerSeconds: TurnTimerOption;
  botDifficulty: BotDifficulty;
  tournament: TournamentState | null;
  players: RoomPlayer[];
  spectators: RoomPlayer[];
  leaderboard: Record<string, LeaderboardEntry>;
  chat: ChatMessage[];
  connectionToPlayerId: Record<string, string>;
  activeGame: {
    gameId: string;
    state: unknown;
    events: GameEvent[];
    log: GameLogEntry[];
    actionEventId: number;
    lastAction: LastActionSummary | null;
    winnerId: string | null;
    startedAt: number;
    turnDeadline: number | null;
    turnOwnerId: string | null;
  } | null;
}

export type HostEngineAction =
  | { type: 'PLAYER_JOIN'; connectionId: string | null; profile: PlayerProfile }
  | { type: 'PLAYER_UPDATE_PROFILE'; playerId: string; profile: Partial<PlayerProfile> }
  | { type: 'PLAYER_DISCONNECT'; connectionId: string }
  | { type: 'PLAYER_LEAVE'; playerId: string }
  | { type: 'PLAYER_KICK'; requesterPlayerId: string; targetPlayerId: string }
  | { type: 'ADD_BOT'; requesterPlayerId: string }
  | { type: 'REMOVE_BOT'; requesterPlayerId: string; targetPlayerId: string }
  | { type: 'ADD_LOCAL_PLAYER'; requesterPlayerId: string; nickname?: string }
  | { type: 'REMOVE_LOCAL_PLAYER'; requesterPlayerId: string; targetPlayerId: string }
  | { type: 'SET_BOT_DIFFICULTY'; requesterPlayerId: string; difficulty: BotDifficulty }
  | { type: 'SELECT_GAME'; requesterPlayerId: string; gameId: string }
  | { type: 'UPDATE_GAME_CONFIG'; requesterPlayerId: string; gameId: string; config: unknown }
  | { type: 'SET_TURN_TIMER'; requesterPlayerId: string; seconds: TurnTimerOption }
  | { type: 'START_GAME'; requesterPlayerId: string }
  | { type: 'GAME_ACTION'; playerId: string; action: unknown }
  | { type: 'FORCE_SKIP_TURN'; requesterPlayerId: string; afkOnly?: boolean }
  | { type: 'TIMER_EXPIRED' }
  | { type: 'SEND_CHAT'; playerId: string; text: string; isPing?: boolean }
  | { type: 'PLAY_AGAIN'; requesterPlayerId: string }
  | { type: 'SWAP_TEAMS'; requesterPlayerId: string }
  | { type: 'BACK_TO_LOBBY'; requesterPlayerId: string }
  | { type: 'START_TOURNAMENT'; requesterPlayerId: string; gameIds: string[] }
  | { type: 'NEXT_TOURNAMENT_GAME'; requesterPlayerId: string }
  | { type: 'END_TOURNAMENT'; requesterPlayerId: string };

export interface HostEngineResult {
  state: HostRoomState;
  error?: string;
  events?: GameEvent[];
  chatMessage?: ChatMessage;
}

function formatFallbackLogEntries(
  plugin: GamePlugin,
  events: GameEvent[],
  action: unknown,
  actor: RoomPlayer | undefined,
  now: number
): GameLogEntry[] {
  const actorName = actor?.nickname ?? 'Player';
  const actorColor = actor?.color;

  if (events.length > 0) {
    const entries: GameLogEntry[] = [];
    for (const evt of events.slice(0, 6)) {
      const p = (evt.payload && typeof evt.payload === 'object' ? evt.payload : {}) as Record<string, unknown>;
      const humanType = evt.type
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const detail =
        typeof p.message === 'string'
          ? p.message
          : typeof p.text === 'string'
            ? p.text
            : typeof p.reason === 'string'
              ? p.reason
              : '';
      const text = detail ? `${actorName}: ${detail}` : `${actorName} — ${humanType}`;
      const lower = `${evt.type} ${detail}`.toLowerCase();
      const tone: GameLogEntry['tone'] =
        /win|victory|solved|match|goal|score|caught/.test(lower)
          ? 'success'
          : /boom|eliminat|bomb|trap|fail|out|lose|foul|chomped|explosion/.test(lower)
            ? 'danger'
            : /warn|skip|timer|dispute|pass|bluff|nope|steal/.test(lower)
              ? 'warning'
              : 'neutral';
      entries.push({
        id: `log_auto_${evt.id}_${Math.random().toString(36).slice(2, 5)}`,
        text,
        tone,
        actorName,
        actorColor,
        timestamp: evt.timestamp || now,
      });
    }
    return entries;
  }

  // Even when a plugin emitted zero events, record a compact readable action line
  const a = (action && typeof action === 'object' ? action : {}) as Record<string, unknown>;
  const actType = typeof a.type === 'string' ? a.type.toLowerCase().replace(/_/g, ' ') : 'played a move';
  return [
    {
      id: `log_act_${now}_${Math.random().toString(36).slice(2, 6)}`,
      text: `${plugin.icon} ${actorName} ${actType}`,
      tone: 'neutral',
      actorName,
      actorColor,
      timestamp: now,
    },
  ];
}

function inferActionTone(text: string, hasWinner: boolean): LastActionSummary['tone'] {
  if (hasWinner) return 'good';
  const lower = text.toLowerCase();
  if (/bluff caught|caught|liar|explod|boom|boom|eliminat|lost|trap|out|foul|steal|assassin|coup|vote/.test(lower)) {
    return 'danger';
  }
  if (/honest|won|win|bingo|goal|score|perfect|saved|defuse|match|unlock|home/.test(lower)) {
    return 'good';
  }
  if (/burn|nope|attack|shuffle|wild|double|swap|cascade|wave|block|challenge|mr\.?\s*white/.test(lower)) {
    return 'special';
  }
  return 'neutral';
}

function buildLastActionSummary(
  plugin: GamePlugin,
  prevState: unknown,
  action: unknown,
  nextState: unknown,
  actorId: string | null,
  actorName: string,
  newLogEntries: GameLogEntry[],
  winnerId: string | null,
  eventId: number
): LastActionSummary {
  if (plugin.describeAction) {
    try {
      const desc = plugin.describeAction(prevState, action, nextState, actorName);
      if (typeof desc === 'string' && desc.trim()) {
        return {
          eventId,
          actorId,
          actorName,
          verb: desc.trim().slice(0, 96),
          tone: inferActionTone(desc, Boolean(winnerId)),
        };
      }
      if (desc && typeof desc === 'object' && desc.verb.trim()) {
        return {
          eventId,
          actorId,
          actorName,
          verb: desc.verb.trim().slice(0, 96),
          tone: desc.tone ?? inferActionTone(desc.verb, Boolean(winnerId)),
        };
      }
    } catch {
      // fall through to automatic synthesis
    }
  }

  if (newLogEntries.length > 0) {
    const latest = newLogEntries[newLogEntries.length - 1];
    const clean = latest.text.trim().slice(0, 96);
    if (clean) {
      const tone: LastActionSummary['tone'] =
        latest.tone === 'danger'
          ? 'danger'
          : latest.tone === 'success'
            ? 'good'
            : latest.tone === 'warning'
              ? 'special'
              : 'neutral';
      return {
        eventId,
        actorId,
        actorName: latest.actorName || actorName,
        verb: clean,
        tone,
      };
    }
  }

  const a = (action && typeof action === 'object' ? action : {}) as Record<string, unknown>;
  const rawType = typeof a.type === 'string' ? a.type : 'move';
  const humanized = rawType.toLowerCase().replace(/_/g, ' ');
  return {
    eventId,
    actorId,
    actorName,
    verb: winnerId ? `won the match!` : `${humanized}`,
    tone: winnerId ? 'good' : 'neutral',
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function createHostRoom(
  hostProfile: PlayerProfile,
  plugins: GamePlugin[],
  defaultGameId?: string
): HostRoomState {
  const firstPlugin = plugins.find((p) => p.id === defaultGameId) || plugins[0];
  if (!firstPlugin) {
    throw new Error('At least one game plugin must be registered.');
  }

  const gameConfigs: Record<string, unknown> = {};
  for (const plugin of plugins) {
    gameConfigs[plugin.id] = plugin.defaultConfig;
  }

  const hostPlayer: RoomPlayer = {
    playerId: hostProfile.playerId,
    nickname: hostProfile.nickname.trim().slice(0, 18) || 'Host',
    color: hostProfile.color || pickDistinctColor([], 0),
    emoji: hostProfile.emoji || '⚡',
    seat: 0,
    isHost: true,
    isConnected: true,
    lastSeenAt: Date.now(),
  };

  return {
    roomCode: generateRoomCode(),
    phase: 'lobby',
    hostPlayerId: hostPlayer.playerId,
    selectedGameId: firstPlugin.id,
    gameConfigs,
    turnTimerSeconds: 0,
    botDifficulty: 'normal',
    tournament: null,
    players: [hostPlayer],
    spectators: [],
    leaderboard: {},
    chat: [],
    connectionToPlayerId: {},
    activeGame: null,
  };
}

function reassignSeats(players: RoomPlayer[]): RoomPlayer[] {
  return players.map((p, idx) => ({ ...p, seat: idx }));
}

function ensureUniqueColors(players: RoomPlayer[], targetId: string, preferred: string): string {
  const usedByOthers = players
    .filter((p) => p.playerId !== targetId)
    .map((p) => p.color);
  if (!usedByOthers.some((c) => c.toUpperCase() === preferred.toUpperCase())) {
    return preferred;
  }
  return pickDistinctColor(usedByOthers, players.length);
}

function recordMatchResult(
  current: Record<string, LeaderboardEntry>,
  players: RoomPlayer[],
  winnerId: string | null
): Record<string, LeaderboardEntry> {
  if (!winnerId) return current;
  const next = { ...current };
  for (const p of players) {
    const prev = next[p.playerId] || {
      playerId: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      wins: 0,
      played: 0,
      streak: 0,
      bestStreak: 0,
    };
    const won = p.playerId === winnerId;
    const streak = won ? prev.streak + 1 : 0;
    next[p.playerId] = {
      ...prev,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      wins: prev.wins + (won ? 1 : 0),
      played: prev.played + 1,
      streak,
      bestStreak: Math.max(prev.bestStreak, streak),
    };
  }
  return next;
}

function computeDeadline(
  timerSeconds: TurnTimerOption,
  turnOwnerId: string | null,
  winnerId: string | null,
  now: number
): number | null {
  if (winnerId || timerSeconds <= 0 || !turnOwnerId) return null;
  return now + timerSeconds * 1000;
}

function promoteSpectatorsToPlayers(state: HostRoomState, plugin?: GamePlugin): HostRoomState {
  if (state.spectators.length === 0) return state;
  const maxPlayers = plugin?.maxPlayers ?? 12;
  const nextPlayers = [...state.players];
  const remainingSpectators: RoomPlayer[] = [];

  for (const sp of state.spectators) {
    if (nextPlayers.length < maxPlayers) {
      nextPlayers.push({
        ...sp,
        color: ensureUniqueColors(nextPlayers, sp.playerId, sp.color),
        seat: nextPlayers.length,
      });
    } else {
      remainingSpectators.push(sp);
    }
  }

  return {
    ...state,
    players: reassignSeats(nextPlayers),
    spectators: remainingSpectators,
  };
}

export function hostReduce(
  state: HostRoomState,
  action: HostEngineAction,
  pluginMap: Map<string, GamePlugin>,
  now = Date.now()
): HostEngineResult {
  switch (action.type) {
    case 'PLAYER_JOIN': {
      const cleanName = action.profile.nickname.trim().slice(0, 18) || 'Player';
      const nextConnMap = { ...state.connectionToPlayerId };
      if (action.connectionId) {
        for (const [cid, pid] of Object.entries(nextConnMap)) {
          if (pid === action.profile.playerId && cid !== action.connectionId) {
            delete nextConnMap[cid];
          }
        }
        nextConnMap[action.connectionId] = action.profile.playerId;
      }

      const existingIdx = state.players.findIndex(
        (p) => p.playerId === action.profile.playerId
      );
      if (existingIdx !== -1) {
        const existing = state.players[existingIdx];
        const color =
          state.phase === 'lobby'
            ? ensureUniqueColors(state.players, existing.playerId, action.profile.color || existing.color)
            : existing.color;
        const nextPlayers = [...state.players];
        nextPlayers[existingIdx] = {
          ...existing,
          nickname: cleanName,
          emoji: action.profile.emoji || existing.emoji,
          color,
          isConnected: true,
          lastSeenAt: now,
        };
        return {
          state: { ...state, players: nextPlayers, connectionToPlayerId: nextConnMap },
        };
      }

      const existingSpecIdx = state.spectators.findIndex(
        (p) => p.playerId === action.profile.playerId
      );
      if (existingSpecIdx !== -1) {
        const nextSpecs = [...state.spectators];
        nextSpecs[existingSpecIdx] = {
          ...nextSpecs[existingSpecIdx],
          nickname: cleanName,
          emoji: action.profile.emoji || nextSpecs[existingSpecIdx].emoji,
          isConnected: true,
          lastSeenAt: now,
        };
        return {
          state: { ...state, spectators: nextSpecs, connectionToPlayerId: nextConnMap },
        };
      }

      const selectedPlugin = pluginMap.get(state.selectedGameId);
      const maxPlayers = selectedPlugin?.maxPlayers ?? 12;

      // Late joiners during an active match or full lobby enter as spectators!
      if (state.phase !== 'lobby' || state.players.length >= maxPlayers) {
        const spec: RoomPlayer = {
          playerId: action.profile.playerId,
          nickname: cleanName,
          color: action.profile.color || pickDistinctColor(state.players.map((p) => p.color), state.spectators.length),
          emoji: action.profile.emoji || '👀',
          seat: -1,
          isHost: false,
          isConnected: true,
          lastSeenAt: now,
        };
        return {
          state: {
            ...state,
            spectators: [...state.spectators, spec],
            connectionToPlayerId: nextConnMap,
          },
        };
      }

      const assignedColor = ensureUniqueColors(
        state.players,
        action.profile.playerId,
        action.profile.color ||
          pickDistinctColor(state.players.map((p) => p.color), state.players.length)
      );

      const newPlayer: RoomPlayer = {
        playerId: action.profile.playerId,
        nickname: cleanName,
        color: assignedColor,
        emoji: action.profile.emoji || '🎮',
        seat: state.players.length,
        isHost: action.profile.playerId === state.hostPlayerId,
        isConnected: true,
        lastSeenAt: now,
      };

      return {
        state: {
          ...state,
          players: [...state.players, newPlayer],
          connectionToPlayerId: nextConnMap,
        },
      };
    }

    case 'PLAYER_UPDATE_PROFILE': {
      const idx = state.players.findIndex((p) => p.playerId === action.playerId);
      if (idx !== -1) {
        const current = state.players[idx];
        const nextColor =
          action.profile.color && state.phase === 'lobby'
            ? ensureUniqueColors(state.players, current.playerId, action.profile.color)
            : current.color;
        const nextPlayers = [...state.players];
        nextPlayers[idx] = {
          ...current,
          nickname: action.profile.nickname
            ? action.profile.nickname.trim().slice(0, 18) || current.nickname
            : current.nickname,
          emoji: action.profile.emoji || current.emoji,
          color: nextColor,
          lastSeenAt: now,
        };
        return { state: { ...state, players: nextPlayers } };
      }
      const spIdx = state.spectators.findIndex((p) => p.playerId === action.playerId);
      if (spIdx !== -1) {
        const cur = state.spectators[spIdx];
        const nextSpecs = [...state.spectators];
        nextSpecs[spIdx] = {
          ...cur,
          nickname: action.profile.nickname
            ? action.profile.nickname.trim().slice(0, 18) || cur.nickname
            : cur.nickname,
          emoji: action.profile.emoji || cur.emoji,
          color: action.profile.color || cur.color,
          lastSeenAt: now,
        };
        return { state: { ...state, spectators: nextSpecs } };
      }
      return { state };
    }

    case 'PLAYER_DISCONNECT': {
      const playerId = state.connectionToPlayerId[action.connectionId];
      const nextConnMap = { ...state.connectionToPlayerId };
      delete nextConnMap[action.connectionId];
      if (!playerId) {
        return { state: { ...state, connectionToPlayerId: nextConnMap } };
      }
      return {
        state: {
          ...state,
          players: state.players.map((p) =>
            p.playerId === playerId ? { ...p, isConnected: false, lastSeenAt: now } : p
          ),
          spectators: state.spectators.map((p) =>
            p.playerId === playerId ? { ...p, isConnected: false, lastSeenAt: now } : p
          ),
          connectionToPlayerId: nextConnMap,
        },
      };
    }

    case 'PLAYER_LEAVE': {
      if (action.playerId === state.hostPlayerId) return { state };
      const nextConnMap = { ...state.connectionToPlayerId };
      for (const [cid, pid] of Object.entries(nextConnMap)) {
        if (pid === action.playerId) delete nextConnMap[cid];
      }
      const nextSpecs = state.spectators.filter((p) => p.playerId !== action.playerId);
      if (state.phase === 'lobby') {
        const nextPlayers = reassignSeats(
          state.players.filter((p) => p.playerId !== action.playerId)
        );
        return {
          state: {
            ...state,
            players: nextPlayers,
            spectators: nextSpecs,
            connectionToPlayerId: nextConnMap,
          },
        };
      }
      return {
        state: {
          ...state,
          players: state.players.map((p) =>
            p.playerId === action.playerId ? { ...p, isConnected: false, lastSeenAt: now } : p
          ),
          spectators: nextSpecs,
          connectionToPlayerId: nextConnMap,
        },
      };
    }

    case 'PLAYER_KICK': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can remove players.' };
      }
      if (action.targetPlayerId === state.hostPlayerId) {
        return { state, error: 'Host cannot kick themselves.' };
      }
      const nextConnMap = { ...state.connectionToPlayerId };
      for (const [cid, pid] of Object.entries(nextConnMap)) {
        if (pid === action.targetPlayerId) delete nextConnMap[cid];
      }
      // Mid-match kicks convert the seat into a Bot so activeGame.state stays 100% synced!
      if (state.phase === 'playing' || (state.phase === 'victory' && state.activeGame)) {
        const nextPlayers = state.players.map((p) =>
          p.playerId === action.targetPlayerId
            ? {
                ...p,
                isBot: true,
                isConnected: false,
                nickname: p.nickname.endsWith('(Bot)') ? p.nickname : `${p.nickname} (Bot)`,
                lastSeenAt: now,
              }
            : p
        );
        const nextSpecs = state.spectators.filter((p) => p.playerId !== action.targetPlayerId);
        return {
          state: {
            ...state,
            players: nextPlayers,
            spectators: nextSpecs,
            connectionToPlayerId: nextConnMap,
          },
        };
      }
      const nextPlayers = reassignSeats(
        state.players.filter((p) => p.playerId !== action.targetPlayerId)
      );
      const nextSpecs = state.spectators.filter((p) => p.playerId !== action.targetPlayerId);
      return {
        state: {
          ...state,
          players: nextPlayers,
          spectators: nextSpecs,
          connectionToPlayerId: nextConnMap,
        },
      };
    }

    case 'ADD_BOT': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can add bots.' };
      }
      if (state.phase !== 'lobby') {
        return { state, error: 'Return to lobby before adding bots.' };
      }
      const plugin = pluginMap.get(state.selectedGameId);
      const maxPlayers = plugin?.maxPlayers ?? 12;
      if (state.players.length >= maxPlayers) {
        return { state, error: `Room is full (max ${maxPlayers} players).` };
      }
      const botIndex = state.players.filter((p) => p.isBot).length;
      const botId = `bot_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const baseName = BOT_NAMES[botIndex % BOT_NAMES.length];
      const bot: RoomPlayer = {
        playerId: botId,
        nickname: `${baseName} (Bot)`,
        color: pickDistinctColor(state.players.map((p) => p.color), state.players.length),
        emoji: BOT_EMOJIS[botIndex % BOT_EMOJIS.length],
        seat: state.players.length,
        isHost: false,
        isConnected: true,
        isBot: true,
        lastSeenAt: now,
      };
      return {
        state: {
          ...state,
          players: [...state.players, bot],
        },
      };
    }

    case 'REMOVE_BOT': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can remove bots.' };
      }
      return {
        state: {
          ...state,
          players: reassignSeats(
            state.players.filter((p) => !(p.playerId === action.targetPlayerId && p.isBot))
          ),
        },
      };
    }

    case 'ADD_LOCAL_PLAYER': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can add local players.' };
      }
      if (state.phase !== 'lobby') {
        return { state, error: 'Return to lobby before adding players.' };
      }
      const plugin = pluginMap.get(state.selectedGameId);
      const maxPlayers = plugin?.maxPlayers ?? 12;
      if (state.players.length >= maxPlayers) {
        return { state, error: `Room is full (max ${maxPlayers} players).` };
      }
      const localCount = state.players.filter((p) => p.isLocal).length;
      const localId = `local_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const localPlayer: RoomPlayer = {
        playerId: localId,
        nickname: action.nickname?.trim().slice(0, 18) || LOCAL_NAMES[localCount % LOCAL_NAMES.length],
        color: pickDistinctColor(state.players.map((p) => p.color), state.players.length),
        emoji: LOCAL_EMOJIS[localCount % LOCAL_EMOJIS.length],
        seat: state.players.length,
        isHost: false,
        isConnected: true,
        isLocal: true,
        lastSeenAt: now,
      };
      return {
        state: {
          ...state,
          players: [...state.players, localPlayer],
        },
      };
    }

    case 'REMOVE_LOCAL_PLAYER': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can remove local players.' };
      }
      return {
        state: {
          ...state,
          players: reassignSeats(
            state.players.filter((p) => !(p.playerId === action.targetPlayerId && p.isLocal))
          ),
        },
      };
    }

    case 'SET_BOT_DIFFICULTY': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can change bot difficulty.' };
      }
      const allowed: BotDifficulty[] = ['chill', 'normal', 'smart'];
      const difficulty = allowed.includes(action.difficulty) ? action.difficulty : 'normal';
      return {
        state: {
          ...state,
          botDifficulty: difficulty,
        },
      };
    }

    case 'SELECT_GAME': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can switch games.' };
      }
      if (!pluginMap.has(action.gameId)) {
        return { state, error: 'Unknown game selected.' };
      }
      return {
        state: {
          ...state,
          selectedGameId: action.gameId,
        },
      };
    }

    case 'UPDATE_GAME_CONFIG': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can change game settings.' };
      }
      if (!pluginMap.has(action.gameId)) {
        return { state, error: 'Unknown game.' };
      }
      return {
        state: {
          ...state,
          gameConfigs: {
            ...state.gameConfigs,
            [action.gameId]: action.config,
          },
        },
      };
    }

    case 'SET_TURN_TIMER': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can configure the turn timer.' };
      }
      const allowed: TurnTimerOption[] = [0, 15, 25, 40];
      const seconds = allowed.includes(action.seconds) ? action.seconds : 0;
      const activeGame = state.activeGame
        ? {
            ...state.activeGame,
            turnDeadline: computeDeadline(
              seconds,
              state.activeGame.turnOwnerId,
              state.activeGame.winnerId,
              now
            ),
          }
        : null;
      return {
        state: {
          ...state,
          turnTimerSeconds: seconds,
          activeGame,
        },
      };
    }

    case 'START_GAME': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can start the match.' };
      }
      const plugin = pluginMap.get(state.selectedGameId);
      if (!plugin) return { state, error: 'Selected game is not available.' };

      const promoted = promoteSpectatorsToPlayers(state, plugin);
      if (promoted.players.length < plugin.minPlayers) {
        return {
          state: promoted,
          error: `${plugin.name} needs at least ${plugin.minPlayers} players.`,
        };
      }
      if (promoted.players.length > plugin.maxPlayers) {
        return {
          state: promoted,
          error: `${plugin.name} supports up to ${plugin.maxPlayers} players.`,
        };
      }

      const config = promoted.gameConfigs[plugin.id] ?? plugin.defaultConfig;
      const initialGameState = plugin.createInitialState(promoted.players, config);
      const winnerId = plugin.getWinnerId(initialGameState);
      const turnOwnerId = plugin.getCurrentTurnPlayerId
        ? plugin.getCurrentTurnPlayerId(initialGameState)
        : null;

      return {
        state: {
          ...promoted,
          phase: winnerId ? 'victory' : 'playing',
          activeGame: {
            gameId: plugin.id,
            state: initialGameState,
            events: [
              {
                id: `evt_start_${now}`,
                type: 'GAME_STARTED',
                payload: { gameId: plugin.id },
                timestamp: now,
              },
            ],
            log: [
              {
                id: `log_start_${now}`,
                text: `${plugin.icon} ${plugin.name} started with ${promoted.players.length} players`,
                tone: 'info',
                timestamp: now,
              },
            ],
            actionEventId: 0,
            lastAction: null,
            winnerId,
            startedAt: now,
            turnOwnerId,
            turnDeadline: computeDeadline(promoted.turnTimerSeconds, turnOwnerId, winnerId, now),
          },
        },
      };
    }

    case 'GAME_ACTION': {
      if (state.phase !== 'playing' || !state.activeGame) {
        return { state, error: 'No active match right now.' };
      }
      const isSpectator = state.spectators.some((s) => s.playerId === action.playerId);
      if (isSpectator) {
        return { state, error: 'Spectators cannot make moves during this match.' };
      }

      const plugin = pluginMap.get(state.activeGame.gameId);
      if (!plugin) return { state, error: 'Active game plugin missing.' };

      const result = plugin.reduce(state.activeGame.state, action.action, action.playerId);
      if (result.error) {
        return { state, error: result.error };
      }

      const winnerId = plugin.getWinnerId(result.state);
      const rawEvents = result.events;
      const hasEvents = Boolean(rawEvents && rawEvents.length > 0);
      const nextEvents = hasEvents ? rawEvents! : EMPTY_EVENTS;
      const actionType =
        action.action && typeof action.action === 'object'
          ? (action.action as { type?: unknown }).type
          : undefined;
      const isHighFreq =
        typeof actionType === 'string' && HIGH_FREQ_ACTIONS.has(actionType);

      const pluginLogs =
        hasEvents && plugin.formatLog ? plugin.formatLog(nextEvents, result.state) : [];
      const actor =
        pluginLogs.length === 0 && !isHighFreq
          ? state.players.find((p) => p.playerId === action.playerId)
          : undefined;
      const newLogEntries =
        pluginLogs.length > 0
          ? pluginLogs
          : isHighFreq && !hasEvents
            ? EMPTY_LOG
            : formatFallbackLogEntries(plugin, nextEvents, action.action, actor, now);

      let nextLog = state.activeGame.log;
      if (newLogEntries.length > 0 || winnerId) {
        const merged =
          newLogEntries.length > 0
            ? [...state.activeGame.log, ...newLogEntries]
            : [...state.activeGame.log];
        if (winnerId) {
          const winner = state.players.find((p) => p.playerId === winnerId);
          if (
            winner &&
            !newLogEntries.some((entry) => entry.tone === 'success' && entry.text.includes('won'))
          ) {
            merged.push({
              id: `log_win_${now}_${winnerId}`,
              text: `🏆 ${winner.nickname} won the match!`,
              tone: 'success',
              actorName: winner.nickname,
              actorColor: winner.color,
              timestamp: now,
            });
          }
        }
        nextLog = merged.length > MAX_LOG_ENTRIES ? merged.slice(-MAX_LOG_ENTRIES) : merged;
      }

      const nextTurnOwnerId = plugin.getCurrentTurnPlayerId
        ? plugin.getCurrentTurnPlayerId(result.state)
        : null;
      const turnChanged = nextTurnOwnerId !== state.activeGame.turnOwnerId;
      const nextDeadline = winnerId
        ? null
        : turnChanged || state.activeGame.turnDeadline === null
          ? computeDeadline(state.turnTimerSeconds, nextTurnOwnerId, winnerId, now)
          : state.activeGame.turnDeadline;

      const shouldEmitLastAction =
        !isHighFreq ||
        hasEvents ||
        newLogEntries.length > 0 ||
        Boolean(winnerId) ||
        state.activeGame.lastAction === null;
      const nextEventId = state.activeGame.actionEventId + (shouldEmitLastAction ? 1 : 0);
      const actorPlayer = state.players.find((p) => p.playerId === action.playerId);
      const actorName = actorPlayer?.nickname ?? 'Player';
      const nextLastAction: LastActionSummary | null = shouldEmitLastAction
        ? buildLastActionSummary(
            plugin,
            state.activeGame.state,
            action.action,
            result.state,
            action.playerId,
            actorName,
            newLogEntries,
            winnerId,
            nextEventId
          )
        : state.activeGame.lastAction;

      const nextTournament =
        winnerId && state.tournament?.active
          ? (() => {
              const t = state.tournament!;
              const scores = { ...t.scores };
              // Party Cup podium scoring: strictly use plugin.getRankings when available,
              // otherwise award +3 to the winner ONLY (never arbitrary seat-order points!).
              scores[winnerId] = (scores[winnerId] ?? 0) + 3;
              const rawRanked = plugin.getRankings?.(result.state);
              if (rawRanked && rawRanked.length > 0) {
                const validIds = new Set(state.players.map((p) => p.playerId));
                const seen = new Set<string>([winnerId]);
                const runnersUp: string[] = [];
                for (const id of rawRanked) {
                  if (validIds.has(id) && !seen.has(id)) {
                    seen.add(id);
                    runnersUp.push(id);
                  }
                }
                if (runnersUp[0]) scores[runnersUp[0]] = (scores[runnersUp[0]] ?? 0) + 2;
                if (runnersUp[1]) scores[runnersUp[1]] = (scores[runnersUp[1]] ?? 0) + 1;
              }
              const history = [...t.history, { gameId: state.activeGame!.gameId, winnerId }];
              const done = history.length >= t.queue.length;
              const championId = done
                ? Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] ?? winnerId
                : null;
              return { ...t, scores, history, championId };
            })()
          : state.tournament;

      return {
        state: {
          ...state,
          phase: winnerId ? 'victory' : 'playing',
          tournament: nextTournament,
          leaderboard: winnerId
            ? recordMatchResult(state.leaderboard, state.players, winnerId)
            : state.leaderboard,
          activeGame: {
            ...state.activeGame,
            state: result.state,
            events: nextEvents,
            log: nextLog,
            actionEventId: nextEventId,
            lastAction: nextLastAction,
            winnerId,
            turnOwnerId: nextTurnOwnerId,
            turnDeadline: nextDeadline,
          },
        },
        events: nextEvents,
      };
    }

    case 'FORCE_SKIP_TURN': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can force-skip a turn.' };
      }
      if (state.phase !== 'playing' || !state.activeGame) {
        return { state, error: 'No active match right now.' };
      }
      const plugin = pluginMap.get(state.activeGame.gameId);
      if (!plugin) return { state };
      const ownerId =
        state.activeGame.turnOwnerId ||
        (plugin.getCurrentTurnPlayerId ? plugin.getCurrentTurnPlayerId(state.activeGame.state) : null);

      const pickMove = (gameState: unknown, pid: string) =>
        plugin.getAutoMove
          ? plugin.getAutoMove(gameState, pid)
          : plugin.getBotAction
            ? plugin.getBotAction(gameState, pid, state.botDifficulty)
            : plugin.getBotMove
              ? plugin.getBotMove(gameState, pid)
              : null;

      // Single active turn skip (unless explicitly requested for AFK disconnected players only)
      if (ownerId && !action.afkOnly) {
        const autoMove = pickMove(state.activeGame.state, ownerId);
        if (!autoMove) {
          return { state, error: 'No automatic fallback move available.' };
        }
        const res = hostReduce(
          state,
          { type: 'GAME_ACTION', playerId: ownerId, action: autoMove },
          pluginMap,
          now
        );
        if (res.state.activeGame) {
          const skipped = state.players.find((p) => p.playerId === ownerId);
          return {
            ...res,
            state: {
              ...res.state,
              activeGame: {
                ...res.state.activeGame,
                log: [
                  ...res.state.activeGame.log,
                  {
                    id: `log_skip_${now}`,
                    text: `⏭️ Host skipped ${skipped?.nickname ?? 'player'}'s turn`,
                    tone: 'warning' as const,
                    actorName: skipped?.nickname,
                    actorColor: skipped?.color,
                    timestamp: now,
                  },
                ].slice(-MAX_LOG_ENTRIES),
              },
            },
          };
        }
        return res;
      }

      // Simultaneous / non-turn-based AFK handler: auto-act for all disconnected blocking player(s)!
      const disconnected = state.players.filter((p) => !p.isBot && !p.isConnected);
      if (disconnected.length === 0) {
        return { state, error: 'No disconnected players need auto-acting.' };
      }
      let nextState = state;
      const actedNames: string[] = [];
      for (const p of disconnected) {
        if (nextState.phase !== 'playing' || !nextState.activeGame) break;
        const move = plugin.getBotAction
          ? plugin.getBotAction(nextState.activeGame.state, p.playerId, nextState.botDifficulty)
          : plugin.getBotMove
            ? plugin.getBotMove(nextState.activeGame.state, p.playerId)
            : plugin.getAutoMove
              ? plugin.getAutoMove(nextState.activeGame.state, p.playerId)
              : null;
        if (!move) continue;
        const res = hostReduce(
          nextState,
          { type: 'GAME_ACTION', playerId: p.playerId, action: move },
          pluginMap,
          now
        );
        if (!res.error) {
          nextState = res.state;
          actedNames.push(p.nickname);
        }
      }
      if (actedNames.length === 0) {
        return { state, error: 'Disconnected players have no pending move right now.' };
      }
      if (nextState.activeGame) {
        return {
          state: {
            ...nextState,
            activeGame: {
              ...nextState.activeGame,
              log: [
                ...nextState.activeGame.log,
                {
                  id: `log_afk_${now}`,
                  text: `⏭️ Auto-acted for disconnected: ${actedNames.join(', ')}`,
                  tone: 'warning' as const,
                  timestamp: now,
                },
              ].slice(-MAX_LOG_ENTRIES),
            },
          },
        };
      }
      return { state: nextState };
    }

    case 'TIMER_EXPIRED': {
      if (state.phase !== 'playing' || !state.activeGame) return { state };
      if (!state.activeGame.turnDeadline || now < state.activeGame.turnDeadline) return { state };
      const plugin = pluginMap.get(state.activeGame.gameId);
      if (!plugin) return { state };
      const ownerId =
        state.activeGame.turnOwnerId ||
        (plugin.getCurrentTurnPlayerId ? plugin.getCurrentTurnPlayerId(state.activeGame.state) : null);
      if (!ownerId) return { state };
      const autoMove = plugin.getAutoMove
        ? plugin.getAutoMove(state.activeGame.state, ownerId)
        : plugin.getBotMove
          ? plugin.getBotMove(state.activeGame.state, ownerId)
          : null;
      if (!autoMove) {
        // Extend deadline briefly so we don't spin
        return {
          state: {
            ...state,
            activeGame: {
              ...state.activeGame,
              turnDeadline: computeDeadline(state.turnTimerSeconds, ownerId, null, now),
            },
          },
        };
      }
      const res = hostReduce(
        state,
        { type: 'GAME_ACTION', playerId: ownerId, action: autoMove },
        pluginMap,
        now
      );
      if (res.state.activeGame) {
        const timedOut = state.players.find((p) => p.playerId === ownerId);
        return {
          ...res,
          state: {
            ...res.state,
            activeGame: {
              ...res.state.activeGame,
              log: [
                ...res.state.activeGame.log,
                {
                  id: `log_timer_${now}`,
                  text: `⏱️ Time's up — auto-played for ${timedOut?.nickname ?? 'player'}`,
                  tone: 'warning' as const,
                  actorName: timedOut?.nickname,
                  actorColor: timedOut?.color,
                  timestamp: now,
                },
              ].slice(-MAX_LOG_ENTRIES),
            },
          },
        };
      }
      return res;
    }

    case 'SEND_CHAT': {
      const cleanText = action.text.trim().slice(0, 180);
      if (!cleanText) return { state };
      const sender =
        state.players.find((p) => p.playerId === action.playerId) ||
        state.spectators.find((p) => p.playerId === action.playerId);
      if (!sender) return { state };
      const msg: ChatMessage = {
        id: `chat_${now}_${Math.random().toString(36).slice(2, 6)}`,
        playerId: sender.playerId,
        nickname: sender.nickname,
        color: sender.color,
        text: cleanText,
        isPing: action.isPing,
        timestamp: now,
      };
      return {
        state: {
          ...state,
          chat: [...state.chat, msg].slice(-MAX_CHAT_MESSAGES),
        },
        chatMessage: msg,
      };
    }

    case 'PLAY_AGAIN': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can restart the match.' };
      }
      const gameId = state.activeGame?.gameId || state.selectedGameId;
      const plugin = pluginMap.get(gameId);
      if (!plugin) return { state, error: 'Game plugin missing.' };

      const promoted = promoteSpectatorsToPlayers(state, plugin);
      const config = promoted.gameConfigs[plugin.id] ?? plugin.defaultConfig;
      const initialGameState = plugin.createInitialState(promoted.players, config);
      const turnOwnerId = plugin.getCurrentTurnPlayerId
        ? plugin.getCurrentTurnPlayerId(initialGameState)
        : null;

      return {
        state: {
          ...promoted,
          phase: 'playing',
          selectedGameId: plugin.id,
          activeGame: {
            gameId: plugin.id,
            state: initialGameState,
            events: [
              {
                id: `evt_rematch_${now}`,
                type: 'GAME_STARTED',
                payload: { gameId: plugin.id, rematch: true },
                timestamp: now,
              },
            ],
            log: [
              {
                id: `log_rematch_${now}`,
                text: `🔁 Rematch started — ${plugin.name}`,
                tone: 'info',
                timestamp: now,
              },
            ],
            actionEventId: 0,
            lastAction: null,
            winnerId: null,
            startedAt: now,
            turnOwnerId,
            turnDeadline: computeDeadline(promoted.turnTimerSeconds, turnOwnerId, null, now),
          },
        },
      };
    }

    case 'SWAP_TEAMS': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can swap teams.' };
      }
      if (state.players.length < 2) return { state };
      const rotated = [...state.players.slice(1), state.players[0]].map((p, i) => ({
        ...p,
        seat: i,
      }));
      return hostReduce(
        { ...state, players: rotated },
        { type: 'PLAY_AGAIN', requesterPlayerId: action.requesterPlayerId },
        pluginMap,
        now
      );
    }

    case 'BACK_TO_LOBBY': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can return to the lobby.' };
      }
      const plugin = pluginMap.get(state.selectedGameId);
      const promoted = promoteSpectatorsToPlayers(state, plugin);
      return {
        state: {
          ...promoted,
          phase: 'lobby',
          activeGame: null,
        },
      };
    }

    case 'START_TOURNAMENT': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can start a tournament.' };
      }
      const validIds = action.gameIds.filter((id) => pluginMap.has(id));
      if (validIds.length < 2) {
        return { state, error: 'Pick at least 2 games for a Tournament!' };
      }
      const firstId = validIds[0];
      const tournament: TournamentState = {
        active: true,
        totalGames: validIds.length,
        queue: validIds,
        currentIndex: 0,
        scores: Object.fromEntries(state.players.map((p) => [p.playerId, 0])),
        history: [],
        championId: null,
      };
      const withT: HostRoomState = {
        ...state,
        selectedGameId: firstId,
        tournament,
      };
      return hostReduce(
        withT,
        { type: 'START_GAME', requesterPlayerId: action.requesterPlayerId },
        pluginMap,
        now
      );
    }

    case 'NEXT_TOURNAMENT_GAME': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can advance the tournament.' };
      }
      const t = state.tournament;
      if (!t || !t.active || t.championId) {
        return { state, error: 'No next tournament game.' };
      }
      const nextIndex = t.currentIndex + 1;
      if (nextIndex >= t.queue.length) {
        return { state, error: 'Tournament already completed!' };
      }
      const nextGameId = t.queue[nextIndex];
      const withNext: HostRoomState = {
        ...state,
        selectedGameId: nextGameId,
        tournament: { ...t, currentIndex: nextIndex },
      };
      return hostReduce(
        withNext,
        { type: 'START_GAME', requesterPlayerId: action.requesterPlayerId },
        pluginMap,
        now
      );
    }

    case 'END_TOURNAMENT': {
      if (action.requesterPlayerId !== state.hostPlayerId) {
        return { state, error: 'Only the host can end the tournament.' };
      }
      return {
        state: {
          ...state,
          tournament: null,
          phase: 'lobby',
          activeGame: null,
        },
      };
    }

    default:
      return { state };
  }
}

export function projectStateForPlayer(
  state: HostRoomState,
  playerId: string,
  pluginMap: Map<string, GamePlugin>,
  now = Date.now()
): RoomPublicView {
  let activeGameView: RoomPublicView['activeGame'] = null;

  if (state.activeGame) {
    const plugin = pluginMap.get(state.activeGame.gameId);
    if (plugin) {
      activeGameView = {
        gameId: state.activeGame.gameId,
        view: plugin.projectForPlayer(state.activeGame.state, playerId),
        events: state.activeGame.events,
        log: state.activeGame.log,
        lastAction: state.activeGame.lastAction,
        winnerId: state.activeGame.winnerId,
        startedAt: state.activeGame.startedAt,
        turnDeadline: state.activeGame.turnDeadline,
        turnOwnerId: state.activeGame.turnOwnerId,
      };
    }
  }

  const leaderboard = Object.values(state.leaderboard).sort(
    (a, b) => b.wins - a.wins || b.bestStreak - a.bestStreak || a.nickname.localeCompare(b.nickname)
  );

  return {
    roomCode: state.roomCode,
    phase: state.phase,
    hostPlayerId: state.hostPlayerId,
    selectedGameId: state.selectedGameId,
    gameConfig: state.gameConfigs[state.selectedGameId],
    turnTimerSeconds: state.turnTimerSeconds,
    botDifficulty: state.botDifficulty,
    tournament: state.tournament,
    players: state.players,
    spectators: state.spectators,
    leaderboard,
    chat: state.chat,
    activeGame: activeGameView,
    serverTime: now,
  };
}

export function createReactionEvent(
  state: HostRoomState,
  playerId: string,
  emoji: string,
  now = Date.now()
): ReactionEvent | null {
  const player =
    state.players.find((p) => p.playerId === playerId) ||
    state.spectators.find((p) => p.playerId === playerId);
  if (!player) return null;
  return {
    id: `rx_${now}_${Math.random().toString(36).slice(2, 7)}`,
    playerId: player.playerId,
    nickname: player.nickname,
    color: player.color,
    emoji,
    timestamp: now,
  };
}
