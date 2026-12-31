import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type ShadowLiveMapId = 'hostel' | 'office' | 'courtyard';

export interface ShadowLiveConfig {
  mapId: ShadowLiveMapId;
  durationSec: 45 | 60 | 90;
  visionMode: 'narrow' | 'wide';
  abilitiesEnabled: boolean;
}

export const DEFAULT_SHADOW_LIVE_CONFIG: ShadowLiveConfig = {
  mapId: 'hostel',
  durationSec: 60,
  visionMode: 'narrow',
  abilitiesEnabled: true,
};

export const ARENA_W = 600;
export const ARENA_H = 440;
export const PLAYER_R = 14;
export const CATCH_DIST = 30;
export const RESCUE_DIST = 30;
export const KEY_DIST = 26;
export const PICKUP_DIST = 24;
export const ESCAPE_DIST = 28;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'wall' | 'cover';
}

export interface Point {
  x: number;
  y: number;
}

export interface EscapeKeyItem {
  id: string;
  x: number;
  y: number;
  collected: boolean;
}

export type PowerUpKind = 'speed' | 'refresh' | 'sensor';

export interface PowerUpItem {
  id: string;
  kind: PowerUpKind;
  x: number;
  y: number;
  ttlMs: number;
}

export interface SoundRipple {
  id: string;
  x: number;
  y: number;
  ttlMs: number;
  maxTtlMs: number;
}

export interface ShadowLivePlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  caught: boolean;
  caughtAtMs: number;
  escaped: boolean;
  score: number;
  keysGrabbed: number;
  rescues: number;
  // Ability & buff timers (ms remaining)
  dashMs: number;
  dashCdMs: number;
  speedMs: number;
  cloakMs: number;
  cloakCdMs: number;
  smokeCdMs: number;
  decoyCdMs: number;
  radarCdMs: number;
  surgeMs: number;
  surgeCdMs: number;
  lastRippleMs: number;
}

export interface SmokeCloud {
  id: string;
  x: number;
  y: number;
  r: number;
  ttlMs: number;
}

export interface DecoyActor {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  emoji: string;
  ttlMs: number;
}

export interface RadarPing {
  x: number;
  y: number;
  ttlMs: number;
}

export interface ShadowLiveState {
  config: ShadowLiveConfig;
  obstacles: Rect[];
  players: ShadowLivePlayer[];
  smokes: SmokeCloud[];
  decoys: DecoyActor[];
  keys: EscapeKeyItem[];
  escapeGate: Point;
  escapeOpen: boolean;
  pickups: PowerUpItem[];
  nextPickupInMs: number;
  ripples: SoundRipple[];
  radarPing: RadarPing | null;
  timeLeftMs: number;
  elapsedMs: number;
  winnerId: string | null;
  lastBanner: string;
  seq: number;
}

export interface ShadowLivePublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  x: number | null;
  y: number | null;
  angle: number;
  caught: boolean;
  escaped: boolean;
  inCover: boolean;
  cloaked: boolean;
  dashing: boolean;
  speedBoost: boolean;
  score: number;
  keysGrabbed: number;
  rescues: number;
  dashCdMs: number;
  cloakCdMs: number;
  smokeCdMs: number;
  decoyCdMs: number;
  radarCdMs: number;
  surgeMs: number;
  surgeCdMs: number;
}

export interface ShadowLivePublicView {
  config: ShadowLiveConfig;
  obstacles: Rect[];
  players: ShadowLivePublicPlayer[];
  smokes: SmokeCloud[];
  decoys: Array<{ id: string; x: number; y: number; color: string; emoji: string }>;
  keys: EscapeKeyItem[];
  escapeGate: Point;
  escapeOpen: boolean;
  pickups: PowerUpItem[];
  ripples: SoundRipple[];
  radarPing: RadarPing | null;
  myRole: 'seeker' | 'hider';
  timeLeftMs: number;
  elapsedMs: number;
  visionRange: number;
  visionHalfAngle: number;
  winnerId: string | null;
  lastBanner: string;
  seq: number;
}

export type ShadowLiveAction =
  | { type: 'MOVE'; dx: number; dy: number }
  | { type: 'ABILITY'; kind: 'dash' | 'smoke' | 'cloak' | 'decoy' | 'radar' | 'surge' }
  | { type: 'TICK_SIM'; dtMs?: number };

const MAPS: Record<ShadowLiveMapId, Rect[]> = {
  hostel: [
    // Outer corridor rooms & central pillar block
    { x: 110, y: 76, w: 120, h: 20, kind: 'wall' },
    { x: 110, y: 76, w: 20, h: 90, kind: 'wall' },
    { x: 370, y: 76, w: 120, h: 20, kind: 'wall' },
    { x: 470, y: 76, w: 20, h: 90, kind: 'wall' },
    { x: 110, y: 344, w: 120, h: 20, kind: 'wall' },
    { x: 110, y: 274, w: 20, h: 90, kind: 'wall' },
    { x: 370, y: 344, w: 120, h: 20, kind: 'wall' },
    { x: 470, y: 274, w: 20, h: 90, kind: 'wall' },
    { x: 266, y: 184, w: 68, h: 72, kind: 'wall' },
    // Dark bed/wardrobe cover shadows
    { x: 145, y: 112, w: 56, h: 42, kind: 'cover' },
    { x: 399, y: 112, w: 56, h: 42, kind: 'cover' },
    { x: 145, y: 286, w: 56, h: 42, kind: 'cover' },
    { x: 399, y: 286, w: 56, h: 42, kind: 'cover' },
    { x: 266, y: 66, w: 68, h: 36, kind: 'cover' },
    { x: 266, y: 338, w: 68, h: 36, kind: 'cover' },
  ],
  office: [
    // Cubicle clusters
    { x: 96, y: 92, w: 96, h: 18, kind: 'wall' },
    { x: 252, y: 92, w: 96, h: 18, kind: 'wall' },
    { x: 408, y: 92, w: 96, h: 18, kind: 'wall' },
    { x: 96, y: 330, w: 96, h: 18, kind: 'wall' },
    { x: 252, y: 330, w: 96, h: 18, kind: 'wall' },
    { x: 408, y: 330, w: 96, h: 18, kind: 'wall' },
    { x: 150, y: 184, w: 22, h: 72, kind: 'wall' },
    { x: 428, y: 184, w: 22, h: 72, kind: 'wall' },
    { x: 260, y: 204, w: 80, h: 32, kind: 'wall' },
    // Under-desk / conference shadow zones
    { x: 108, y: 114, w: 72, h: 40, kind: 'cover' },
    { x: 420, y: 114, w: 72, h: 40, kind: 'cover' },
    { x: 108, y: 286, w: 72, h: 40, kind: 'cover' },
    { x: 420, y: 286, w: 72, h: 40, kind: 'cover' },
    { x: 274, y: 144, w: 52, h: 44, kind: 'cover' },
    { x: 274, y: 252, w: 52, h: 44, kind: 'cover' },
  ],
  courtyard: [
    // Symmetrical pillars & central fountain
    { x: 255, y: 175, w: 90, h: 90, kind: 'wall' },
    { x: 120, y: 100, w: 36, h: 36, kind: 'wall' },
    { x: 444, y: 100, w: 36, h: 36, kind: 'wall' },
    { x: 120, y: 304, w: 36, h: 36, kind: 'wall' },
    { x: 444, y: 304, w: 36, h: 36, kind: 'wall' },
    // Lush hedge hiding bushes
    { x: 64, y: 188, w: 66, h: 64, kind: 'cover' },
    { x: 470, y: 188, w: 66, h: 64, kind: 'cover' },
    { x: 204, y: 60, w: 68, h: 44, kind: 'cover' },
    { x: 328, y: 60, w: 68, h: 44, kind: 'cover' },
    { x: 204, y: 336, w: 68, h: 44, kind: 'cover' },
    { x: 328, y: 336, w: 68, h: 44, kind: 'cover' },
  ],
};

const MAP_KEY_SPOTS: Record<ShadowLiveMapId, Point[]> = {
  hostel: [
    { x: 205, y: 220 },
    { x: 395, y: 220 },
    { x: 300, y: 132 },
  ],
  office: [
    { x: 76, y: 220 },
    { x: 524, y: 220 },
    { x: 300, y: 128 },
  ],
  courtyard: [
    { x: 192, y: 220 },
    { x: 408, y: 220 },
    { x: 300, y: 132 },
  ],
};

const MAP_PICKUP_SPOTS: Record<ShadowLiveMapId, Point[]> = {
  hostel: [
    { x: 58, y: 220 },
    { x: 542, y: 220 },
    { x: 300, y: 308 },
    { x: 205, y: 42 },
    { x: 395, y: 42 },
  ],
  office: [
    { x: 215, y: 220 },
    { x: 385, y: 220 },
    { x: 300, y: 308 },
    { x: 64, y: 64 },
    { x: 536, y: 64 },
  ],
  courtyard: [
    { x: 185, y: 140 },
    { x: 415, y: 140 },
    { x: 185, y: 300 },
    { x: 415, y: 300 },
    { x: 300, y: 306 },
  ],
};

const MAP_GATE: Record<ShadowLiveMapId, Point> = {
  hostel: { x: 300, y: 38 },
  office: { x: 300, y: 38 },
  courtyard: { x: 300, y: 38 },
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function insideRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function hitsWall(x: number, y: number, rad: number, obstacles: Rect[]): boolean {
  if (x - rad < 8 || x + rad > ARENA_W - 8 || y - rad < 8 || y + rad > ARENA_H - 8) return true;
  for (const r of obstacles) {
    if (r.kind !== 'wall') continue;
    const cx = clamp(x, r.x, r.x + r.w);
    const cy = clamp(y, r.y, r.y + r.h);
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < rad * rad) return true;
  }
  return false;
}

function moveWithSlide(
  x: number,
  y: number,
  dx: number,
  dy: number,
  rad: number,
  obstacles: Rect[]
): { x: number; y: number } {
  let nx = x;
  let ny = y;
  if (!hitsWall(x + dx, y, rad, obstacles)) nx = x + dx;
  if (!hitsWall(nx, y + dy, rad, obstacles)) ny = y + dy;
  return { x: nx, y: ny };
}

function isInCover(x: number, y: number, obstacles: Rect[]): boolean {
  return obstacles.some((r) => r.kind === 'cover' && insideRect(x, y, r));
}

function isInSmoke(x: number, y: number, smokes: SmokeCloud[]): boolean {
  return smokes.some((s) => Math.hypot(x - s.x, y - s.y) <= s.r);
}

function lineBlockedByWall(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: Rect[]
): boolean {
  const steps = 12;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    for (const r of obstacles) {
      if (r.kind === 'wall' && insideRect(px, py, r)) return true;
    }
  }
  return false;
}

function canSeekerSpot(
  seeker: ShadowLivePlayer,
  target: ShadowLivePlayer,
  state: ShadowLiveState
): boolean {
  if (target.caught || target.escaped) return true;
  if (target.cloakMs > 0) return false;
  const dist = Math.hypot(target.x - seeker.x, target.y - seeker.y);
  // Stepping right next to a hiding hider reveals them!
  if (dist < 42) return true;
  if (isInSmoke(target.x, target.y, state.smokes)) return false;
  if (isInCover(target.x, target.y, state.obstacles) && dist > 68) return false;

  const baseRange = state.config.visionMode === 'wide' ? 228 : 175;
  const range = seeker.surgeMs > 0 ? baseRange + 75 : baseRange;
  if (dist > range) return false;

  const baseHalf = state.config.visionMode === 'wide' ? 0.68 : 0.48;
  const halfAngle = seeker.surgeMs > 0 ? baseHalf + 0.32 : baseHalf;
  const toTarget = Math.atan2(target.y - seeker.y, target.x - seeker.x);
  let diff = toTarget - seeker.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > halfAngle) return false;

  return !lineBlockedByWall(seeker.x, seeker.y, target.x, target.y, state.obstacles);
}

export function createInitialShadowLiveState(
  roomPlayers: RoomPlayer[],
  config: Partial<ShadowLiveConfig> = DEFAULT_SHADOW_LIVE_CONFIG
): ShadowLiveState {
  const safe: ShadowLiveConfig = {
    mapId:
      config?.mapId === 'office' || config?.mapId === 'courtyard' ? config.mapId : 'hostel',
    durationSec:
      config?.durationSec === 45 || config?.durationSec === 90 ? config.durationSec : 60,
    visionMode: config?.visionMode === 'wide' ? 'wide' : 'narrow',
    abilitiesEnabled: config?.abilitiesEnabled !== false,
  };
  const obstacles = MAPS[safe.mapId];
  const list = roomPlayers.slice(0, 6);
  const hiderSpawns = [
    { x: 52, y: 52 },
    { x: ARENA_W - 52, y: 52 },
    { x: 52, y: ARENA_H - 52 },
    { x: ARENA_W - 52, y: ARENA_H - 52 },
    { x: 185, y: 40 },
  ];

  const players: ShadowLivePlayer[] = list.map((rp, i) => {
    const isSeeker = i === 0;
    const sp = isSeeker
      ? { x: ARENA_W / 2, y: ARENA_H - 42 }
      : hiderSpawns[(i - 1) % hiderSpawns.length];
    return {
      id: rp.playerId,
      nickname: rp.nickname,
      color: rp.color,
      emoji: rp.emoji,
      role: isSeeker ? 'seeker' : 'hider',
      x: sp.x,
      y: sp.y,
      angle: isSeeker ? -Math.PI / 2 : 0,
      vx: 0,
      vy: 0,
      caught: false,
      caughtAtMs: 0,
      escaped: false,
      score: 0,
      keysGrabbed: 0,
      rescues: 0,
      dashMs: 0,
      dashCdMs: 0,
      speedMs: 0,
      cloakMs: 0,
      cloakCdMs: 0,
      smokeCdMs: 0,
      decoyCdMs: 0,
      radarCdMs: 0,
      surgeMs: 0,
      surgeCdMs: 0,
      lastRippleMs: 0,
    };
  });

  const keys: EscapeKeyItem[] = MAP_KEY_SPOTS[safe.mapId].map((pt, idx) => ({
    id: `key_${idx}`,
    x: pt.x,
    y: pt.y,
    collected: false,
  }));

  return {
    config: safe,
    obstacles,
    players,
    smokes: [],
    decoys: [],
    keys,
    escapeGate: { ...MAP_GATE[safe.mapId] },
    escapeOpen: false,
    pickups: [],
    nextPickupInMs: 6500,
    ripples: [],
    radarPing: null,
    timeLeftMs: safe.durationSec * 1000,
    elapsedMs: 0,
    winnerId: null,
    lastBanner: 'Hiders: grab 3 Golden Keys to unlock the Escape Gate or survive!',
    seq: 0,
  };
}

function stepLive(state: ShadowLiveState, dtMs: number): ShadowLiveState {
  if (state.winnerId) return state;
  const dt = Math.max(8, Math.min(80, dtMs));
  const dtSec = dt / 1000;
  const elapsedMs = state.elapsedMs + dt;
  const timeLeftMs = Math.max(0, state.timeLeftMs - dt);
  const seq = state.seq + 1;
  let lastBanner = state.lastBanner;
  let ripples = state.ripples
    .map((r) => ({ ...r, ttlMs: r.ttlMs - dt }))
    .filter((r) => r.ttlMs > 0);

  const players = state.players.map((p) => {
    const dashMs = Math.max(0, p.dashMs - dt);
    const dashCdMs = Math.max(0, p.dashCdMs - dt);
    const speedMs = Math.max(0, p.speedMs - dt);
    const cloakMs = Math.max(0, p.cloakMs - dt);
    const cloakCdMs = Math.max(0, p.cloakCdMs - dt);
    const smokeCdMs = Math.max(0, p.smokeCdMs - dt);
    const decoyCdMs = Math.max(0, p.decoyCdMs - dt);
    const radarCdMs = Math.max(0, p.radarCdMs - dt);
    const surgeMs = Math.max(0, p.surgeMs - dt);
    const surgeCdMs = Math.max(0, p.surgeCdMs - dt);

    if (p.caught || p.escaped) {
      return {
        ...p,
        vx: 0,
        vy: 0,
        dashMs,
        dashCdMs,
        speedMs,
        cloakMs,
        cloakCdMs,
        smokeCdMs,
        decoyCdMs,
        radarCdMs,
        surgeMs,
        surgeCdMs,
      };
    }

    const baseSpeed = p.role === 'seeker' ? 150 : 140;
    const speedMult = (dashMs > 0 ? 1.9 : 1) * (speedMs > 0 ? 1.4 : 1);
    const speed = baseSpeed * speedMult;
    const pos = moveWithSlide(
      p.x,
      p.y,
      p.vx * speed * dtSec,
      p.vy * speed * dtSec,
      PLAYER_R,
      state.obstacles
    );
    const moveMag = Math.hypot(p.vx, p.vy);
    const moving = moveMag > 0.1;

    // Emit faint acoustic footstep ripples when un-cloaked Hiders sprint loudly outside cover!
    let lastRippleMs = p.lastRippleMs;
    if (
      p.role === 'hider' &&
      cloakMs <= 0 &&
      !isInCover(pos.x, pos.y, state.obstacles) &&
      (dashMs > 0 || speedMs > 0 || moveMag > 0.72) &&
      elapsedMs - lastRippleMs >= (dashMs > 0 ? 220 : 420)
    ) {
      lastRippleMs = elapsedMs;
      ripples = [
        ...ripples.slice(-9),
        { id: `rp_${seq}_${p.id}`, x: pos.x, y: pos.y, ttlMs: 850, maxTtlMs: 850 },
      ];
    }

    return {
      ...p,
      x: pos.x,
      y: pos.y,
      angle: moving ? Math.atan2(p.vy, p.vx) : p.angle,
      vx: p.vx * 0.88,
      vy: p.vy * 0.88,
      dashMs,
      dashCdMs,
      speedMs,
      cloakMs,
      cloakCdMs,
      smokeCdMs,
      decoyCdMs,
      radarCdMs,
      surgeMs,
      surgeCdMs,
      lastRippleMs,
      score: p.role === 'hider' ? p.score + dtSec : p.score,
    };
  });

  // Update smokes
  const smokes = state.smokes
    .map((s) => ({ ...s, ttlMs: s.ttlMs - dt }))
    .filter((s) => s.ttlMs > 0);

  // Update moving decoys (bounce off walls!)
  const decoys = state.decoys
    .map((d) => {
      const ttlMs = d.ttlMs - dt;
      let vx = d.vx;
      let vy = d.vy;
      let nx = d.x + vx * dtSec;
      let ny = d.y + vy * dtSec;
      if (hitsWall(nx, d.y, 11, state.obstacles)) {
        vx = -vx;
        nx = d.x;
      }
      if (hitsWall(d.x, ny, 11, state.obstacles)) {
        vy = -vy;
        ny = d.y;
      }
      return { ...d, x: nx, y: ny, vx, vy, ttlMs };
    })
    .filter((d) => d.ttlMs > 0);

  let radarPing =
    state.radarPing && state.radarPing.ttlMs - dt > 0
      ? { ...state.radarPing, ttlMs: state.radarPing.ttlMs - dt }
      : null;

  // Spawn power-ups periodically (max 2 active)
  let nextPickupInMs = state.nextPickupInMs - dt;
  let pickups = state.pickups
    .map((pk) => ({ ...pk, ttlMs: pk.ttlMs - dt }))
    .filter((pk) => pk.ttlMs > 0);
  if (nextPickupInMs <= 0 && pickups.length < 2) {
    nextPickupInMs = 11000;
    const spots = MAP_PICKUP_SPOTS[state.config.mapId];
    const open = spots.filter(
      (s) => !pickups.some((pk) => Math.hypot(pk.x - s.x, pk.y - s.y) < 30)
    );
    if (open.length > 0) {
      const pt = open[seq % open.length];
      const kinds: PowerUpKind[] = ['speed', 'refresh', 'sensor'];
      pickups = [
        ...pickups,
        { id: `pk_${seq}`, kind: kinds[(seq + pickups.length) % kinds.length], x: pt.x, y: pt.y, ttlMs: 14000 },
      ];
    }
  }

  // Collect Power-Ups
  pickups = pickups.filter((pk) => {
    for (const p of players) {
      if (p.caught || p.escaped) continue;
      if (Math.hypot(p.x - pk.x, p.y - pk.y) <= PICKUP_DIST) {
        if (pk.kind === 'speed') {
          p.speedMs = Math.max(p.speedMs, 4800);
          lastBanner = `⚡ ${p.nickname} grabbed Speed Boost!`;
        } else if (pk.kind === 'refresh') {
          p.dashCdMs = 0;
          p.cloakCdMs = 0;
          p.smokeCdMs = 0;
          p.decoyCdMs = 0;
          p.radarCdMs = 0;
          p.surgeCdMs = 0;
          lastBanner = `🔄 ${p.nickname} refreshed all abilities!`;
        } else {
          if (p.role === 'seeker') {
            const target = players
              .filter((h) => h.role === 'hider' && !h.caught && !h.escaped && h.cloakMs <= 0)
              .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
            if (target) {
              radarPing = { x: target.x, y: target.y, ttlMs: 2800 };
              lastBanner = `📡 ${p.nickname} snagged a Sensor Ping!`;
            }
          } else {
            p.cloakMs = Math.max(p.cloakMs, 2000);
            p.score += 15;
            lastBanner = `✨ ${p.nickname} gained Mini-Cloak (+15)!`;
          }
        }
        return false;
      }
    }
    return true;
  });

  // Collect Golden Escape Keys (Hiders only!)
  let escapeOpen = state.escapeOpen;
  const keys = state.keys.map((k) => {
    if (k.collected) return k;
    for (const p of players) {
      if (p.role !== 'hider' || p.caught || p.escaped) continue;
      if (Math.hypot(p.x - k.x, p.y - k.y) <= KEY_DIST) {
        p.score += 25;
        p.keysGrabbed += 1;
        lastBanner = `🔑 ${p.nickname} grabbed a Golden Key!`;
        return { ...k, collected: true };
      }
    }
    return k;
  });
  if (!escapeOpen && keys.every((k) => k.collected)) {
    escapeOpen = true;
    lastBanner = '🚪 ALL KEYS FOUND! Escape Gate at the TOP is OPEN!';
  }

  // Rescue trapped teammates!
  for (const h of players) {
    if (h.role !== 'hider' || h.caught || h.escaped) continue;
    for (const ally of players) {
      if (ally.role !== 'hider' || !ally.caught || ally.id === h.id) continue;
      if (elapsedMs - ally.caughtAtMs < 1200) continue;
      if (Math.hypot(h.x - ally.x, h.y - ally.y) <= RESCUE_DIST) {
        ally.caught = false;
        ally.cloakMs = Math.max(ally.cloakMs, 1400);
        h.score += 20;
        h.rescues += 1;
        lastBanner = `🤝 ${h.nickname} rescued ${ally.nickname}!`;
      }
    }
  }

  // Check Escape Gate (when open)
  if (escapeOpen) {
    for (const h of players) {
      if (h.role !== 'hider' || h.caught || h.escaped) continue;
      if (Math.hypot(h.x - state.escapeGate.x, h.y - state.escapeGate.y) <= ESCAPE_DIST) {
        h.escaped = true;
        h.score += 50;
        lastBanner = `🚪 ${h.nickname} ESCAPED! (+50)`;
      }
    }
  }

  // Catch check (Seeker tags any un-cloaked Hider within CATCH_DIST)
  const seeker = players.find((p) => p.role === 'seeker');
  if (seeker && elapsedMs > 1800) {
    for (const h of players) {
      if (h.role !== 'hider' || h.caught || h.escaped || h.cloakMs > 0) continue;
      if (Math.hypot(h.x - seeker.x, h.y - seeker.y) <= CATCH_DIST) {
        h.caught = true;
        h.caughtAtMs = elapsedMs;
        seeker.score += 30;
        lastBanner = `🚨 ${seeker.nickname} caught ${h.nickname}!`;
      }
    }
  }

  // Win check
  const activeHiders = players.filter((p) => p.role === 'hider' && !p.caught && !p.escaped);
  const escapedHiders = players.filter((p) => p.role === 'hider' && p.escaped);
  let winnerId: string | null = null;
  if (activeHiders.length === 0) {
    if (escapedHiders.length > 0) {
      const top = [...escapedHiders].sort((a, b) => b.score - a.score)[0];
      winnerId = top.id;
      lastBanner = `🚪 ${top.nickname} & Hiders escaped!`;
    } else if (seeker) {
      winnerId = seeker.id;
      lastBanner = `🏆 ${seeker.nickname} caught everyone!`;
    }
  } else if (timeLeftMs <= 0) {
    const survivors = [...escapedHiders, ...activeHiders].sort((a, b) => b.score - a.score);
    winnerId = survivors[0]?.id ?? seeker?.id ?? null;
    lastBanner = survivors[0]
      ? `🎉 Time up! ${survivors[0].nickname} & Hiders survived!`
      : 'Match complete!';
  }

  return {
    ...state,
    players,
    smokes,
    decoys,
    keys,
    escapeOpen,
    pickups,
    nextPickupInMs,
    ripples,
    radarPing,
    timeLeftMs,
    elapsedMs,
    winnerId,
    lastBanner,
    seq,
  };
}

export function reduceShadowLive(
  state: ShadowLiveState,
  action: ShadowLiveAction,
  senderPlayerId: string
): { state: ShadowLiveState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  if (action.type === 'TICK_SIM') {
    return { state: stepLive(state, action.dtMs ?? 33.33) };
  }

  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const actor = state.players[idx];
  if (actor.caught || actor.escaped) return { state };

  if (action.type === 'MOVE') {
    const mag = Math.hypot(action.dx, action.dy);
    const nx = mag > 1 ? action.dx / mag : action.dx;
    const ny = mag > 1 ? action.dy / mag : action.dy;
    const players = state.players.map((p, i) =>
      i === idx ? { ...p, vx: clamp(nx, -1, 1), vy: clamp(ny, -1, 1) } : p
    );
    return { state: { ...state, players, seq: state.seq + 1 } };
  }

  if (!state.config.abilitiesEnabled) {
    return { state, error: 'Abilities disabled in lobby.' };
  }

  const players = state.players.map((p) => ({ ...p }));
  const me = players[idx];
  let smokes = state.smokes;
  let decoys = state.decoys;
  let radarPing = state.radarPing;
  let lastBanner = state.lastBanner;

  if (action.kind === 'dash' && me.dashCdMs <= 0) {
    me.dashMs = 680;
    me.dashCdMs = 5000;
    return { state: { ...state, players, lastBanner: `⚡ ${me.nickname} dashed!`, seq: state.seq + 1 } };
  }

  if (me.role === 'hider') {
    if (action.kind === 'smoke' && me.smokeCdMs <= 0) {
      me.smokeCdMs = 10500;
      smokes = [
        ...smokes.slice(-4),
        { id: `sm_${state.seq}`, x: me.x, y: me.y, r: 60, ttlMs: 4600 },
      ];
      lastBanner = '💨 A Smoke Bomb deployed!';
      return { state: { ...state, players, smokes, lastBanner, seq: state.seq + 1 } };
    }
    if (action.kind === 'cloak' && me.cloakCdMs <= 0) {
      me.cloakMs = 3200;
      me.cloakCdMs = 12500;
      return { state: { ...state, players, lastBanner: '👻 Someone vanished into cloak!', seq: state.seq + 1 } };
    }
    if (action.kind === 'decoy' && me.decoyCdMs <= 0) {
      me.decoyCdMs = 11500;
      const ang = me.angle + Math.PI * 0.5;
      decoys = [
        ...decoys.slice(-4),
        {
          id: `dc_${state.seq}`,
          ownerId: me.id,
          x: me.x,
          y: me.y,
          vx: Math.cos(ang) * 98,
          vy: Math.sin(ang) * 98,
          color: me.color,
          emoji: me.emoji,
          ttlMs: 5500,
        },
      ];
      return { state: { ...state, players, decoys, lastBanner: '🎭 A Decoy appeared!', seq: state.seq + 1 } };
    }
  } else {
    if (action.kind === 'radar' && me.radarCdMs <= 0) {
      me.radarCdMs = 9000;
      const target = players
        .filter((p) => p.role === 'hider' && !p.caught && !p.escaped && p.cloakMs <= 0)
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (target) {
        radarPing = { x: target.x, y: target.y, ttlMs: 2800 };
        lastBanner = `📡 ${me.nickname} triggered Radar Pulse!`;
      } else {
        lastBanner = `📡 Radar found only silence…`;
      }
      return { state: { ...state, players, radarPing, lastBanner, seq: state.seq + 1 } };
    }
    if (action.kind === 'surge' && me.surgeCdMs <= 0) {
      me.surgeMs = 4200;
      me.surgeCdMs = 10500;
      return { state: { ...state, players, lastBanner: `🔦 ${me.nickname} activated Wide Beam!`, seq: state.seq + 1 } };
    }
  }

  return { state };
}

export function getShadowLiveBotAction(
  state: ShadowLiveState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): ShadowLiveAction | null {
  if (state.winnerId) return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.caught || bot.escaped) return { type: 'TICK_SIM', dtMs: 50 };

  const seeker = state.players.find((p) => p.role === 'seeker');
  const noise = difficulty === 'smart' ? 0.14 : difficulty === 'normal' ? 0.42 : 0.8;

  if (bot.role === 'seeker') {
    const visible = state.players
      .filter((p) => p.role === 'hider' && !p.caught && !p.escaped && canSeekerSpot(bot, p, state))
      .sort((a, b) => Math.hypot(a.x - bot.x, a.y - bot.y) - Math.hypot(b.x - bot.x, b.y - bot.y))[0];
    const newestRipple = state.ripples[state.ripples.length - 1];
    const target =
      visible ??
      (state.radarPing ? { x: state.radarPing.x, y: state.radarPing.y } : null) ??
      (newestRipple ? { x: newestRipple.x, y: newestRipple.y } : null);
    if (!target && state.config.abilitiesEnabled && bot.radarCdMs <= 0 && Math.random() < 0.08) {
      return { type: 'ABILITY', kind: 'radar' };
    }
    if (target && state.config.abilitiesEnabled && bot.dashCdMs <= 0 && Math.hypot(target.x - bot.x, target.y - bot.y) < 135) {
      return { type: 'ABILITY', kind: 'dash' };
    }
    const tx = target ? target.x : ARENA_W / 2 + Math.cos(state.elapsedMs * 0.0011) * 190;
    const ty = target ? target.y : ARENA_H / 2 + Math.sin(state.elapsedMs * 0.0014) * 140;
    const ang = Math.atan2(ty - bot.y, tx - bot.x) + (Math.random() - 0.5) * noise;
    return { type: 'MOVE', dx: Math.cos(ang), dy: Math.sin(ang) };
  }

  // Hider bot: flee Seeker, rescue allies, sprint for Keys & Escape Gate!
  if (!seeker) return { type: 'TICK_SIM', dtMs: 50 };
  const dist = Math.hypot(bot.x - seeker.x, bot.y - seeker.y);
  if (state.config.abilitiesEnabled && dist < 125) {
    if (bot.cloakCdMs <= 0) return { type: 'ABILITY', kind: 'cloak' };
    if (bot.smokeCdMs <= 0) return { type: 'ABILITY', kind: 'smoke' };
    if (bot.dashCdMs <= 0) return { type: 'ABILITY', kind: 'dash' };
  }
  if (dist < 165) {
    const away = Math.atan2(bot.y - seeker.y, bot.x - seeker.x) + (Math.random() - 0.5) * noise;
    return { type: 'MOVE', dx: Math.cos(away), dy: Math.sin(away) };
  }
  if (state.escapeOpen) {
    const a = Math.atan2(state.escapeGate.y - bot.y, state.escapeGate.x - bot.x);
    return { type: 'MOVE', dx: Math.cos(a), dy: Math.sin(a) };
  }
  // Try rescuing a safe trapped ally
  const trapped = state.players.find(
    (p) => p.role === 'hider' && p.caught && Math.hypot(p.x - seeker.x, p.y - seeker.y) > 120
  );
  if (trapped) {
    const a = Math.atan2(trapped.y - bot.y, trapped.x - bot.x);
    return { type: 'MOVE', dx: Math.cos(a), dy: Math.sin(a) };
  }
  // Grab uncollected key
  const key = state.keys.find((k) => !k.collected);
  if (key) {
    const a = Math.atan2(key.y - bot.y, key.x - bot.x);
    return { type: 'MOVE', dx: Math.cos(a) * 0.78, dy: Math.sin(a) * 0.78 };
  }
  // Sneak near cover
  const cover = state.obstacles.find((r) => r.kind === 'cover');
  if (cover) {
    const cx = cover.x + cover.w / 2;
    const cy = cover.y + cover.h / 2;
    if (Math.hypot(cx - bot.x, cy - bot.y) > 18) {
      const a = Math.atan2(cy - bot.y, cx - bot.x);
      return { type: 'MOVE', dx: Math.cos(a) * 0.65, dy: Math.sin(a) * 0.65 };
    }
  }
  return { type: 'TICK_SIM', dtMs: 50 };
}

export function projectShadowLive(state: ShadowLiveState, playerId: string): ShadowLivePublicView {
  const me = state.players.find((p) => p.id === playerId) ?? state.players[0];
  const isSeeker = me?.role === 'seeker';
  const seeker = state.players.find((p) => p.role === 'seeker');
  const baseRange = state.config.visionMode === 'wide' ? 228 : 175;
  const visionRange = seeker && seeker.surgeMs > 0 ? baseRange + 75 : baseRange;
  const baseHalf = state.config.visionMode === 'wide' ? 0.68 : 0.48;
  const visionHalfAngle = seeker && seeker.surgeMs > 0 ? baseHalf + 0.32 : baseHalf;

  return {
    config: state.config,
    obstacles: state.obstacles,
    myRole: me?.role ?? 'hider',
    players: state.players.map((p) => {
      // SECURITY: Never send hidden hider coords to Seeker outside flashlight cone!
      const canSee =
        Boolean(state.winnerId) ||
        !isSeeker ||
        p.id === playerId ||
        p.role === 'seeker' ||
        p.caught ||
        p.escaped ||
        Boolean(seeker && canSeekerSpot(seeker, p, state));
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        role: p.role,
        x: canSee ? Math.round(p.x * 10) / 10 : null,
        y: canSee ? Math.round(p.y * 10) / 10 : null,
        angle: p.angle,
        caught: p.caught,
        escaped: p.escaped,
        inCover: isInCover(p.x, p.y, state.obstacles),
        cloaked: p.cloakMs > 0,
        dashing: p.dashMs > 0,
        speedBoost: p.speedMs > 0,
        score: Math.round(p.score),
        keysGrabbed: p.keysGrabbed,
        rescues: p.rescues,
        dashCdMs: p.dashCdMs,
        cloakCdMs: p.cloakCdMs,
        smokeCdMs: p.smokeCdMs,
        decoyCdMs: p.decoyCdMs,
        radarCdMs: p.radarCdMs,
        surgeMs: p.surgeMs,
        surgeCdMs: p.surgeCdMs,
      };
    }),
    smokes: state.smokes,
    decoys: state.decoys.map((d) => ({ id: d.id, x: d.x, y: d.y, color: d.color, emoji: d.emoji })),
    keys: state.keys,
    escapeGate: state.escapeGate,
    escapeOpen: state.escapeOpen,
    pickups: state.pickups,
    ripples: state.ripples,
    radarPing: state.radarPing,
    timeLeftMs: state.timeLeftMs,
    elapsedMs: state.elapsedMs,
    visionRange,
    visionHalfAngle,
    winnerId: state.winnerId,
    lastBanner: state.lastBanner,
    seq: state.seq,
  };
}
