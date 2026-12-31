import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface SushiPiece {
  offset: number; // -100..100 normalized center offset
  width: number;  // 16..100
  kind: 'nigiri' | 'salmon' | 'maki' | 'tamago';
  perfect: boolean;
}

export interface SushiPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  stack: SushiPiece[];
  currentWidth: number;
  lives: number;
  perfectStreak: number;
  score: number;
  eliminated: boolean;
}

export interface SushiStackConfig {
  targetHeight: 8 | 12 | 16;
}

export const DEFAULT_SUSHI_CONFIG: SushiStackConfig = { targetHeight: 12 };

export interface SushiStackState {
  config: SushiStackConfig;
  players: SushiPlayer[];
  turnIndex: number;
  startedAt: number;
  phase: 'playing' | 'finished';
  lastResult: string | null;
  lastPerfect: boolean;
  winnerId: string | null;
  seq: number;
}

export type SushiStackAction =
  | { type: 'DROP'; clawOffset: number }; // -100..100

const KINDS: SushiPiece['kind'][] = ['nigiri', 'salmon', 'maki', 'tamago'];

export function createInitialSushiState(
  roomPlayers: RoomPlayer[],
  config: SushiStackConfig = DEFAULT_SUSHI_CONFIG
): SushiStackState {
  const safe = { ...DEFAULT_SUSHI_CONFIG, ...config };
  return {
    config: safe,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      stack: [{ offset: 0, width: 92, kind: 'maki', perfect: true }],
      currentWidth: 92,
      lives: 3,
      perfectStreak: 0,
      score: 0,
      eliminated: false,
    })),
    turnIndex: 0,
    startedAt: Date.now(),
    phase: 'playing',
    lastResult: 'Tap DROP when the swaying sushi lines up with your tower!',
    lastPerfect: false,
    winnerId: null,
    seq: 0,
  };
}

function advanceTurn(players: SushiPlayer[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const idx = (from + i) % players.length;
    if (!players[idx].eliminated) return idx;
  }
  return from;
}

export function reduceSushiStack(
  state: SushiStackState,
  action: SushiStackAction,
  senderPlayerId: string
): { state: SushiStackState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const player = state.players.find((p) => p.id === senderPlayerId);
  if (!player || player.eliminated) return { state, error: 'You are out!' };

  const top = player.stack[player.stack.length - 1];
  const dropOffset = Math.max(-100, Math.min(100, action.clawOffset));
  const delta = Math.abs(dropOffset - top.offset);
  const perfect = delta <= 7;
  const maxAllowed = top.width * 0.92;

  const players = state.players.map((p) => ({ ...p, stack: [...p.stack] }));
  const me = players.find((p) => p.id === senderPlayerId)!;

  let banner: string;
  if (perfect) {
    me.perfectStreak += 1;
    const bonus = me.perfectStreak >= 2 ? 2 : 1;
    me.score += bonus + 1;
    const nextWidth = Math.min(96, top.width + 2);
    me.currentWidth = nextWidth;
    me.stack.push({
      offset: top.offset,
      width: nextWidth,
      kind: KINDS[me.stack.length % KINDS.length],
      perfect: true,
    });
    banner = `✨ PERFECT! ${me.nickname} aligned cleanly (streak ×${me.perfectStreak})`;
  } else if (delta >= maxAllowed) {
    me.lives -= 1;
    me.perfectStreak = 0;
    if (me.lives <= 0) {
      me.eliminated = true;
      banner = `💥 ${me.nickname}'s sushi toppled off! Out!`;
    } else {
      banner = `😬 ${me.nickname} missed! (${me.lives} lives left)`;
    }
  } else {
    me.perfectStreak = 0;
    const nextWidth = Math.max(22, top.width - delta * 0.55);
    me.currentWidth = nextWidth;
    me.score += 1;
    me.stack.push({
      offset: dropOffset * 0.65 + top.offset * 0.35,
      width: nextWidth,
      kind: KINDS[me.stack.length % KINDS.length],
      perfect: false,
    });
    banner = `${me.nickname} stacked #${me.stack.length} (trim ${Math.round(delta)}px)`;
  }

  const reachedTarget = me.stack.length >= state.config.targetHeight;
  const alive = players.filter((p) => !p.eliminated);
  let winnerId: string | null = null;
  if (reachedTarget) {
    winnerId = me.id;
  } else if (alive.length === 1 && players.length > 1) {
    winnerId = alive[0].id;
  } else if (alive.length === 0) {
    winnerId = [...players].sort((a, b) => b.stack.length - a.stack.length || b.score - a.score)[0]?.id ?? null;
  }

  return {
    state: {
      ...state,
      players,
      turnIndex: winnerId ? state.turnIndex : advanceTurn(players, state.turnIndex),
      phase: winnerId ? 'finished' : 'playing',
      lastResult: winnerId
        ? `🏆 ${players.find((p) => p.id === winnerId)?.nickname ?? 'Player'} built the ultimate sushi tower!`
        : banner,
      lastPerfect: perfect,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getSushiBotAction(
  state: SushiStackState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): SushiStackAction | null {
  if (state.phase === 'finished') return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me || me.eliminated) return null;
  const top = me.stack[me.stack.length - 1];
  const jitter = difficulty === 'smart' ? 5 : difficulty === 'normal' ? 16 : 28;
  const offset = top.offset + (Math.random() - 0.5) * 2 * jitter;
  return { type: 'DROP', clawOffset: offset };
}

export function projectSushiStack(state: SushiStackState) {
  return state;
}

