import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface CrocConfig {
  teethCount: 12 | 16;
}

export const DEFAULT_CROC_CONFIG: CrocConfig = { teethCount: 12 };

export interface CrocState {
  config: CrocConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; eliminated: boolean }>;
  turnIndex: number;
  pressedTeeth: number[];
  trapTooth: number; // NEVER leaked in projectForPlayer!
  lastSnapped: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type CrocAction = { type: 'PRESS_TOOTH'; index: number };

function pickTrap(count: number, rng: () => number): number {
  return Math.floor(rng() * count);
}

export function createInitialCrocState(
  roomPlayers: RoomPlayer[],
  config: CrocConfig = DEFAULT_CROC_CONFIG,
  rng: () => number = Math.random
): CrocState {
  const safe = { ...DEFAULT_CROC_CONFIG, ...config };
  return {
    config: safe,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      lives: 2,
      eliminated: false,
    })),
    turnIndex: 0,
    pressedTeeth: [],
    trapTooth: pickTrap(safe.teethCount, rng),
    lastSnapped: false,
    lastBanner: 'Tap a tooth carefully — one of them snaps the jaws!',
    winnerId: null,
    seq: 0,
  };
}

function nextAlive(players: CrocState['players'], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const idx = (from + i) % players.length;
    if (!players[idx].eliminated) return idx;
  }
  return from;
}

export function reduceCroc(
  state: CrocState,
  action: CrocAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: CrocState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const current = state.players[state.turnIndex];
  if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn!' };
  if (action.index < 0 || action.index >= state.config.teethCount) return { state, error: 'Invalid tooth.' };
  if (state.pressedTeeth.includes(action.index)) return { state, error: 'Tooth already pressed.' };

  if (action.index === state.trapTooth) {
    const players = state.players.map((p) =>
      p.id === senderPlayerId
        ? { ...p, lives: p.lives - 1, eliminated: p.lives - 1 <= 0 }
        : p
    );
    const victim = players.find((p) => p.id === senderPlayerId)!;
    const alive = players.filter((p) => !p.eliminated);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    return {
      state: {
        ...state,
        players,
        pressedTeeth: winnerId ? [...state.pressedTeeth, action.index] : [],
        trapTooth: winnerId ? state.trapTooth : pickTrap(state.config.teethCount, rng),
        turnIndex: winnerId ? state.turnIndex : nextAlive(players, state.turnIndex),
        lastSnapped: true,
        lastBanner: winnerId
          ? `🐊 CHOMP! ${victim.nickname} got snapped! ${alive[0].nickname} wins!`
          : `🐊 CHOMP! ${victim.nickname} lost a life (${victim.lives} left) — jaws reset!`,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  return {
    state: {
      ...state,
      pressedTeeth: [...state.pressedTeeth, action.index],
      turnIndex: nextAlive(state.players, state.turnIndex),
      lastSnapped: false,
      lastBanner: `✅ Click! Safe tooth #${action.index + 1} pressed by ${current.nickname}.`,
      seq: state.seq + 1,
    },
  };
}

export function getCrocBotAction(
  state: CrocState,
  botId: string,
  _difficulty: BotDifficulty = 'normal'
): CrocAction | null {
  if (state.winnerId || state.players[state.turnIndex]?.id !== botId) return null;
  const open = Array.from({ length: state.config.teethCount }, (_, i) => i).filter(
    (i) => !state.pressedTeeth.includes(i)
  );
  if (open.length === 0) return null;
  return { type: 'PRESS_TOOTH', index: open[Math.floor(Math.random() * open.length)] };
}

export function projectCroc(state: CrocState) {
  // SECURITY: NEVER expose trapTooth until game ends!
  return {
    config: state.config,
    players: state.players,
    turnIndex: state.turnIndex,
    pressedTeeth: state.pressedTeeth,
    lastSnapped: state.lastSnapped,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    seq: state.seq,
  };
}

