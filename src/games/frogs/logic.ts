import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface LilyPad {
  id: number;
  x: number;
  y: number;
  r: number;
  bug: 'none' | 'fly' | 'dragonfly';
}

export interface FrogPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  score: number;
  dunkUntilMs: number;
}

export interface FrogPondState {
  players: FrogPlayer[];
  pads: LilyPad[];
  simTimeMs: number;
  timeLimitMs: number;
  lastSplash: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FrogPondAction =
  | { type: 'JUMP'; angle: number; power: number } // 0.3..1.0
  | { type: 'TICK_SIM'; dtMs?: number };

function makePads(rng: () => number): LilyPad[] {
  const spots: Array<[number, number, number]> = [
    [160, 140, 30], // large center pad
    [82, 82, 24], [238, 82, 24],
    [82, 198, 24], [238, 198, 24],
    [160, 56, 23], [160, 224, 23],
    [52, 140, 22], [268, 140, 22],
  ];
  return spots.map(([x, y, r], i) => ({
    id: i,
    x: x + (rng() - 0.5) * 10,
    y: y + (rng() - 0.5) * 10,
    r,
    bug: i === 0 ? 'none' : rng() < 0.25 ? 'dragonfly' : rng() < 0.6 ? 'fly' : 'none',
  }));
}

export function createInitialFrogsState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): FrogPondState {
  const pads = makePads(rng);
  return {
    players: roomPlayers.slice(0, 4).map((p, i) => {
      const pad = pads[i % pads.length];
      return {
        id: p.playerId,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        x: pad.x,
        y: pad.y,
        score: 0,
        dunkUntilMs: 0,
      };
    }),
    pads,
    simTimeMs: 0,
    timeLimitMs: 45000,
    lastSplash: false,
    lastBanner: 'Hold LEAP to charge jump distance — release to catch flies (+1) & dragonflies (+2)!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceFrogs(
  state: FrogPondState,
  action: FrogPondAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: FrogPondState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'TICK_SIM') {
    const dt = Math.max(8, Math.min(80, action.dtMs ?? 33.33));
    const simTimeMs = state.simTimeMs + dt;
    const winnerId =
      simTimeMs >= state.timeLimitMs
        ? [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null
        : null;
    return { state: { ...state, simTimeMs, winnerId, seq: state.seq + 1 } };
  }

  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const players = state.players.map((p) => ({ ...p }));
  const pads = state.pads.map((pad) => ({ ...pad }));
  const me = players[idx];
  if (state.simTimeMs < me.dunkUntilMs) return { state };

  const power = Math.max(0.3, Math.min(1, action.power));
  const distJump = 40 + power * 105;
  const nx = Math.max(20, Math.min(300, me.x + Math.cos(action.angle) * distJump));
  const ny = Math.max(20, Math.min(260, me.y + Math.sin(action.angle) * distJump));

  const landed = pads.find((pad) => Math.hypot(pad.x - nx, pad.y - ny) <= pad.r + 12);
  let splash = false;
  let banner: string;

  if (landed) {
    me.x = landed.x;
    me.y = landed.y;
    let pts = 0;
    if (landed.bug === 'dragonfly') {
      pts = 2;
      landed.bug = 'none';
      banner = `✨ ${me.nickname} caught a golden dragonfly (+2)!`;
    } else if (landed.bug === 'fly') {
      pts = 1;
      landed.bug = 'none';
      banner = `🪰 ${me.nickname} caught a glowing fly (+1)!`;
    } else {
      banner = `🐸 ${me.nickname} hopped safely!`;
    }
    // Knock rival frogs off crowded pad!
    for (const other of players) {
      if (other.id !== me.id && Math.hypot(other.x - landed.x, other.y - landed.y) < 18) {
        const home = pads[0];
        other.x = home.x;
        other.y = home.y;
        pts += 1;
        banner = `💦 ${me.nickname} bumped ${other.nickname} off (+1)!`;
      }
    }
    me.score += pts;
    // Respawn bugs so pond stays lively
    if (pads.filter((p) => p.bug !== 'none').length < 3) {
      const free = pads.filter((p) => p.bug === 'none');
      if (free.length > 0) {
        free[Math.floor(rng() * free.length)].bug = rng() < 0.25 ? 'dragonfly' : 'fly';
      }
    }
  } else {
    splash = true;
    me.dunkUntilMs = state.simTimeMs + 1400; // 1.4s dunk penalty
    const home = pads[idx % pads.length];
    me.x = home.x;
    me.y = home.y;
    banner = `💦 SPLASH! ${me.nickname} dunked into the pond (1.4s)!`;
  }

  return {
    state: {
      ...state,
      players,
      pads,
      lastSplash: splash,
      lastBanner: banner,
      seq: state.seq + 1,
    },
  };
}

export function getFrogsBotAction(
  state: FrogPondState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): FrogPondAction | null {
  if (state.winnerId) return null;
  const me = state.players.find((p) => p.id === botId);
  if (!me || state.simTimeMs < me.dunkUntilMs) return { type: 'TICK_SIM', dtMs: 80 };
  const others = state.pads.filter((p) => Math.hypot(p.x - me.x, p.y - me.y) > 25);
  const bugPad = others.find((p) => p.bug === 'dragonfly') || others.find((p) => p.bug === 'fly');
  const target =
    (difficulty !== 'chill' && bugPad) ||
    others[Math.floor(Math.random() * others.length)] ||
    state.pads[0];
  const ang = Math.atan2(target.y - me.y, target.x - me.x);
  const distTo = Math.hypot(target.x - me.x, target.y - me.y);
  const jitter = difficulty === 'smart' ? 0.04 : difficulty === 'normal' ? 0.14 : 0.35;
  return {
    type: 'JUMP',
    angle: ang + (Math.random() - 0.5) * jitter,
    power: Math.max(0.3, Math.min(1, (distTo - 40) / 105)),
  };
}

export function projectFrogs(state: FrogPondState) {
  return state;
}
