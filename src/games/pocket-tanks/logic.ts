import type { RoomPlayer } from '../../types/protocol';

export type TankWeapon = 'standard' | 'triple' | 'bouncer' | 'nuke';

export const WEAPONS: Record<TankWeapon, { label: string; radius: number; dmg: number }> = {
  standard: { label: 'Standard', radius: 28, dmg: 25 },
  triple: { label: 'Triple Shot', radius: 20, dmg: 14 },
  bouncer: { label: 'Bouncer', radius: 26, dmg: 24 },
  nuke: { label: 'Crater Nuke', radius: 44, dmg: 38 },
};

export const TANK_W = 360;
export const TANK_H = 220;
const STEP = 10;
const SAMPLES = Math.floor(TANK_W / STEP) + 1;

export interface TankPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  x: number;
  hp: number;
}

export interface PocketTanksState {
  heights: number[]; // ground height from bottom (0..140)
  players: TankPlayer[];
  currentTurnIndex: number;
  wind: number; // -2..2
  lastArc: Array<{ x: number; y: number }>;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type PocketTanksAction = {
  type: 'FIRE';
  angleDeg: number; // 10..170
  power: number; // 20..100
  weapon: TankWeapon;
};

function makeHills(): number[] {
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = i / (SAMPLES - 1);
    return Math.round(48 + Math.sin(t * Math.PI) * 58 + Math.sin(t * Math.PI * 3) * 14);
  });
}

function groundY(heights: number[], x: number): number {
  const idx = Math.max(0, Math.min(SAMPLES - 1, Math.round(x / STEP)));
  return TANK_H - heights[idx];
}

export function createInitialPocketTanksState(roomPlayers: RoomPlayer[]): PocketTanksState {
  const pair = roomPlayers.slice(0, 2);
  return {
    heights: makeHills(),
    players: [
      { id: pair[0].playerId, nickname: pair[0].nickname, color: pair[0].color, emoji: pair[0].emoji, x: 52, hp: 100 },
      { id: pair[1].playerId, nickname: pair[1].nickname, color: pair[1].color, emoji: pair[1].emoji, x: TANK_W - 52, hp: 100 },
    ],
    currentTurnIndex: 0,
    wind: 0,
    lastArc: [],
    lastBanner: 'Adjust angle, power & weapon — Fire!',
    winnerId: null,
    seq: 0,
  };
}

export function reducePocketTanks(
  state: PocketTanksState,
  action: PocketTanksAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: PocketTanksState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const weapon = WEAPONS[action.weapon] || WEAPONS.standard;
  const angleRad = (Math.max(10, Math.min(170, action.angleDeg)) * Math.PI) / 180;
  const power = Math.max(20, Math.min(100, action.power));
  const speed = power * 0.088;

  const offsets = action.weapon === 'triple' ? [-0.08, 0, 0.08] : [0];
  const heights = [...state.heights];
  const players = state.players.map((p) => ({ ...p }));
  let lastArc: Array<{ x: number; y: number }> = [];
  let totalDmg = 0;

  for (const off of offsets) {
    let x = active.x;
    let y = groundY(heights, x) - 10;
    let vx = Math.cos(angleRad + off) * speed;
    let vy = -Math.sin(angleRad + off) * speed;
    let bounced = false;
    const arc: Array<{ x: number; y: number }> = [];

    for (let t = 0; t < 180; t++) {
      vx += state.wind * 0.008;
      vy += 0.19;
      x += vx;
      y += vy;
      if (t % 3 === 0) arc.push({ x: Math.round(x), y: Math.round(y) });
      if (x < 0 || x > TANK_W || y > TANK_H) break;
      const gy = groundY(heights, x);
      if (y >= gy) {
        if (action.weapon === 'bouncer' && !bounced) {
          bounced = true;
          y = gy - 2;
          vy = -Math.abs(vy) * 0.65;
          continue;
        }
        // Carve crater in heightmap
        const centerIdx = Math.round(x / STEP);
        const span = Math.ceil(weapon.radius / STEP);
        for (let i = Math.max(0, centerIdx - span); i <= Math.min(SAMPLES - 1, centerIdx + span); i++) {
          const dist = Math.abs(i * STEP - x);
          if (dist < weapon.radius) {
            heights[i] = Math.max(12, Math.round(heights[i] - (1 - dist / weapon.radius) * 20));
          }
        }
        // Apply splash damage to rival tank
        const opp = players[1 - pIdx];
        const oppY = groundY(heights, opp.x);
        const d = Math.hypot(opp.x - x, oppY - y);
        if (d <= weapon.radius + 14) {
          const falloff = Math.max(0.4, 1 - d / (weapon.radius + 20));
          const dmg = Math.round(weapon.dmg * falloff);
          opp.hp = Math.max(0, opp.hp - dmg);
          totalDmg += dmg;
        }
        break;
      }
    }
    if (off === 0) lastArc = arc;
  }

  const winnerId = players[1 - pIdx].hp <= 0 ? active.id : null;
  const nextWind = Math.round((rng() * 4 - 2) * 10) / 10;

  return {
    state: {
      ...state,
      heights,
      players,
      currentTurnIndex: winnerId ? pIdx : 1 - pIdx,
      wind: nextWind,
      lastArc,
      lastBanner:
        totalDmg > 0
          ? `${active.nickname} hit with ${weapon.label} for ${totalDmg} DMG!`
          : `${active.nickname} fired ${weapon.label} — missed!`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}
