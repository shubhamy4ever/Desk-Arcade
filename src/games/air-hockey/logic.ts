import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface AirHockeyConfig {
  targetGoals: 5 | 7;
}

export const DEFAULT_AIR_HOCKEY_CONFIG: AirHockeyConfig = { targetGoals: 5 };

export interface AirHockeyState {
  config: AirHockeyConfig;
  puck: { x: number; y: number; vx: number; vy: number; stuckMs: number };
  mallets: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1; x: number; y: number; vx: number; vy: number }>;
  scores: [number, number];
  lastGoalSeq: number;
  scorePauseMs: number;
  scoreOverlay: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type AirHockeyAction =
  | { type: 'MOVE_MALLET'; x: number; y: number }
  | { type: 'STEP_SIM'; dtMs?: number };

const W = 280;
const H = 360;

export function createInitialAirHockeyState(
  roomPlayers: RoomPlayer[],
  config: AirHockeyConfig = DEFAULT_AIR_HOCKEY_CONFIG
): AirHockeyState {
  const safe: AirHockeyConfig = { targetGoals: config?.targetGoals === 7 ? 7 : 5 };
  const mallets = roomPlayers.slice(0, 4).map((p, i) => {
    const team = (i % 2) as 0 | 1;
    return {
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team,
      x: W / 2 + (i >= 2 ? (i % 2 === 0 ? -42 : 42) : 0),
      y: team === 0 ? H - 55 : 55,
      vx: 0,
      vy: 0,
    };
  });
  return {
    config: safe,
    puck: { x: W / 2, y: H / 2, vx: 130, vy: 185, stuckMs: 0 },
    mallets,
    scores: [0, 0],
    lastGoalSeq: 0,
    scorePauseMs: 0,
    scoreOverlay: null,
    lastBanner: 'Drag your mallet inside your half to smash the puck!',
    winnerId: null,
    seq: 0,
  };
}

/** 4 sub-steps per 30 Hz physics tick to prevent high-speed tunneling. */
function stepAirHockey(state: AirHockeyState, dtMs: number): AirHockeyState {
  const dt = Math.max(8, Math.min(80, dtMs));
  if (state.scorePauseMs > 0) {
    const rem = Math.max(0, state.scorePauseMs - dt);
    return {
      ...state,
      scorePauseMs: rem,
      scoreOverlay: rem > 0 ? state.scoreOverlay : null,
      seq: state.seq + 1,
    };
  }
  const subDt = dt / 1000 / 4;
  const puck = { ...state.puck };
  const scores: [number, number] = [...state.scores];
  let banner = state.lastBanner;
  let lastGoalSeq = state.lastGoalSeq;
  let scorePauseMs = 0;
  let scoreOverlay: string | null = null;
  const seq = state.seq + 1;
  let winnerId: string | null = null;

  for (let s = 0; s < 4; s++) {
    puck.x += puck.vx * subDt;
    puck.y += puck.vy * subDt;
    const damp = Math.pow(0.86, subDt);
    puck.vx *= damp;
    puck.vy *= damp;

    if (puck.x < 14) { puck.x = 14; puck.vx = Math.abs(puck.vx) * 0.94; }
    if (puck.x > W - 14) { puck.x = W - 14; puck.vx = -Math.abs(puck.vx) * 0.94; }

    for (const m of state.mallets) {
      const dx = puck.x - m.x;
      const dy = puck.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 32) {
        const nx = dx / d;
        const ny = dy / d;
        puck.x = m.x + nx * 33;
        puck.y = m.y + ny * 33;
        const spd = Math.min(540, Math.max(240, Math.hypot(puck.vx, puck.vy) * 1.12 + Math.hypot(m.vx, m.vy) * 0.4));
        puck.vx = nx * spd;
        puck.vy = ny * spd;
      }
    }

    const inSlot = puck.x >= 80 && puck.x <= W - 80;
    if (inSlot) {
      if (puck.y < 12) {
        scores[0] += 1;
        lastGoalSeq = seq;
        const scorer = state.mallets.find((m) => m.team === 0)?.nickname ?? 'Bottom';
        banner = `🥅 ${scorer} scores! (${scores[0]}–${scores[1]})`;
        puck.x = W / 2; puck.y = H / 2; puck.vx = (Math.random() - 0.5) * 160; puck.vy = 190; puck.stuckMs = 0;
        if (scores[0] >= state.config.targetGoals) {
          winnerId = state.mallets.find((m) => m.team === 0)?.id ?? state.mallets[0].id;
        } else {
          scorePauseMs = 2200;
          scoreOverlay = `GOAL! ${scorer.toUpperCase()}`;
        }
        break;
      } else if (puck.y > H - 12) {
        scores[1] += 1;
        lastGoalSeq = seq;
        const scorer = state.mallets.find((m) => m.team === 1)?.nickname ?? 'Top';
        banner = `🥅 ${scorer} scores! (${scores[0]}–${scores[1]})`;
        puck.x = W / 2; puck.y = H / 2; puck.vx = (Math.random() - 0.5) * 160; puck.vy = -190; puck.stuckMs = 0;
        if (scores[1] >= state.config.targetGoals) {
          winnerId = state.mallets.find((m) => m.team === 1)?.id ?? state.mallets[0].id;
        } else {
          scorePauseMs = 2200;
          scoreOverlay = `GOAL! ${scorer.toUpperCase()}`;
        }
        break;
      }
      // Inside goal mouth — let puck pass smoothly past y=14 / H-14 so it scores cleanly!
    } else {
      if (puck.y < 14) { puck.y = 14; puck.vy = Math.abs(puck.vy) * 0.94; }
      if (puck.y > H - 14) { puck.y = H - 14; puck.vy = -Math.abs(puck.vy) * 0.94; }
    }
  }

  // Anti-stuck corner bumper nudge if idle >2s
  if (Math.hypot(puck.vx, puck.vy) < 18) {
    puck.stuckMs += dt;
    if (puck.stuckMs >= 2000) {
      puck.vx = (W / 2 - puck.x) * 1.4;
      puck.vy = (H / 2 - puck.y) * 1.4;
      puck.stuckMs = 0;
    }
  } else {
    puck.stuckMs = 0;
  }

  return { ...state, puck, scores, lastGoalSeq, scorePauseMs, scoreOverlay, lastBanner: banner, winnerId, seq };
}

export function reduceAirHockey(
  state: AirHockeyState,
  action: AirHockeyAction,
  senderPlayerId: string
): { state: AirHockeyState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'STEP_SIM') return { state: stepAirHockey(state, action.dtMs ?? 33.33) };
  const mallets = state.mallets.map((m) => {
    if (m.id !== senderPlayerId) return m;
    const minY = m.team === 0 ? H / 2 + 18 : 24;
    const maxY = m.team === 0 ? H - 24 : H / 2 - 18;
    const nx = Math.max(24, Math.min(W - 24, action.x));
    const ny = Math.max(minY, Math.min(maxY, action.y));
    return {
      ...m,
      vx: Math.max(-420, Math.min(420, (nx - m.x) * 12)),
      vy: Math.max(-420, Math.min(420, (ny - m.y) * 12)),
      x: nx,
      y: ny,
    };
  });
  return { state: stepAirHockey({ ...state, mallets }, 33) };
}

export function getAirHockeyBotAction(
  state: AirHockeyState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): AirHockeyAction | null {
  if (state.winnerId) return null;
  const me = state.mallets.find((m) => m.id === botId);
  if (!me) return null;
  const lag = difficulty === 'smart' ? 2 : difficulty === 'normal' ? 18 : 42;
  const targetX = state.puck.x + (Math.random() - 0.5) * lag;
  const targetY =
    me.team === 0
      ? state.puck.y > H / 2
        ? Math.max(H / 2 + 24, state.puck.y)
        : H - 46
      : state.puck.y < H / 2
        ? Math.min(H / 2 - 24, state.puck.y)
        : 46;
  return { type: 'MOVE_MALLET', x: targetX, y: targetY };
}

export function projectAirHockey(state: AirHockeyState) {
  return state;
}
