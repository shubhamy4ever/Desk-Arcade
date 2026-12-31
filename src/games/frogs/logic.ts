import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface LilyPad {
  id: number;
  x: number;
  y: number;
  r: number;
  hasFly: boolean;
}

export interface FrogPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  angle: number;
  score: number;
  lives: number;
}

export interface FrogPondState {
  players: FrogPlayer[];
  pads: LilyPad[];
  targetScore: number;
  lastSplash: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type FrogPondAction = { type: 'JUMP'; angle: number; power: number }; // power 0.3..1.0

function makePads(rng: () => number): LilyPad[] {
  const spots: Array<[number, number]> = [
    [160, 140],
    [85, 85],
    [235, 85],
    [85, 195],
    [235, 195],
    [160, 62],
    [160, 218],
  ];
  return spots.map(([x, y], i) => ({
    id: i,
    x: x + (rng() - 0.5) * 16,
    y: y + (rng() - 0.5) * 14,
    r: 26,
    hasFly: i !== 0 && rng() < 0.55,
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
        angle: 0,
        score: 0,
        lives: 3,
      };
    }),
    pads,
    targetScore: 10,
    lastSplash: false,
    lastBanner: 'Leap lily-pad to lily-pad, eat glowing flies (+2) & bump rivals!',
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
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };

  const players = state.players.map((p) => ({ ...p }));
  const pads = state.pads.map((pad) => ({ ...pad }));
  const me = players[idx];
  const power = Math.max(0.3, Math.min(1, action.power));
  const distJump = 45 + power * 95;
  const nx = Math.max(24, Math.min(296, me.x + Math.cos(action.angle) * distJump));
  const ny = Math.max(24, Math.min(256, me.y + Math.sin(action.angle) * distJump));

  const landed = pads.find((pad) => Math.hypot(pad.x - nx, pad.y - ny) <= pad.r + 12);
  let banner: string;
  let splash = false;

  if (landed) {
    me.x = landed.x;
    me.y = landed.y;
    let pts = 1;
    if (landed.hasFly) {
      pts += 2;
      landed.hasFly = false;
      banner = `🪰 YUM! ${me.nickname} caught a glowing fly (+3)!`;
    } else {
      banner = `🐸 ${me.nickname} hopped onto a lily pad (+1)!`;
    }
    // Knock rival frogs off crowded pad!
    for (const other of players) {
      if (other.id !== me.id && Math.hypot(other.x - landed.x, other.y - landed.y) < 18) {
        const home = pads[0];
        other.x = home.x;
        other.y = home.y;
        pts += 1;
        banner = `💦 ${me.nickname} bumped ${other.nickname} off the pad!`;
      }
    }
    me.score += pts;
    // Respawn a fly randomly
    if (!pads.some((p) => p.hasFly)) {
      pads[Math.floor(rng() * pads.length)].hasFly = true;
    }
  } else {
    splash = true;
    me.lives = Math.max(1, me.lives - 1);
    const home = pads[idx % pads.length];
    me.x = home.x;
    me.y = home.y;
    banner = `💦 SPLASH! ${me.nickname} landed in open water!`;
  }

  const won = me.score >= state.targetScore;
  return {
    state: {
      ...state,
      players,
      pads,
      lastSplash: splash,
      lastBanner: won ? `🏆 ${me.nickname} rules the Frog Pond!` : banner,
      winnerId: won ? me.id : null,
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
  if (!me) return null;
  const candidates = state.pads.filter((p) => Math.hypot(p.x - me.x, p.y - me.y) > 25);
  const flyPad = candidates.find((p) => p.hasFly);
  const target =
    (difficulty === 'smart' && flyPad) ||
    candidates[Math.floor(Math.random() * candidates.length)] ||
    state.pads[0];
  const ang = Math.atan2(target.y - me.y, target.x - me.x);
  const distTo = Math.hypot(target.x - me.x, target.y - me.y);
  const power = Math.max(0.3, Math.min(1, (distTo - 45) / 95));
  return { type: 'JUMP', angle: ang, power };
}

export function projectFrogs(state: FrogPondState) {
  return state;
}

