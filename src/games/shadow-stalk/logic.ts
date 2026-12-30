import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type SsMapTheme = 'mansion' | 'office' | 'cyber';

export interface SsConfig {
  theme: SsMapTheme;
  maxTurns: 12 | 16 | 20;
}

export const DEFAULT_SS_CONFIG: SsConfig = {
  theme: 'mansion',
  maxTurns: 16,
};

export type SsTile = 'floor' | 'cover' | 'wall' | 'ventA' | 'ventB';

export interface SsRipple {
  r: number;
  c: number;
  ttl: number;
  kind: 'noise' | 'radar' | 'decoy';
}

export interface SsDecoy {
  id: string;
  ownerId: string;
  r: number;
  c: number;
  triggered: boolean;
}

export interface SsPlayerInternal {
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
  cloakLeft: number;
  radarLeft: number;
  listenLeft: number;
  smokedTurns: number;
  cloakedTurns: number;
  score: number;
}

export interface SsState {
  config: SsConfig;
  size: number;
  grid: SsTile[][];
  turn: number;
  players: SsPlayerInternal[];
  seekerId: string;
  currentTurnIndex: number;
  seekerStepsLeft: number;
  decoys: SsDecoy[];
  ripples: SsRipple[];
  blackoutActive: boolean;
  bloodhoundActive: boolean;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface SsPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  role: 'seeker' | 'hider';
  r: number | null;
  c: number | null;
  caught: boolean;
  smoked: boolean;
  cloaked: boolean;
  score: number;
  decoysLeft: number;
  smokeLeft: number;
  cloakLeft: number;
  radarLeft: number;
  listenLeft: number;
}

export interface SsPublicView {
  config: SsConfig;
  size: number;
  grid: SsTile[][];
  turn: number;
  maxTurns: number;
  myRole: 'seeker' | 'hider';
  players: SsPublicPlayer[];
  currentTurnPlayerId: string | null;
  seekerStepsLeft: number;
  decoys: SsDecoy[];
  ripples: SsRipple[];
  proximityHint: 'hot' | 'warm' | 'cold' | 'hidden' | null;
  blackoutActive: boolean;
  bloodhoundActive: boolean;
  lastBanner: string;
  winnerId: string | null;
}

export type SsAction =
  | { type: 'MOVE'; r: number; c: number; sprint?: boolean }
  | { type: 'USE_VENT' }
  | { type: 'DROP_DECOY' }
  | { type: 'SMOKE_BOMB' }
  | { type: 'SHADOW_CLOAK' }
  | { type: 'RADAR_PING' }
  | { type: 'LISTEN' }
  | { type: 'WAIT' };

const MAPS: Record<SsMapTheme, string[]> = {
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

function parseMap(theme: SsMapTheme): SsTile[][] {
  return (MAPS[theme] || MAPS.mansion).map((line) =>
    line.split('').map((ch): SsTile => {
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

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `ss_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function checkWinner(state: SsState): SsState {
  const hidersAlive = state.players.filter((p) => p.role === 'hider' && !p.caught);
  const seeker = state.players.find((p) => p.role === 'seeker')!;
  if (hidersAlive.length === 0) {
    return {
      ...state,
      winnerId: seeker.id,
      lastBanner: `🏆 ${seeker.nickname} caught EVERY shadow hider!`,
    };
  }
  if (state.turn > state.config.maxTurns) {
    const topHider = [...hidersAlive].sort((a, b) => b.score - a.score)[0];
    return {
      ...state,
      winnerId: topHider.id,
      lastBanner: `🌅 Dawn! ${topHider.nickname} & surviving hiders escaped!`,
    };
  }
  return state;
}

export function createInitialSsState(
  roomPlayers: RoomPlayer[],
  config: SsConfig = DEFAULT_SS_CONFIG,
  rng: () => number = Math.random
): SsState {
  const safe: SsConfig = {
    theme: config.theme === 'office' || config.theme === 'cyber' ? config.theme : 'mansion',
    maxTurns: config.maxTurns === 12 || config.maxTurns === 20 ? config.maxTurns : 16,
  };
  const grid = parseMap(safe.theme);
  const size = grid.length;
  const open: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] !== 'wall') open.push({ r, c });
    }
  }
  const seekerIdx = Math.floor(rng() * roomPlayers.length);
  const center = { r: Math.floor(size / 2), c: Math.floor(size / 2) };
  const farSpots = [...open]
    .filter((pt) => manhattan(pt.r, pt.c, center.r, center.c) >= 3)
    .sort(() => rng() - 0.5);

  const players: SsPlayerInternal[] = roomPlayers.slice(0, 8).map((rp, i) => {
    const isSeeker = i === seekerIdx;
    const spot = isSeeker ? center : farSpots[i % farSpots.length] || open[0];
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
      cloakLeft: isSeeker ? 0 : 1,
      radarLeft: isSeeker ? 2 : 0,
      listenLeft: isSeeker ? 1 : 0,
      smokedTurns: 0,
      cloakedTurns: 0,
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
    lastBanner: `🔦 ${seeker.nickname} is SEEKER! Hunt with Radar & Listen!`,
    winnerId: null,
    seq: 1,
  };
}

function advanceTurn(state: SsState): SsState {
  const players = state.players;
  let nextIdx = state.currentTurnIndex;
  let nextTurn = state.turn;
  let nextRipples = state.ripples;

  for (let step = 1; step <= players.length; step++) {
    const candidate = (state.currentTurnIndex + step) % players.length;
    if (candidate === 0) {
      nextTurn += 1;
      nextRipples = nextRipples.map((rp) => ({ ...rp, ttl: rp.ttl - 1 })).filter((rp) => rp.ttl > 0);
    }
    if (!players[candidate].caught) {
      nextIdx = candidate;
      break;
    }
  }

  const blackoutActive = nextTurn % 4 === 0;
  const bloodhoundActive = nextTurn >= state.config.maxTurns - 2;
  const nextPlayers = players.map((p, i) =>
    i === nextIdx
      ? {
          ...p,
          smokedTurns: Math.max(0, p.smokedTurns - 1),
          cloakedTurns: Math.max(0, p.cloakedTurns - 1),
        }
      : p
  );
  const nextPl = nextPlayers[nextIdx];
  const seekerStepsLeft = nextPl.role === 'seeker' ? (bloodhoundActive ? 3 : 2) : 1;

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

function findOtherVent(grid: SsTile[][], cur: SsTile): { r: number; c: number } | null {
  const target: SsTile = cur === 'ventA' ? 'ventB' : 'ventA';
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === target) return { r, c };
    }
  }
  return null;
}

export function reduceSs(
  state: SsState,
  action: SsAction,
  senderPlayerId: string
): { state: SsState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished!' };
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn.' };
  const seq = state.seq + 1;

  if (action.type === 'WAIT') {
    return {
      state: advanceTurn({ ...state, seq, lastBanner: `${current.nickname} stayed silent in cover.` }),
      events: [makeEvent(seq, 'WAIT', { actorName: current.nickname })],
    };
  }

  if (action.type === 'DROP_DECOY') {
    if (current.role !== 'hider' || current.decoysLeft <= 0) return { state, error: 'No decoys left!' };
    const decoy: SsDecoy = { id: `dec_${seq}`, ownerId: current.id, r: current.r, c: current.c, triggered: false };
    const players = state.players.map((p) => (p.id === current.id ? { ...p, decoysLeft: p.decoysLeft - 1 } : p));
    const ripples: SsRipple[] = [...state.ripples, { r: current.r, c: current.c, ttl: 2, kind: 'decoy' }];
    return {
      state: { ...state, players, decoys: [...state.decoys, decoy], ripples, lastBanner: '🎭 A Hologram Decoy was deployed!', seq },
      events: [makeEvent(seq, 'DECOY', { actorName: current.nickname })],
    };
  }

  if (action.type === 'SMOKE_BOMB') {
    if (current.role !== 'hider' || current.smokeLeft <= 0) return { state, error: 'No smoke bombs left!' };
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, smokeLeft: p.smokeLeft - 1, smokedTurns: 2, score: p.score + 20 } : p
    );
    return {
      state: advanceTurn({ ...state, players, seq, lastBanner: '💨 POOF! Smoke Bomb jammed the Seeker!' }),
      events: [makeEvent(seq, 'SMOKE', { actorName: current.nickname })],
    };
  }

  if (action.type === 'SHADOW_CLOAK') {
    if (current.role !== 'hider' || current.cloakLeft <= 0) return { state, error: 'No Shadow Cloak left!' };
    const players = state.players.map((p) =>
      p.id === current.id ? { ...p, cloakLeft: p.cloakLeft - 1, cloakedTurns: 2, score: p.score + 25 } : p
    );
    return {
      state: advanceTurn({ ...state, players, seq, lastBanner: '👻 A Hider melted into the shadows!' }),
      events: [makeEvent(seq, 'CLOAK', { actorName: current.nickname })],
    };
  }

  if (action.type === 'RADAR_PING') {
    if (current.role !== 'seeker' || current.radarLeft <= 0) return { state, error: 'No radar pings left!' };
    const hiders = state.players.filter((p) => p.role === 'hider' && !p.caught && p.smokedTurns === 0 && p.cloakedTurns === 0);
    const closest = [...hiders].sort(
      (a, b) => manhattan(a.r, a.c, current.r, current.c) - manhattan(b.r, b.c, current.r, current.c)
    )[0];
    const players = state.players.map((p) => (p.id === current.id ? { ...p, radarLeft: p.radarLeft - 1 } : p));
    const ripples: SsRipple[] = closest ? [...state.ripples, { r: closest.r, c: closest.c, ttl: 2, kind: 'radar' }] : state.ripples;
    return {
      state: {
        ...state,
        players,
        ripples,
        lastBanner: closest ? `📡 RADAR LOCK near (${closest.r + 1}, ${closest.c + 1})!` : '📡 Radar empty — smoke/cloak jammed signal!',
        seq,
      },
      events: [makeEvent(seq, 'RADAR', { actorName: current.nickname })],
    };
  }

  if (action.type === 'LISTEN') {
    if (current.role !== 'seeker' || current.listenLeft <= 0) return { state, error: 'Already used Listen!' };
    const hiders = state.players.filter((p) => p.role === 'hider' && !p.caught && p.smokedTurns === 0);
    const players = state.players.map((p) => (p.id === current.id ? { ...p, listenLeft: p.listenLeft - 1 } : p));
    const newRipples: SsRipple[] = hiders.map((h) => ({ r: h.r, c: h.c, ttl: 1, kind: 'noise' }));
    return {
      state: {
        ...state,
        players,
        ripples: [...state.ripples, ...newRipples],
        lastBanner: newRipples.length > 0 ? `👂 Heard ${newRipples.length} faint breathing echo(es)!` : '👂 Dead silence... nobody audible!',
        seq,
      },
      events: [makeEvent(seq, 'LISTEN', { actorName: current.nickname })],
    };
  }

  if (action.type === 'USE_VENT') {
    if (current.role !== 'hider') return { state, error: 'Only hiders fit in vents!' };
    const tile = state.grid[current.r][current.c];
    if (tile !== 'ventA' && tile !== 'ventB') return { state, error: 'Stand on a Vent (🌀) to warp!' };
    const dest = findOtherVent(state.grid, tile);
    if (!dest) return { state, error: 'Paired vent not found.' };
    const players = state.players.map((p) => (p.id === current.id ? { ...p, r: dest.r, c: dest.c, score: p.score + 15 } : p));
    const ripples: SsRipple[] = [...state.ripples, { r: dest.r, c: dest.c, ttl: 2, kind: 'noise' }];
    return {
      state: advanceTurn({ ...state, players, ripples, seq, lastBanner: '🌀 CLANG! Someone warped through a vent!' }),
      events: [makeEvent(seq, 'VENT', { actorName: current.nickname })],
    };
  }

  if (action.type === 'MOVE') {
    const { r, c, sprint } = action;
    if (r < 0 || c < 0 || r >= state.size || c >= state.size) return { state, error: 'Out of bounds.' };
    if (state.grid[r][c] === 'wall') return { state, error: 'Blocked by a wall!' };
    const dist = manhattan(current.r, current.c, r, c);
    const maxDist = current.role === 'hider' && sprint ? 2 : 1;
    if (dist < 1 || dist > maxDist) return { state, error: maxDist === 2 ? 'Sprint moves up to 2 tiles.' : 'Move 1 adjacent tile.' };

    let players = state.players.map((p) => (p.id === current.id ? { ...p, r, c } : p));
    let decoys = state.decoys;
    let ripples = state.ripples;
    let banner = '';
    const events: GameEvent[] = [];

    if (current.role === 'hider' && sprint && dist === 2) {
      ripples = [...ripples, { r, c, ttl: 2, kind: 'noise' }];
      banner = '🌊 Sprinting footsteps echoed across the floor!';
    }

    if (current.role === 'seeker') {
      const decoyHit = decoys.find((d) => !d.triggered && d.r === r && d.c === c);
      if (decoyHit) {
        decoys = decoys.map((d) => (d.id === decoyHit.id ? { ...d, triggered: true } : d));
        players = players.map((p) => (p.id === decoyHit.ownerId ? { ...p, score: p.score + 50 } : p));
        banner = `🎭 BAMBOOZLED! ${current.nickname} hit a Hologram Decoy!`;
        events.push(makeEvent(seq, 'DECOY_HIT', { actorName: current.nickname }));
      }
      const caughtHere = players.filter(
        (p) => p.role === 'hider' && !p.caught && p.cloakedTurns === 0 && p.r === r && p.c === c
      );
      if (caughtHere.length > 0) {
        const caughtIds = new Set(caughtHere.map((x) => x.id));
        players = players.map((p) => {
          if (caughtIds.has(p.id)) return { ...p, caught: true };
          if (p.id === current.id) return { ...p, score: p.score + 100 * caughtHere.length };
          return p;
        });
        const names = caughtHere.map((x) => x.nickname).join(', ');
        banner = `🚨 CAUGHT! ${current.nickname} grabbed ${names}!`;
        events.push(makeEvent(seq, 'CAUGHT', { actorName: current.nickname, targetName: names }));
      } else if (!banner) {
        banner = `🔦 ${current.nickname} checked (${r + 1}, ${c + 1}) — empty!`;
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
      if (midState.winnerId || stepsLeft > 0) return { state: midState, events };
      return { state: advanceTurn(midState), events };
    }

    players = players.map((p) => (p.id === current.id ? { ...p, score: p.score + 5 } : p));
    return {
      state: advanceTurn({ ...state, players, decoys, ripples, lastBanner: banner || '🤫 A shadow moved silently...', seq }),
      events,
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectSsForPlayer(state: SsState, playerId: string): SsPublicView {
  const me = state.players.find((p) => p.id === playerId) ?? state.players[0];
  const isSeeker = me?.role === 'seeker';
  let proximityHint: SsPublicView['proximityHint'] = null;

  if (isSeeker && me) {
    const detectable = state.players.filter(
      (p) => p.role === 'hider' && !p.caught && p.smokedTurns === 0 && p.cloakedTurns === 0
    );
    if (detectable.length === 0) proximityHint = 'hidden';
    else {
      const minD = Math.min(...detectable.map((h) => manhattan(me.r, me.c, h.r, h.c)));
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
        (me !== undefined && manhattan(me.r, me.c, p.r, p.c) <= 1 && p.smokedTurns === 0 && p.cloakedTurns === 0);
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        role: p.role,
        r: canSee ? p.r : null,
        c: canSee ? p.c : null,
        caught: p.caught,
        smoked: p.smokedTurns > 0,
        cloaked: p.cloakedTurns > 0,
        score: p.score,
        decoysLeft: p.decoysLeft,
        smokeLeft: p.smokeLeft,
        cloakLeft: p.cloakLeft,
        radarLeft: p.radarLeft,
        listenLeft: p.listenLeft,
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

export function getSsBotMove(state: SsState, botId: string): SsAction | null {
  if (state.winnerId) return null;
  const bot = state.players[state.currentTurnIndex];
  if (!bot || bot.id !== botId || bot.caught) return null;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const validMoves = dirs
    .map(([dr, dc]) => ({ r: bot.r + dr, c: bot.c + dc }))
    .filter((pt) => pt.r >= 0 && pt.c >= 0 && pt.r < state.size && pt.c < state.size && state.grid[pt.r][pt.c] !== 'wall');

  if (bot.role === 'seeker') {
    if (bot.radarLeft > 0 && state.ripples.length === 0 && Math.random() < 0.4) return { type: 'RADAR_PING' };
    if (bot.listenLeft > 0 && state.ripples.length === 0 && Math.random() < 0.3) return { type: 'LISTEN' };
    const targetRipple = state.ripples[state.ripples.length - 1];
    if (targetRipple && validMoves.length > 0) {
      validMoves.sort((a, b) => manhattan(a.r, a.c, targetRipple.r, targetRipple.c) - manhattan(b.r, b.c, targetRipple.r, targetRipple.c));
      return { type: 'MOVE', r: validMoves[0].r, c: validMoves[0].c };
    }
    const pick = validMoves[Math.floor(Math.random() * validMoves.length)];
    return pick ? { type: 'MOVE', r: pick.r, c: pick.c } : { type: 'WAIT' };
  }

  const seeker = state.players.find((p) => p.role === 'seeker')!;
  const dist = manhattan(bot.r, bot.c, seeker.r, seeker.c);
  if (dist <= 1 && bot.cloakLeft > 0) return { type: 'SHADOW_CLOAK' };
  if (dist <= 2 && bot.smokeLeft > 0) return { type: 'SMOKE_BOMB' };
  if (dist <= 2 && bot.decoysLeft > 0) return { type: 'DROP_DECOY' };
  const tile = state.grid[bot.r][bot.c];
  if (dist <= 2 && (tile === 'ventA' || tile === 'ventB')) return { type: 'USE_VENT' };
  if (validMoves.length > 0) {
    validMoves.sort((a, b) => manhattan(b.r, b.c, seeker.r, seeker.c) - manhattan(a.r, a.c, seeker.r, seeker.c));
    return { type: 'MOVE', r: validMoves[0].r, c: validMoves[0].c };
  }
  return { type: 'WAIT' };
}

export function formatSsLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    if (e.type === 'CAUGHT') return { id: e.id, text: `🚨 ${p.actorName} caught ${p.targetName}!`, tone: 'danger', timestamp: e.timestamp };
    if (e.type === 'DECOY_HIT') return { id: e.id, text: `🎭 ${p.actorName} hit a Decoy!`, tone: 'warning', timestamp: e.timestamp };
    if (e.type === 'SMOKE') return { id: e.id, text: '💨 Smoke Bomb deployed!', tone: 'info', timestamp: e.timestamp };
    if (e.type === 'CLOAK') return { id: e.id, text: '👻 Shadow Cloak activated!', tone: 'info', timestamp: e.timestamp };
    if (e.type === 'LISTEN') return { id: e.id, text: '👂 Seeker listened for echoes!', tone: 'warning', timestamp: e.timestamp };
    if (e.type === 'RADAR') return { id: e.id, text: '📡 Radar Ping fired!', tone: 'warning', timestamp: e.timestamp };
    return { id: e.id, text: `${p.actorName ?? 'Player'} moved`, tone: 'neutral', timestamp: e.timestamp };
  });
}

