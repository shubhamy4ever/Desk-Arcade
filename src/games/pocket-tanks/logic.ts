import type { RoomPlayer } from '../../types/protocol';

export type TankWeapon = 'standard' | 'triple' | 'bouncer' | 'nuke' | 'cluster' | 'repair';
export type TankMapSize = 'auto' | 'standard' | 'large';

export interface PocketTanksConfig {
  mode: 'ffa' | 'teams';
  mapSize: TankMapSize;
}

export const DEFAULT_POCKET_TANKS_CONFIG: PocketTanksConfig = {
  mode: 'ffa',
  mapSize: 'auto',
};

export const WEAPONS: Record<TankWeapon, { label: string; emoji: string; radius: number; dmg: number }> = {
  standard: { label: 'Standard', emoji: '●', radius: 28, dmg: 25 },
  triple: { label: 'Triple', emoji: '⋮', radius: 20, dmg: 14 },
  bouncer: { label: 'Bouncer', emoji: '↷', radius: 26, dmg: 24 },
  nuke: { label: 'Nuke', emoji: '☢', radius: 44, dmg: 38 },
  cluster: { label: 'Cluster', emoji: '✦', radius: 24, dmg: 18 },
  repair: { label: 'Repair', emoji: '✚', radius: 0, dmg: -25 },
};

export const TANK_W = 360;
export const TANK_H = 220;
export const TANK_STEP = 10;
export const TANK_GRAVITY = 0.19;
export const TANK_WIND_ACCEL = 0.008;
export const TANK_SPEED_FACTOR = 0.088;

export interface TankPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  team: number;
  x: number;
  hp: number;
  repairsLeft: number;
  nukesLeft: number;
  movesLeft: number;
}

export interface TankShotRecord {
  shotSeq: number;
  shooterId: string;
  shooterColor: string;
  weapon: TankWeapon;
  dmg: number;
  arc: Array<{ x: number; y: number }>;
}

export interface PocketTanksState {
  config: PocketTanksConfig;
  mapW: number;
  mapH: number;
  heights: number[];
  players: TankPlayer[];
  currentTurnIndex: number;
  wind: number;
  lastArc: Array<{ x: number; y: number }>;
  lastShot: TankShotRecord | null;
  shotSeq: number;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type PocketTanksAction =
  | { type: 'MOVE'; dir: 'left' | 'right' }
  | {
      type: 'FIRE';
      angleDeg: number;
      power: number;
      weapon: TankWeapon;
    };

function makeHills(mapW: number, mapH: number): number[] {
  const samples = Math.floor(mapW / TANK_STEP) + 1;
  const hScale = mapH / TANK_H;
  return Array.from({ length: samples }, (_, i) => {
    const t = i / (samples - 1);
    return Math.round((48 + Math.sin(t * Math.PI) * 58 + Math.sin(t * Math.PI * 3) * 14) * hScale);
  });
}

export function tankGroundY(heights: number[], x: number, mapH = TANK_H): number {
  const samples = heights.length;
  const idx = Math.max(0, Math.min(samples - 1, Math.round(x / TANK_STEP)));
  return mapH - heights[idx];
}

export function previewTankTrail(
  startX: number,
  heights: number[],
  angleDeg: number,
  power: number,
  wind: number,
  steps = 26,
  mapW = TANK_W,
  mapH = TANK_H
): Array<{ x: number; y: number }> {
  const angleRad = (Math.max(10, Math.min(170, angleDeg)) * Math.PI) / 180;
  const speed = Math.max(20, Math.min(100, power)) * TANK_SPEED_FACTOR * (mapW > TANK_W ? 1.15 : 1);
  let x = startX;
  let y = tankGroundY(heights, startX, mapH) - 10;
  let vx = Math.cos(angleRad) * speed;
  let vy = -Math.sin(angleRad) * speed;
  const pts: Array<{ x: number; y: number }> = [];
  for (let t = 0; t < steps; t++) {
    vx += wind * TANK_WIND_ACCEL;
    vy += TANK_GRAVITY;
    x += vx;
    y += vy;
    if (x < 0 || x > mapW || y > mapH) break;
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    if (y >= tankGroundY(heights, x, mapH)) break;
  }
  return pts;
}

function nextAliveTank(players: TankPlayer[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const idx = (from + i) % players.length;
    if (players[idx].hp > 0) return idx;
  }
  return from;
}

export function createInitialPocketTanksState(
  roomPlayers: RoomPlayer[],
  config: Partial<PocketTanksConfig> = DEFAULT_POCKET_TANKS_CONFIG
): PocketTanksState {
  const safe: PocketTanksConfig = {
    mode: config?.mode === 'teams' ? 'teams' : 'ffa',
    mapSize:
      config?.mapSize === 'standard' || config?.mapSize === 'large'
        ? config.mapSize
        : 'auto',
  };
  const list = roomPlayers.slice(0, 4);
  const useLarge = safe.mapSize === 'large' || (safe.mapSize === 'auto' && list.length >= 3);
  const mapW = useLarge ? 520 : TANK_W;
  const mapH = useLarge ? 260 : TANK_H;
  const pad = Math.round(mapW * 0.13);
  const span = mapW - pad * 2;

  return {
    config: safe,
    mapW,
    mapH,
    heights: makeHills(mapW, mapH),
    players: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: safe.mode === 'teams' && list.length === 4 ? (i < 2 ? 0 : 1) : i,
      x: list.length === 1 ? mapW / 2 : Math.round(pad + (span * i) / (list.length - 1)),
      hp: 100,
      repairsLeft: 1,
      nukesLeft: 2,
      movesLeft: 3,
    })),
    currentTurnIndex: 0,
    wind: 0,
    lastArc: [],
    lastShot: null,
    shotSeq: 0,
    lastBanner:
      safe.mode === 'teams' && list.length === 4
        ? '2v2 Tank Battle! Left duo vs Right duo!'
        : 'Aim with live trail, pick weapon & Fire!',
    winnerId: null,
    seq: 0,
  };
}

function carveCraterAndDamage(
  heights: number[],
  players: TankPlayer[],
  shooterIdx: number,
  impactX: number,
  impactY: number,
  radius: number,
  baseDmg: number,
  mapH: number,
  teamsMode: boolean
): number {
  const samples = heights.length;
  const centerIdx = Math.round(impactX / TANK_STEP);
  const span = Math.ceil(radius / TANK_STEP);
  for (let i = Math.max(0, centerIdx - span); i <= Math.min(samples - 1, centerIdx + span); i++) {
    const dist = Math.abs(i * TANK_STEP - impactX);
    if (dist < radius) {
      heights[i] = Math.max(12, Math.round(heights[i] - (1 - dist / radius) * 20));
    }
  }
  const shooter = players[shooterIdx];
  let dmgSum = 0;
  for (let i = 0; i < players.length; i++) {
    if (i === shooterIdx) continue;
    const foe = players[i];
    if (foe.hp <= 0) continue;
    if (teamsMode && players.length === 4 && foe.team === shooter.team) continue;
    const fy = tankGroundY(heights, foe.x, mapH);
    const d = Math.hypot(foe.x - impactX, fy - impactY);
    if (d <= radius + 16) {
      const falloff = Math.max(0.4, 1 - d / (radius + 22));
      const dmg = Math.round(baseDmg * falloff);
      foe.hp = Math.max(0, foe.hp - dmg);
      dmgSum += dmg;
    }
  }
  return dmgSum;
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
  if (!active || active.id !== senderPlayerId || active.hp <= 0) {
    return { state, error: 'Not your turn.' };
  }

  const mapW = state.mapW || TANK_W;
  const mapH = state.mapH || TANK_H;
  const teamsMode = state.config?.mode === 'teams';

  if (action.type === 'MOVE') {
    if (active.movesLeft <= 0) return { state, error: 'Out of fuel for this turn!' };
    const dx = action.dir === 'left' ? -18 : 18;
    const nx = Math.max(22, Math.min(mapW - 22, active.x + dx));
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, x: nx, movesLeft: p.movesLeft - 1 } : p
    );
    return {
      state: {
        ...state,
        players,
        lastBanner: `${active.nickname} repositioned (${active.movesLeft - 1} fuel left).`,
        seq: state.seq + 1,
      },
    };
  }

  const players = state.players.map((p) => ({ ...p }));
  const nextWind = Math.round((rng() * 4 - 2) * 10) / 10;

  if (action.weapon === 'repair') {
    if (players[pIdx].repairsLeft <= 0) return { state, error: 'No Repair Kits left!' };
    players[pIdx].hp = Math.min(100, players[pIdx].hp + 25);
    players[pIdx].repairsLeft -= 1;
    const nextIdx = nextAliveTank(players, pIdx);
    players[nextIdx].movesLeft = 3;
    return {
      state: {
        ...state,
        players,
        currentTurnIndex: nextIdx,
        wind: nextWind,
        lastArc: [],
        lastBanner: `✚ ${active.nickname} used Repair Kit (+25 HP)!`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.weapon === 'nuke' && players[pIdx].nukesLeft <= 0) {
    return { state, error: 'Out of Crater Nukes!' };
  }
  if (action.weapon === 'nuke') players[pIdx].nukesLeft -= 1;

  const weapon = WEAPONS[action.weapon] || WEAPONS.standard;
  const angleRad = (Math.max(10, Math.min(170, action.angleDeg)) * Math.PI) / 180;
  const power = Math.max(20, Math.min(100, action.power));
  const speed = power * TANK_SPEED_FACTOR * (mapW > TANK_W ? 1.15 : 1);

  const offsets = action.weapon === 'triple' ? [-0.08, 0, 0.08] : [0];
  const heights = [...state.heights];
  let lastArc: Array<{ x: number; y: number }> = [];
  let totalDmg = 0;

  for (const off of offsets) {
    let x = active.x;
    let y = tankGroundY(heights, x, mapH) - 10;
    let vx = Math.cos(angleRad + off) * speed;
    let vy = -Math.sin(angleRad + off) * speed;
    let bounced = false;
    const arc: Array<{ x: number; y: number }> = [];

    for (let t = 0; t < 200; t++) {
      vx += state.wind * TANK_WIND_ACCEL;
      vy += TANK_GRAVITY;
      x += vx;
      y += vy;
      if (t % 3 === 0) arc.push({ x: Math.round(x), y: Math.round(y) });
      if (x < 0 || x > mapW || y > mapH) break;
      const gy = tankGroundY(heights, x, mapH);
      if (y >= gy) {
        if (action.weapon === 'bouncer' && !bounced) {
          bounced = true;
          y = gy - 2;
          vy = -Math.abs(vy) * 0.65;
          continue;
        }
        totalDmg += carveCraterAndDamage(heights, players, pIdx, x, y, weapon.radius, weapon.dmg, mapH, teamsMode);
        if (action.weapon === 'cluster') {
          for (const spread of [-28, 0, 28]) {
            const cx = Math.max(10, Math.min(mapW - 10, x + spread));
            totalDmg += carveCraterAndDamage(heights, players, pIdx, cx, tankGroundY(heights, cx, mapH), 18, 12, mapH, teamsMode);
          }
        }
        break;
      }
    }
    if (off === 0) lastArc = arc;
  }

  const alive = players.filter((p) => p.hp > 0);
  let winnerId: string | null = null;
  if (teamsMode && players.length === 4) {
    const aliveTeams = new Set(alive.map((p) => p.team));
    if (aliveTeams.size <= 1) winnerId = alive[0]?.id ?? active.id;
  } else if (alive.length <= 1) {
    winnerId = alive[0]?.id ?? active.id;
  }

  const nextIdx = winnerId ? pIdx : nextAliveTank(players, pIdx);
  if (!winnerId) players[nextIdx].movesLeft = 3;
  const nextShotSeq = state.shotSeq + 1;

  return {
    state: {
      ...state,
      heights,
      players,
      currentTurnIndex: nextIdx,
      wind: nextWind,
      lastArc,
      lastShot:
        lastArc.length > 1
          ? {
              shotSeq: nextShotSeq,
              shooterId: active.id,
              shooterColor: active.color,
              weapon: action.weapon,
              dmg: totalDmg,
              arc: lastArc,
            }
          : null,
      shotSeq: nextShotSeq,
      lastBanner:
        totalDmg > 0
          ? `💥 ${active.nickname} hit with ${weapon.label} for ${totalDmg} DMG!`
          : `${active.nickname} fired ${weapon.label} — missed!`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}
