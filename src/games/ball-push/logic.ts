import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface BallPushState {
  ballPos: number; // -100 (left goal) .. +100 (right goal)
  players: Array<{ id: string; nickname: string; color: string; emoji: string; side: -1 | 1; pushes: number }>;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type BallPushAction = { type: 'PUSH' };

export function createInitialBallPushState(roomPlayers: RoomPlayer[]): BallPushState {
  return {
    ballPos: 0,
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      side: (i % 2 === 0 ? 1 : -1) as -1 | 1,
      pushes: 0,
    })),
    lastBanner: 'Spam PUSH to shove the energy sphere into the rival zone!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceBallPush(
  state: BallPushState,
  _action: BallPushAction,
  senderPlayerId: string
): { state: BallPushState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const me = state.players[idx];
  const ballPos = Math.max(-100, Math.min(100, state.ballPos + me.side * 9));
  const players = state.players.map((p, i) => (i === idx ? { ...p, pushes: p.pushes + 1 } : p));
  const won = Math.abs(ballPos) >= 100;
  return {
    state: {
      ...state,
      ballPos,
      players,
      lastBanner: won
        ? `💥 ${me.nickname}'s side slammed the energy sphere home!`
        : `${me.nickname} shoved the sphere! (${ballPos > 0 ? `+${ballPos}` : ballPos})`,
      winnerId: won ? me.id : null,
      seq: state.seq + 1,
    },
  };
}

export function getBallPushBotAction(
  state: BallPushState,
  _botId: string,
  _difficulty: BotDifficulty = 'normal'
): BallPushAction | null {
  return state.winnerId ? null : { type: 'PUSH' };
}

export function projectBallPush(state: BallPushState) {
  return state;
}

