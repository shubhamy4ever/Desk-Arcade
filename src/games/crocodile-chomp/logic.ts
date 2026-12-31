import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface CrocConfig {
  teethMode: 'auto' | '12' | '16' | '20';
}

export const DEFAULT_CROC_CONFIG: CrocConfig = {
  teethMode: 'auto',
};

export interface CrocState {
  teethCount: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; eliminated: boolean }>;
  turnIndex: number;
  pressedTeeth: number[];
  trapIndex: number; // NEVER leaked in projectForPlayer!
  lastSnapped: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type CrocAction = { type: 'PRESS_TOOTH'; index: number };

function resolveTeethCount(playerCount: number, config?: Partial<CrocConfig>): number {
  if (config?.teethMode === '12') return 12;
  if (config?.teethMode === '16') return 16;
  if (config?.teethMode === '20') return 20;
  // Auto-scale jaw size cleanly for bigger groups!
  if (playerCount >= 7) return 20;
  if (playerCount >= 5) return 16;
  return 12;
}

export function createInitialCrocState(
  roomPlayers: RoomPlayer[],
  config: Partial<CrocConfig> = DEFAULT_CROC_CONFIG,
  rng: () => number = Math.random
): CrocState {
  const players = roomPlayers.slice(0, 8).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    lives: roomPlayers.length === 2 ? 3 : 1,
    eliminated: false,
  }));
  const teethCount = resolveTeethCount(players.length, config);
  const startIdx = Math.floor(rng() * players.length);
  return {
    teethCount,
    players,
    turnIndex: startIdx,
    pressedTeeth: [],
    trapIndex: Math.floor(rng() * teethCount),
    lastSnapped: false,
    lastBanner: `${players[startIdx]?.nickname ?? 'Player'} starts — ${teethCount} teeth, 1 trap!`,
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
  if (action.index < 0 || action.index >= state.teethCount) return { state, error: 'Invalid tooth.' };
  if (state.pressedTeeth.includes(action.index)) return { state, error: 'Tooth already pressed.' };

  if (action.index === state.trapIndex) {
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
        trapIndex: winnerId ? state.trapIndex : Math.floor(rng() * state.teethCount),
        turnIndex: winnerId ? state.turnIndex : nextAlive(players, state.turnIndex),
        lastSnapped: true,
        lastBanner: winnerId
          ? `🐊 CHOMP! ${victim.nickname} got snapped — ${alive[0].nickname} wins!`
          : victim.eliminated
            ? `🐊 CHOMP! ${victim.nickname} is OUT — fresh jaw reset!`
            : `🐊 CHOMP! ${victim.nickname} lost a life (${victim.lives} left) — jaw reset!`,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  const nextIdx = nextAlive(state.players, state.turnIndex);
  return {
    state: {
      ...state,
      pressedTeeth: [...state.pressedTeeth, action.index],
      turnIndex: nextIdx,
      lastSnapped: false,
      lastBanner: `Clack! Safe tooth — Croc turns to ${state.players[nextIdx]?.nickname}!`,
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
  const open = Array.from({ length: state.teethCount }, (_, i) => i).filter(
    (i) => !state.pressedTeeth.includes(i)
  );
  if (open.length === 0) return null;
  return { type: 'PRESS_TOOTH', index: open[Math.floor(Math.random() * open.length)] };
}

export function projectCroc(state: CrocState) {
  // SECURITY: NEVER send trapIndex!
  return {
    teethCount: state.teethCount,
    players: state.players,
    turnIndex: state.turnIndex,
    pressedTeeth: state.pressedTeeth,
    lastSnapped: state.lastSnapped,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    seq: state.seq,
  };
}
