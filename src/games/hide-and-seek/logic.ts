import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type HsMapTheme = 'office' | 'mansion' | 'cyber';

export interface HsConfig {
  theme: HsMapTheme;
  maxTurns: 12 | 16 | 20;
}

export const SAFE_DEFAULT_HS_CONFIG: HsConfig = {
  theme: 'mansion',
  maxTurns: 16,
};

export type HsTile = 'floor' | 'cover' | 'wall' | 'ventA' | 'ventB';

export interface HsRipple {
  r: number;
  c: number;
  ttl: number; // turns remaining
  kind: 'noise' | 'radar' | 'decoy';
}

export interface HsDecoy {
  id: string;
  ownerId: string;
  r: number;
  c: number;
  triggered: boolean;
}

export interface HsPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  r: number;
  c: number;
  caught: boolean;
  decoysLeft: number;
  smokeLeft: number;
  radarLeft: number;
  smokedTurns: number; // hides from sonar/flashlight while > 0
  score: number;
}

export interface HsState {
  config: HsConfig;
  size: number;
  grid: HsTile[][];
  turn: number; // 1..maxTurns
  players: HsPlayerInternal[];
  seekerId: string;
  currentTurnIndex: number;
  seekerStepsLeft: number;
  decoys: HsDecoy[];
  ripples: HsRipple[];
  blackoutActive: boolean;
  bloodhoundActive: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface HsPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  r: number | null; // strictly null for hidden hiders when viewed by seeker!
  c: number | null;
  caught: boolean;
  score: number;
  decoysLeft: number;
  smokeLeft: number;
  radarLeft: number;
}

export interface HsPublicView {
  config: HsConfig;
  size: number;
  grid: HsTile[][];
  turn: number;
  maxTurns: number;
  myRole: 'seeker' | 'hider';
  players: HsPublicPlayer[];
  currentTurnPlayerId: string | null;
  seekerStepsLeft: number;
  decoys: HsDecoy[];
  ripples: HsRipple[];
  proximityHint: 'hot' | 'warm' | 'cold' | 'hidden' | null;
  blackoutActive: boolean;
  bloodhoundActive: boolean;
  lastBanner: string;
  winnerId: string | null;
}

export type HsAction =
  | { type: 'MOVE'; r: number; c: number; sprint?: boolean }
  | { type: 'USE_VENT' }
  | { type: 'DROP_DECOY' }
  | { type: 'SMOKE_BOMB' }
  | { type: 'RADAR_PING' }
  | { type: 'WAIT' };

const MAPS: Record<HsMapTheme, string[]> = {
  mansion: [
    'C..W..A',
    '.W.C.W.',
    '...C...',
    'W.C.C.W',
    '...C...',
    '.W.C.W.',
    'B..W..C',
  ],
  office: [
    'C.C.W.A',
    '..C...C',
    'W..W..W',
    '.C...C.',
    'W..W..W',
    'C...C..',
    'B.W.C.C',
  ],
  cyber: [
    'A..W..C',
    '.CC.CC.',
    '..W.W..',
    'C..C..C',
    '..W.W..',
    '.CC.CC.',
    'C..W..B',
  ],
};

function parseMap(theme: HsMapTheme): HsTile[][] {
  const rows = MAPS[theme] || MAPS.mansion;
  return rows.map((line) =>
    line.split('').map((ch): HsTile => {
      if (ch === 'W') return 'wall';
      if (ch === 'C') return 'cover';
      if (ch === 'A') return 'ventA';
      if (ch === 'B') return 'ventB';
      return 'floor';
    })
  );
}

function manhattan(r1: number, c1: number, r2: number, c2: number): number {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

function findOpenCells(grid: HsTile[][]): Array<{ r: number; c: number }> {
  const out: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] !== 'wall') out.push({ r, c });
    }
  }
  return out;
}

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `hs_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function checkWinner(state: HsState): HsState {
  const hidersAlive = state.players.filter((p) => p.role === 'hider' && !p.caught);
  const seeker = state.players.find((p) => p.role === 'seeker')!;
  if (hidersAlive.length === 0) {
    return {
      ...state,
      winnerId: seeker.id,
      lastBanner: `🏆 ${seeker.nickname} (Seeker) caught EVERY hider!`,
    };
  }
  if (state.turn > state.config.maxTurns) {
    const topHider = [...hidersAlive].sort((a, b) => b.score - a.score)[0];
    return {
      ...state,
      winnerId: topHider.id,
      lastBanner: `🌅 Dawn breaks! ${topHider.nickname} & surviving hiders win!`,
    };
  }
  return state;
}

export function createInitialHsState(
  roomPlayers: RoomPlayer[],
  config: HsConfig = SAFE_DEFAULT_HS_CONFIG,
  rng: () => number = Math.random
): HsState {
  const safe: HsConfig = {
    theme: config.theme === 'office' || config.theme === 'cyber' ? config.theme : 'mansion',
    maxTurns: config.maxTurns === 12 || config.maxTurns === 20 ? config.maxTurns : 16,
  };
  const grid = parseMap(safe.theme);
  const size = grid.length;
  const open = findOpenCells(grid);
  const seekerIdx = Math.floor(rng() * roomPlayers.length);

  // Place seeker in center-ish spot, hiders far away in cover!
  const center = { r: Math.floor(size / 2), c: Math.floor(size / 2) };
  const farSpots = [...open]
    .filter((pt) => manhattan(pt.r, pt.c, center.r, center.c) >= 3)
    .sort(() => rng() - 0.5);

  const players: HsPlayerInternal[] = roomPlayers.slice(0, 8).map((rp, i) => {
    const isSeeker = i === seekerIdx;
    const spot = isSeeker
      ? center
      : farSpots[i % farSpots.length] || open[0];
    return {
      id: rp.playerId,
      nickname: rp.nickname,
      color: rp.color,
      emoji: rp.emoji,
      role: isSeeker ? 'seeker' : 'hider',
      r: spot.r,
      c: spot.c,
      caught: false,
      decoysLeft: isSeeker ? 0 : 1,
      smokeLeft: isSeeker ? 0 : 1,
      radarLeft: isSeeker ? 2 : 0,
      smokedTurns: 0,
      score: 0,
    };
  });

  const seeker = players[seekerIdx];
  return {
    config: safe,
    size,
    grid,
    turn: 1,
    players,
    seekerId: seeker.id,
    currentTurnIndex: seekerIdx,
    seekerStepsLeft: 2,
    decoys: [],
    ripples: [],
    blackoutActive: false,
    bloodhoundActive: false,
    lastBanner: `🔦 ${seeker.nickname} is the SEEKER! Hiders use vents, smoke & decoys!`,
    winnerId: null,
    seq: 1,
  };
}

function advanceTurn(state: HsState): HsState {
  const players = state.players;
  let nextIdx = state.currentTurnIndex;
  let nextTurn = state.turn;
  let nextRipples = state.ripples;

  for (let step = 1; step <= players.length; step++) {
    const candidate = (state.currentTurnIndex + step) % players.length;
    if (candidate === 0) {
      nextTurn += 1;
      // Decay ripples & smoke every full round
      nextRipples = nextRipples
        .map((rp) => ({ ...rp, ttl: rp.ttl - 1 }))
        .filter((rp) => rp.ttl > 0);
    }
    const pl = players[candidate];
    if (!pl.caught) {
      nextIdx = candidate;
      break;
    }
  }

  const blackoutActive = nextTurn % 4 === 0;
  const bloodhoundActive = nextTurn >= state.config.maxTurns - 2;
  const nextPlayers = players.map((p, i) =>
    i === nextIdx && p.smokedTurns > 0 ? { ...p, smokedTurns: p.smokedTurns - 1 } : p
  );
  const nextPl = nextPlayers[nextIdx];
  const seekerStepsLeft =
    nextPl.role === 'seeker' ? (bloodhoundActive ? 3 : 2) : 1;

  return checkWinner({
    ...state,
    players: nextPlayers,
    turn: nextTurn,
    currentTurnIndex: nextIdx,
    seekerStepsLeft,
    ripples: nextRipples,
    blackoutActive,
    bloodhoundActive,
  });
}

function findOtherVent(grid: HsTile[][], cur: HsTile): { r: number; c: number } | null {
  const target: HsTile = cur === 'ventA' ? 'ventB' : 'ventA';
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === target) return { r, c };
    }
  }
  return null;
}

export function reduceHs(
  state: HsState,
  action: HsAction,
  senderPlayerId: string
): { state: HsState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished!' };
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) {
    return { state, error: 'Wait for your turn.' };
  }
  const seq = state.seq + 1;

  if (action.type === 'WAIT') {
    const next = advanceTurn({ ...state, seq, lastBanner: `${current.nickname} held position silently.` });
    return { state: next, events: [makeEvent(seq, 'WAIT', { actorName: current.nickname, actorColor: current.color })] };
  }

  if (action.type === 'DROP_DECOY') {
    if (current.role !== 'hider' || current.decoysLeft <= 0) {
      return { state, error: 'No decoys left!' };
    }
    const decoy: HsDecoy = {
      id: `dec_${seq}`,
      ownerId: current.id,
      r: current.r,
      c: current.c,
      triggered: false,
    };
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, decoysLeft: p.decoysLeft - 1 } : p
    );
    const ripples: HsRipple[] = [
      ...state.ripples,
      { r: current.r, c: current.c, ttl: 2, kind: 'decoy' },
    ];
    return {
      state: {
        ...state,
        players,
        decoys: [...state.decoys, decoy],
        ripples,
        lastBanner: `🎭 A Hider dropped a Hologram Decoy!`,
        seq,
      },
      events: [makeEvent(seq, 'DECOY', { actorName: current.nickname, actorColor: current.color })],
    };
  }

  if (action.type === 'SMOKE_BOMB') {
    if (current.role !== 'hider' || current.smokeLeft <= 0) {
      return { state, error: 'No smoke bombs left!' };
    }
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, smokeLeft: p.smokeLeft - 1, smokedTurns: 2, score: p.score + 20 } : p
    );
    const next = advanceTurn({
      ...state,
      players,
      seq,
      lastBanner: `💨 POOF! A Hider vanished in a Smoke Bomb!`,
    });
    return { state: next, events: [makeEvent(seq, 'SMOKE', { actorName: current.nickname, actorColor: current.color })] };
  }

  if (action.type === 'RADAR_PING') {
    if (current.role !== 'seeker' || current.radarLeft <= 0) {
      return { state, error: 'No radar pings left!' };
    }
    const hiders = state.players.filter((p) => p.role === 'hider' && !p.caught && p.smokedTurns === 0);
    const closest = [...hiders].sort(
      (a, b) => manhattan(a.r, a.c, current.r, current.c) - manhattan(b.r, b.c, current.r, current.c)
    )[0];
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, radarLeft: p.radarLeft - 1 } : p
    );
    const ripples: HsRipple[] = closest
      ? [...state.ripples, { r: closest.r, c: closest.c, ttl: 2, kind: 'radar' }]
      : state.ripples;
    return {
      state: {
        ...state,
        players,
        ripples,
        lastBanner: closest
          ? `📡 RADAR LOCK! Faint signal detected near (${closest.r + 1}, ${closest.c + 1})!`
          : `📡 Radar swept empty — smoke jammed the signal!`,
        seq,
      },
      events: [makeEvent(seq, 'RADAR', { actorName: current.nickname, actorColor: current.color })],
    };
  }

  if (action.type === 'USE_VENT') {
    if (current.role !== 'hider') return { state, error: 'Only hiders fit in vents!' };
    const tile = state.grid[current.r][current.c];
    if (tile !== 'ventA' && tile !== 'ventB') {
      return { state, error: 'Stand on a Vent tile (🌀) to teleport!' };
    }
    const dest = findOtherVent(state.grid, tile);
    if (!dest) return { state, error: 'Paired vent not found.' };
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, r: dest.r, c: dest.c, score: p.score + 15 } : p
    );
    const ripples: HsRipple[] = [...state.ripples, { r: dest.r, c: dest.c, ttl: 2, kind: 'noise' }];
    const next = advanceTurn({
      ...state,
      players,
      ripples,
      seq,
      lastBanner: `🌀 CLANG! Someone jumped through a secret vent!`,
    });
    return { state: next, events: [makeEvent(seq, 'VENT', { actorName: current.nickname, actorColor: current.color })] };
  }

  if (action.type === 'MOVE') {
    const { r, c, sprint } = action;
    if (r < 0 || c < 0 || r >= state.size || c >= state.size) {
      return { state, error: 'Out of bounds.' };
    }
    if (state.grid[r][c] === 'wall') {
      return { state, error: 'Blocked by a wall!' };
    }
    const dist = manhattan(current.r, current.c, r, c);
    const maxDist = current.role === 'hider' && sprint ? 2 : 1;
    if (dist < 1 || dist > maxDist) {
      return { state, error: maxDist === 2 ? 'Sprint moves up to 2 tiles.' : 'Move 1 adjacent tile.' };
    }

    let players = state.players.map((p) => (p.id === current.id ? { ...p, r, c } : p));
    let decoys = state.decoys;
    let ripples = state.ripples;
    let banner = '';
    const events: GameEvent[] = [];

    if (current.role === 'hider' && sprint && dist === 2) {
      ripples = [...ripples, { r, c, ttl: 2, kind: 'noise' }];
      banner = `🌊 Footsteps echoed across the map!`;
    }

    if (current.role === 'seeker') {
      // Check decoy trap first!
      const decoyHit = decoys.find((d) => !d.triggered && d.r === r && d.c === c);
      if (decoyHit) {
        decoys = decoys.map((d) => (d.id === decoyHit.id ? { ...d, triggered: true } : d));
        players = players.map((p) => (p.id === decoyHit.ownerId ? { ...p, score: p.score + 50 } : p));
        banner = `🎭 BAMBOOZLED! ${current.nickname} caught a Hologram Decoy!`;
        events.push(makeEvent(seq, 'DECOY_HIT', { actorName: current.nickname, actorColor: current.color }));
      }
      // Check caught hiders on this tile!
      const caughtHere = players.filter(
        (p) => p.role === 'hider' && !p.caught && p.r === r && p.c === c
      );
      if (caughtHere.length > 0) {
        const caughtIds = new Set(caughtHere.map((x) => x.id));
        players = players.map((p) => {
          if (caughtIds.has(p.id)) return { ...p, caught: true };
          if (p.id === current.id) return { ...p, score: p.score + 100 * caughtHere.length };
          return p;
        });
        const names = caughtHere.map((x) => x.nickname).join(', ');
        banner = `🚨 CAUGHT! ${current.nickname} spotted ${names}!`;
        events.push(makeEvent(seq, 'CAUGHT', { actorName: current.nickname, actorColor: current.color, targetName: names }));
      } else if (!banner) {
        banner = `🔦 ${current.nickname} swept (${r + 1}, ${c + 1}) — empty!`;
      }

      const stepsLeft = state.seekerStepsLeft - 1;
      const midState = checkWinner({
        ...state,
        players,
        decoys,
        ripples,
        seekerStepsLeft: stepsLeft,
        lastBanner: banner,
        seq,
      });
      if (midState.winnerId) return { state: midState, events };
      if (stepsLeft > 0) return { state: midState, events };
      return { state: advanceTurn(midState), events };
    }

    // Hider moved
    const survivedBonus = 5;
    players = players.map((p) => (p.id === current.id ? { ...p, score: p.score + survivedBonus } : p));
    const next = advanceTurn({
      ...state,
      players,
      decoys,
      ripples,
      lastBanner: banner || `🤫 A Hider slipped silently through the shadows.`,
      seq,
    });
    return { state: next, events };
  }

  return { state, error: 'Unknown action.' };
}

export function projectHsForPlayer(state: HsState, playerId: string): HsPublicView {
  const me = state.players.find((p) => p.id === playerId) ?? state.players[0];
  const isSeeker = me?.role === 'seeker';
  let proximityHint: HsPublicView['proximityHint'] = null;

  if (isSeeker && me) {
    const aliveHiders = state.players.filter((p) => p.role === 'hider' && !p.caught);
    const unsmoked = aliveHiders.filter((p) => p.smokedTurns === 0);
    if (unsmoked.length === 0) {
      proximityHint = 'hidden';
    } else {
      const minD = Math.min(...unsmoked.map((h) => manhattan(me.r, me.c, h.r, h.c)));
      proximityHint = minD <= 1 ? 'hot' : minD <= 2 ? 'warm' : 'cold';
    }
  }

  return {
    config: state.config,
    size: state.size,
    grid: state.grid,
    turn: state.turn,
    maxTurns: state.config.maxTurns,
    myRole: me?.role ?? 'hider',
    players: state.players.map((p) => {
      const canSee =
        Boolean(state.winnerId) ||
        !isSeeker ||
        p.id === playerId ||
        p.role === 'seeker' ||
        p.caught ||
        (me !== undefined && manhattan(me.r, me.c, p.r, p.c) <= 1 && p.smokedTurns === 0);
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        role: p.role,
        r: canSee ? p.r : null,
        c: canSee ? p.c : null,
        caught: p.caught,
        score: p.score,
        decoysLeft: p.decoysLeft,
        smokeLeft: p.smokeLeft,
        radarLeft: p.radarLeft,
      };
    }),
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    seekerStepsLeft: state.seekerStepsLeft,
    decoys: state.decoys.filter((d) => !d.triggered),
    ripples: state.ripples,
    proximityHint,
    blackoutActive: state.blackoutActive,
    bloodhoundActive: state.bloodhoundActive,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getHsBotMove(state: HsState, botId: string): HsAction | null {
  if (state.winnerId) return null;
  const bot = state.players[state.currentTurnIndex];
  if (!bot || bot.id !== botId || bot.caught) return null;

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const validMoves = dirs
    .map(([dr, dc]) => ({ r: bot.r + dr, c: bot.c + dc }))
    .filter(
      (pt) =>
        pt.r >= 0 &&
        pt.c >= 0 &&
        pt.r < state.size &&
        pt.c < state.size &&
        state.grid[pt.r][pt.c] !== 'wall'
    );

  if (bot.role === 'seeker') {
    if (bot.radarLeft > 0 && state.ripples.length === 0 && Math.random() < 0.45) {
      return { type: 'RADAR_PING' };
    }
    const targetRipple = state.ripples[state.ripples.length - 1];
    if (targetRipple && validMoves.length > 0) {
      validMoves.sort(
        (a, b) =>
          manhattan(a.r, a.c, targetRipple.r, targetRipple.c) -
          manhattan(b.r, b.c, targetRipple.r, targetRipple.c)
      );
      return { type: 'MOVE', r: validMoves[0].r, c: validMoves[0].c };
    }
    const pick = validMoves[Math.floor(Math.random() * validMoves.length)];
    return pick ? { type: 'MOVE', r: pick.r, c: pick.c } : { type: 'WAIT' };
  }

  // Hider AI: flee from seeker, use smoke/decoy when close, jump vents!
  const seeker = state.players.find((p) => p.role === 'seeker')!;
  const distToSeeker = manhattan(bot.r, bot.c, seeker.r, seeker.c);
  if (distToSeeker <= 2 && bot.smokeLeft > 0) return { type: 'SMOKE_BOMB' };
  if (distToSeeker <= 2 && bot.decoysLeft > 0) return { type: 'DROP_DECOY' };
  const tile = state.grid[bot.r][bot.c];
  if (distToSeeker <= 2 && (tile === 'ventA' || tile === 'ventB')) {
    return { type: 'USE_VENT' };
  }
  if (validMoves.length > 0) {
    validMoves.sort(
      (a, b) => manhattan(b.r, b.c, seeker.r, seeker.c) - manhattan(a.r, a.c, seeker.r, seeker.c)
    );
    return { type: 'MOVE', r: validMoves[0].r, c: validMoves[0].c };
  }
  return { type: 'WAIT' };
}

export function formatHsLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    switch (e.type) {
      case 'CAUGHT':
        return { id: e.id, text: `🚨 ${actor} caught ${p.targetName}!`, tone: 'danger', timestamp: e.timestamp };
      case 'DECOY_HIT':
        return { id: e.id, text: `🎭 ${actor} got tricked by a Decoy!`, tone: 'warning', timestamp: e.timestamp };
      case 'SMOKE':
        return { id: e.id, text: `💨 Smoke Bomb triggered!`, tone: 'info', timestamp: e.timestamp };
      case 'VENT':
        return { id: e.id, text: `🌀 Someone used a secret vent!`, tone: 'info', timestamp: e.timestamp };
      case 'RADAR':
        return { id: e.id, text: `📡 Seeker fired a Radar Ping!`, tone: 'warning', timestamp: e.timestamp };
      default:
        return { id: e.id, text: `${actor ?? 'Player'} moved silently`, tone: 'neutral', timestamp: e.timestamp };
    }
  });
}
