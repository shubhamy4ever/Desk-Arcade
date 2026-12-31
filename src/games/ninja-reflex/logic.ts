import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface NinjaReflexState {
  phase: 'wait' | 'strike' | 'round-end' | 'finished';
  round: number;
  maxRounds: number;
  signalAt: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  falseStarted: string[];
  lastRoundWinnerId: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type NinjaAction =
  | { type: 'SIGNAL' }
  | { type: 'STRIKE' }
  | { type: 'NEXT_ROUND' };

export function createInitialNinjaState(roomPlayers: RoomPlayer[]): NinjaReflexState {
  return {
    phase: 'wait',
    round: 1,
    maxRounds: 4,
    signalAt: Date.now() + 2000,
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    falseStarted: [],
    lastRoundWinnerId: null,
    lastBanner: 'Hold steady... tap ONLY when STRIKE! flashes!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceNinja(
  state: NinjaReflexState,
  action: NinjaAction,
  senderPlayerId: string
): { state: NinjaReflexState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'SIGNAL') {
    if (state.phase !== 'wait') return { state };
    return {
      state: {
        ...state,
        phase: 'strike',
        signalAt: Date.now(),
        lastBanner: '⚔️ STRIKE! NOW! NOW! NOW!',
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'round-end') return { state };
    return {
      state: {
        ...state,
        phase: 'wait',
        round: state.round + 1,
        falseStarted: [],
        lastRoundWinnerId: null,
        lastBanner: `Round ${state.round + 1} — Wait for STRIKE!...`,
        seq: state.seq + 1,
      },
    };
  }

  // STRIKE
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };
  if (state.phase === 'round-end') return { state, error: 'Round already won.' };
  if (state.falseStarted.includes(senderPlayerId)) return { state, error: 'False-started! Sit out this round.' };

  if (state.phase === 'wait') {
    const falseStarted = [...state.falseStarted, senderPlayerId];
    return {
      state: {
        ...state,
        falseStarted,
        lastBanner: `⚠️ ${me.nickname} false-started! Locked out this round.`,
        seq: state.seq + 1,
      },
    };
  }

  // Valid winning strike!
  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, score: p.score + 1 } : p
  );
  const done = state.round >= state.maxRounds;
  const winnerId = done
    ? [...players].sort((a, b) => b.score - a.score)[0]?.id ?? senderPlayerId
    : null;
  return {
    state: {
      ...state,
      players,
      phase: done ? 'finished' : 'round-end',
      lastRoundWinnerId: senderPlayerId,
      lastBanner: done
        ? `🥷 ${me.nickname} is the Ninja Master!`
        : `⚔️ ${me.nickname} struck fastest (+1)!`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getNinjaBotAction(
  state: NinjaReflexState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): NinjaAction | null {
  if (state.phase === 'round-end') return { type: 'NEXT_ROUND' };
  if (state.phase === 'wait') {
    if (state.players[0]?.id === botId) return { type: 'SIGNAL' };
    return null;
  }
  if (state.phase === 'strike' && !state.falseStarted.includes(botId)) {
    const reactChance = difficulty === 'smart' ? 0.9 : difficulty === 'normal' ? 0.65 : 0.4;
    return Math.random() < reactChance ? { type: 'STRIKE' } : { type: 'STRIKE' };
  }
  return null;
}

export function projectNinja(state: NinjaReflexState) {
  return state;
}

