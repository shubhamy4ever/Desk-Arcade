import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface AirHockeyState {
  puck: { x: number; y: number; vx: number; vy: number };
  mallets: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number; y: number }>;
  scores: [number, number];
  targetGoals: number;
  lastGoalAt: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type AirHockeyAction =
  | { type: 'MOVE_MALLET'; x: number; y: number }
  | { type: 'STEP_SIM' };

const W = 280;
const H = 360;

export function createInitialAirHockeyState(roomPlayers: RoomPlayer[]): AirHockeyState {
  const mallets = roomPlayers.slice(0, 4).map((p, i) => {
    const team = (i % 2) as 0 | 1;
    return {
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team,
      x: W / 2 + (i >= 2 ? (i % 2 === 0 ? -40 : 40) : 0),
      y: team === 0 ? H - 55 : 55,
    };
  });
  return {
    puck: { x: W / 2, y: H / 2, vx: 4.5, vy: 5.5 },
    mallets,
    scores: [0, 0],
    targetGoals: 5,
    lastGoalAt: 0,
    lastBanner: 'Drag your mallet to defend & smash the glowing puck!',
    winnerId: null,
    seq: 0,
  };
}

function stepAirHockey(state: AirHockeyState): AirHockeyState {
  const puck = { ...state.puck };
  const scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;
  let lastGoalAt = state.lastGoalAt;

  puck.x += puck.vx;
  puck.y += puck.vy;
  puck.vx *= 0.99;
  puck.vy *= 0.99;

  if (puck.x < 14) { puck.x = 14; puck.vx = Math.abs(puck.vx); }
  if (puck.x > W - 14) { puck.x = W - 14; puck.vx = -Math.abs(puck.vx); }

  for (const m of state.mallets) {
    const dx = puck.x - m.x;
    const dy = puck.y - m.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 32) {
      const nx = dx / d;
      const ny = dy / d;
      const speed = Math.min(16, Math.max(8, Math.hypot(puck.vx, puck.vy) * 1.15));
      puck.vx = nx * speed;
      puck.vy = ny * speed;
      puck.x = m.x + nx * 33;
      puck.y = m.y + ny * 33;
    }
  }

  const inSlot = puck.x >= 90 && puck.x <= W - 90;
  let winnerId: string | null = null;
  if (puck.y < 10 && inSlot) {
    scores[0] += 1;
    banner = `🥅 Bottom Team scores! (${scores[0]}–${scores[1]})`;
    lastGoalAt = state.seq + 1;
    puck.x = W / 2; puck.y = H / 2; puck.vx = (Math.random() - 0.5) * 6; puck.vy = 6;
    if (scores[0] >= state.targetGoals) {
      winnerId = state.mallets.find((m) => m.team === 0)?.id ?? state.mallets[0].id;
    }
  } else if (puck.y > H - 10 && inSlot) {
    scores[1] += 1;
    banner = `🥅 Top Team scores! (${scores[0]}–${scores[1]})`;
    lastGoalAt = state.seq + 1;
    puck.x = W / 2; puck.y = H / 2; puck.vx = (Math.random() - 0.5) * 6; puck.vy = -6;
    if (scores[1] >= state.targetGoals) {
      winnerId = state.mallets.find((m) => m.team === 1)?.id ?? state.mallets[0].id;
    }
  } else {
    if (puck.y < 14) { puck.y = 14; puck.vy = Math.abs(puck.vy); }
    if (puck.y > H - 14) { puck.y = H - 14; puck.vy = -Math.abs(puck.vy); }
  }

  return { ...state, puck, scores, lastGoalAt, lastBanner: banner, winnerId, seq: state.seq + 1 };
}

export function reduceAirHockey(
  state: AirHockeyState,
  action: AirHockeyAction,
  senderPlayerId: string
): { state: AirHockeyState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepAirHockey(state) };
  const mallets = state.mallets.map((m) => {
    if (m.id !== senderPlayerId) return m;
    const minY = m.team === 0 ? H / 2 + 18 : 24;
    const maxY = m.team === 0 ? H - 24 : H / 2 - 18;
    return {
      ...m,
      x: Math.max(24, Math.min(W - 24, action.x)),
      y: Math.max(minY, Math.min(maxY, action.y)),
    };
  });
  return { state: stepAirHockey({ ...state, mallets }) };
}

export function getAirHockeyBotAction(
  state: AirHockeyState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): AirHockeyAction | null {
  if (state.winnerId) return null;
  const me = state.mallets.find((m) => m.id === botId);
  if (!me) return null;
  const lag = difficulty === 'smart' ? 0 : difficulty === 'normal' ? 18 : 42;
  const targetX = state.puck.x + (Math.random() - 0.5) * lag;
  const targetY = me.team === 0 ? Math.max(H / 2 + 30, state.puck.y) : Math.min(H / 2 - 30, state.puck.y);
  return { type: 'MOVE_MALLET', x: targetX, y: targetY };
}

export function projectAirHockey(state: AirHockeyState) {
  return state;
}

