import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export interface LdPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  dice: number[]; // values 1..6 (1s are WILD!)
}

export interface LdBid {
  playerId: string;
  quantity: number;
  face: 2 | 3 | 4 | 5 | 6;
}

export interface LdConfig {
  startingDice: 3 | 5 | 6;
  wildOnes: boolean;
}

export const DEFAULT_LD_CONFIG: LdConfig = {
  startingDice: 5,
  wildOnes: true,
};

export interface LdState {
  config?: LdConfig;
  phase: 'bidding' | 'reveal' | 'finished';
  round: number;
  players: LdPlayerInternal[];
  currentTurnIndex: number;
  currentBid: LdBid | null;
  lastReveal: {
    challengerId: string;
    bidderId: string;
    bid: LdBid;
    totalMatches: number;
    loserId: string;
    allDice: Record<string, number[]>;
  } | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface LdPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  diceCount: number;
}

export interface LdPublicView {
  phase: LdState['phase'];
  round: number;
  players: LdPublicPlayer[];
  myDice: number[];
  totalDice: number;
  currentTurnPlayerId: string | null;
  currentBid: LdBid | null;
  lastReveal: LdState['lastReveal'];
  lastBanner: string;
  winnerId: string | null;
}

export type LdAction =
  | { type: 'BID'; quantity: number; face: 2 | 3 | 4 | 5 | 6 }
  | { type: 'LIAR' }
  | { type: 'NEXT_ROUND' };

function rollDice(count: number, rng: () => number): number[] {
  return Array.from({ length: count }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => a - b);
}

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `ld_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function nextAliveIdx(players: LdPlayerInternal[], from: number): number {
  for (let s = 1; s <= players.length; s++) {
    const i = (from + s) % players.length;
    if (players[i].dice.length > 0) return i;
  }
  return from;
}

export function createInitialLdState(
  roomPlayers: RoomPlayer[],
  rngOrConfig: (() => number) | Partial<LdConfig> = DEFAULT_LD_CONFIG,
  maybeRng?: () => number
): LdState {
  const rng = typeof rngOrConfig === 'function' ? rngOrConfig : maybeRng ?? Math.random;
  const raw = typeof rngOrConfig === 'object' ? rngOrConfig : undefined;
  const config: LdConfig = {
    startingDice: raw?.startingDice === 3 || raw?.startingDice === 6 ? raw.startingDice : 5,
    wildOnes: raw?.wildOnes !== false,
  };
  const players: LdPlayerInternal[] = roomPlayers.slice(0, 6).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    dice: rollDice(config.startingDice, rng),
  }));
  return {
    config,
    phase: 'bidding',
    round: 1,
    players,
    currentTurnIndex: 0,
    currentBid: null,
    lastReveal: null,
    lastBanner: `Round 1: 1s are WILD! ${players[0]?.nickname ?? 'Player'}, place the opening bid!`,
    winnerId: null,
    seq: 1,
  };
}

function isHigherBid(prev: LdBid | null, qty: number, face: number): boolean {
  if (!prev) return qty >= 1 && face >= 2 && face <= 6;
  return qty > prev.quantity || (qty === prev.quantity && face > prev.face);
}

export function reduceLd(
  state: LdState,
  action: LdAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: LdState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Game over!' };
  const seq = state.seq + 1;

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'reveal') return { state, error: 'Not between rounds.' };
    const players = state.players.map((p) => ({
      ...p,
      dice: p.dice.length > 0 ? rollDice(p.dice.length, rng) : [],
    }));
    const loserId = state.lastReveal?.loserId;
    let startIdx = players.findIndex((p) => p.id === loserId && p.dice.length > 0);
    if (startIdx === -1) startIdx = nextAliveIdx(players, state.currentTurnIndex);
    return {
      state: {
        ...state,
        phase: 'bidding',
        round: state.round + 1,
        players,
        currentTurnIndex: startIdx,
        currentBid: null,
        lastReveal: null,
        lastBanner: `Round ${state.round + 1}: Dice re-rolled! 1s are WILD. ${players[startIdx].nickname} starts!`,
        seq,
      },
    };
  }

  if (state.phase !== 'bidding') return { state, error: 'Waiting for next round.' };
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn.' };

  if (action.type === 'BID') {
    const totalDice = state.players.reduce((s, p) => s + p.dice.length, 0);
    if (action.quantity < 1 || action.quantity > totalDice) {
      return { state, error: `Quantity must be between 1 and ${totalDice}.` };
    }
    if (!isHigherBid(state.currentBid, action.quantity, action.face)) {
      return { state, error: 'Bid must raise either the quantity or face value!' };
    }
    const nextIdx = nextAliveIdx(state.players, state.currentTurnIndex);
    return {
      state: {
        ...state,
        currentBid: { playerId: current.id, quantity: action.quantity, face: action.face },
        currentTurnIndex: nextIdx,
        lastBanner: `🎲 ${current.nickname} bid ${action.quantity}× [${action.face}]s!`,
        seq,
      },
      events: [makeEvent(seq, 'BID', { actorName: current.nickname, actorColor: current.color, qty: action.quantity, face: action.face })],
    };
  }

  if (action.type === 'LIAR') {
    if (!state.currentBid) return { state, error: 'No bid to challenge yet!' };
    const bid = state.currentBid;
    const allDice: Record<string, number[]> = {};
    let totalMatches = 0;
    const wildOnes = state.config?.wildOnes !== false;
    for (const p of state.players) {
      allDice[p.id] = p.dice;
      totalMatches += p.dice.filter((d) => d === bid.face || (wildOnes && d === 1)).length;
    }
    const bidSucceeded = totalMatches >= bid.quantity;
    const loserId = bidSucceeded ? current.id : bid.playerId;
    const loser = state.players.find((p) => p.id === loserId)!;
    const players = state.players.map((p) =>
      p.id === loserId ? { ...p, dice: p.dice.slice(0, -1) } : p
    );
    const alive = players.filter((p) => p.dice.length > 0);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    return {
      state: {
        ...state,
        players,
        phase: winnerId ? 'finished' : 'reveal',
        winnerId,
        lastReveal: {
          challengerId: current.id,
          bidderId: bid.playerId,
          bid,
          totalMatches,
          loserId,
          allDice,
        },
        lastBanner: winnerId
          ? `🏆 ${alive[0].nickname} wins Liar's Dice!`
          : bidSucceeded
            ? `✅ ${totalMatches} matching [${bid.face}]s (with 1s wild)! ${loser.nickname} loses 1 die!`
            : `🚨 LIAR CAUGHT! Only ${totalMatches} matching [${bid.face}]s — ${loser.nickname} loses 1 die!`,
        seq,
      },
      events: [makeEvent(seq, 'LIAR', { actorName: current.nickname, loserName: loser.nickname, totalMatches })],
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectLdForPlayer(state: LdState, playerId: string): LdPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    round: state.round,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      diceCount: p.dice.length,
    })),
    myDice: me ? me.dice : [],
    totalDice: state.players.reduce((s, p) => s + p.dice.length, 0),
    currentTurnPlayerId: state.phase === 'bidding' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    currentBid: state.currentBid,
    lastReveal: state.phase === 'reveal' || state.phase === 'finished' ? state.lastReveal : null,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getLdBotMove(state: LdState, botId: string): LdAction | null {
  if (state.phase !== 'bidding') return null;
  const bot = state.players[state.currentTurnIndex];
  if (!bot || bot.id !== botId) return null;

  const totalDice = state.players.reduce((s, p) => s + p.dice.length, 0);
  if (state.currentBid) {
    const myMatches = bot.dice.filter((d) => d === state.currentBid!.face || d === 1).length;
    const expected = myMatches + (totalDice - bot.dice.length) / 3;
    if (state.currentBid.quantity > expected + 1.1 || state.currentBid.quantity >= totalDice) {
      return { type: 'LIAR' };
    }
    if (state.currentBid.face < 6 && Math.random() < 0.55) {
      return {
        type: 'BID',
        quantity: state.currentBid.quantity,
        face: (state.currentBid.face + 1) as 2 | 3 | 4 | 5 | 6,
      };
    }
    return {
      type: 'BID',
      quantity: Math.min(totalDice, state.currentBid.quantity + 1),
      face: state.currentBid.face,
    };
  }
  const counts = [2, 3, 4, 5, 6].map((f) => ({
    f: f as 2 | 3 | 4 | 5 | 6,
    c: bot.dice.filter((d) => d === f || d === 1).length,
  }));
  counts.sort((a, b) => b.c - a.c);
  return { type: 'BID', quantity: Math.max(1, counts[0].c), face: counts[0].f };
}

export function formatLdLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    if (e.type === 'LIAR') {
      return { id: e.id, text: `🚨 ${p.actorName} called LIAR! (${p.totalMatches} matched; ${p.loserName} −1 die)`, tone: 'danger', timestamp: e.timestamp };
    }
    return { id: e.id, text: `🎲 ${p.actorName} bid ${p.qty}× [${p.face}]s`, tone: 'info', timestamp: e.timestamp };
  });
}

