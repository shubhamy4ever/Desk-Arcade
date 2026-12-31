import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface PigeonState {
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number }>;
  blockerPhase: number;
  targetHits: number;
  lastHit: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type PigeonAction = { type: 'FLICK'; blocked: boolean };

export function createInitialPigeonState(roomPlayers: RoomPlayer[]): PigeonState {
  return {
    players: roomPlayers.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
    })),
    blockerPhase: 0,
    targetHits: 8,
    lastHit: false,
    lastBanner: 'Flick crumbs to the pigeons when the moving umbrella clears!',
    winnerId: null,
    seq: 0,
  };
}

export function reducePigeon(
  state: PigeonState,
  action: PigeonAction,
  senderPlayerId: string
): { state: PigeonState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const me = state.players.find((p) => p.id === senderPlayerId);
  if (!me) return { state, error: 'Unknown player.' };

  if (action.blocked) {
    return {
      state: {
        ...state,
        blockerPhase: state.blockerPhase + 1,
        lastHit: false,
        lastBanner: `☂️ BLOCKED! ${me.nickname}'s crumb bounced off the umbrella!`,
        seq: state.seq + 1,
      },
    };
  }

  const players = state.players.map((p) =>
    p.id === senderPlayerId ? { ...p, score: p.score + 1 } : p
  );
  const updated = players.find((p) => p.id === senderPlayerId)!;
  const won = updated.score >= state.targetHits;
  return {
    state: {
      ...state,
      players,
      blockerPhase: state.blockerPhase + 1,
      lastHit: true,
      lastBanner: won
        ? `🏆 ${updated.nickname} fed the whole flock!`
        : `🐦 FED! ${updated.nickname} scored (${updated.score}/${state.targetHits})!`,
      winnerId: won ? updated.id : null,
      seq: state.seq + 1,
    },
  };
}

export function getPigeonBotAction(
  state: PigeonState,
  _botId: string,
  difficulty: BotDifficulty = 'normal'
): PigeonAction | null {
  if (state.winnerId) return null;
  const clearChance = difficulty === 'smart' ? 0.85 : difficulty === 'normal' ? 0.65 : 0.45;
  return { type: 'FLICK', blocked: Math.random() >= clearChance };
}

export function projectPigeon(state: PigeonState) {
  return state;
}

