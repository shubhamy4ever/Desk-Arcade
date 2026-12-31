import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type DiscKind = 'rose' | 'skull';

export interface PlacedDisc {
  id: string;
  kind: DiscKind;
  revealed: boolean;
}

export interface SkullPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: DiscKind[]; // unplaced discs remaining this round
  stack: PlacedDisc[]; // face-down / flipped discs placed on mat
  points: number; // 2 points to win
  isAlive: boolean;
}

export type SkullPhase = 'place-first' | 'place-or-bid' | 'bidding' | 'flipping' | 'round-over' | 'finished';

export interface SkullConfig {
  pointsToWin: 2 | 3;
}

export const DEFAULT_SKULL_CONFIG: SkullConfig = { pointsToWin: 2 };

export interface SkullState {
  config?: SkullConfig;
  phase: SkullPhase;
  round: number;
  players: SkullPlayerInternal[];
  currentTurnIndex: number;
  highestBid: number;
  highestBidderId: string | null;
  passedIds: string[];
  flippedRoses: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface SkullPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  handCount: number;
  stackCount: number;
  revealedDiscs: Array<{ id: string; kind: DiscKind }>;
  totalDiscs: number;
  points: number;
  isAlive: boolean;
  hasPassed: boolean;
}

export interface SkullPublicView {
  phase: SkullPhase;
  round: number;
  players: SkullPublicPlayer[];
  myHand: DiscKind[];
  myStack: PlacedDisc[];
  currentTurnPlayerId: string | null;
  highestBid: number;
  highestBidderId: string | null;
  totalPlaced: number;
  flippedRoses: number;
  lastBanner: string;
  winnerId: string | null;
}

export type SkullAction =
  | { type: 'PLACE_DISC'; kind: DiscKind }
  | { type: 'BID'; amount: number }
  | { type: 'PASS_BID' }
  | { type: 'FLIP_PLAYER'; targetPlayerId: string }
  | { type: 'NEXT_ROUND' };

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `sk_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function totalPlacedDiscs(players: SkullPlayerInternal[]): number {
  return players.reduce((sum, p) => sum + (p.isAlive ? p.stack.length : 0), 0);
}

function nextAliveIdx(players: SkullPlayerInternal[], from: number): number {
  for (let s = 1; s <= players.length; s++) {
    const i = (from + s) % players.length;
    if (players[i].isAlive) return i;
  }
  return from;
}

function nextActiveBidderIdx(players: SkullPlayerInternal[], passedIds: string[], from: number): number {
  const passed = new Set(passedIds);
  for (let s = 1; s <= players.length; s++) {
    const i = (from + s) % players.length;
    if (players[i].isAlive && !passed.has(players[i].id)) return i;
  }
  return from;
}

function checkWinner(state: SkullState): SkullState {
  const goal = state.config?.pointsToWin ?? 2;
  const scored = state.players.find((p) => p.points >= goal);
  if (scored) {
    return {
      ...state,
      phase: 'finished',
      winnerId: scored.id,
      lastBanner: `🏆 ${scored.nickname} won ${goal} rounds and claims the Skull & Roses crown!`,
    };
  }
  const alive = state.players.filter((p) => p.isAlive);
  if (alive.length <= 1) {
    const w = alive[0];
    return {
      ...state,
      phase: 'finished',
      winnerId: w?.id ?? null,
      lastBanner: w ? `🏆 ${w.nickname} is the last player standing!` : 'Match over!',
    };
  }
  return state;
}

export function createInitialSkullState(
  roomPlayers: RoomPlayer[],
  config: Partial<SkullConfig> = DEFAULT_SKULL_CONFIG
): SkullState {
  const safe: SkullConfig = { pointsToWin: config?.pointsToWin === 3 ? 3 : 2 };
  const players: SkullPlayerInternal[] = roomPlayers.slice(0, 6).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    hand: ['rose', 'rose', 'rose', 'skull'],
    stack: [],
    points: 0,
    isAlive: true,
  }));

  return {
    config: safe,
    phase: 'place-first',
    round: 1,
    players,
    currentTurnIndex: 0,
    highestBid: 0,
    highestBidderId: null,
    passedIds: [],
    flippedRoses: 0,
    lastBanner: 'Round 1: Everyone place 1 coaster face-down!',
    winnerId: null,
    seq: 1,
  };
}

function resetForNextRound(state: SkullState, startPlayerId?: string): SkullState {
  const players = state.players.map((p) => {
    if (!p.isAlive) return { ...p, stack: [], hand: [] };
    const allDiscs = [...p.hand, ...p.stack.map((d) => d.kind)];
    return {
      ...p,
      hand: allDiscs,
      stack: [],
    };
  });
  let startIdx = startPlayerId
    ? players.findIndex((p) => p.id === startPlayerId && p.isAlive)
    : state.currentTurnIndex;
  if (startIdx < 0 || !players[startIdx]?.isAlive) {
    startIdx = nextAliveIdx(players, 0);
  }
  return {
    ...state,
    phase: 'place-first',
    round: state.round + 1,
    players,
    currentTurnIndex: startIdx,
    highestBid: 0,
    highestBidderId: null,
    passedIds: [],
    flippedRoses: 0,
    lastBanner: `Round ${state.round + 1}: Place 1 coaster face-down!`,
    seq: state.seq + 1,
  };
}

export function reduceSkull(
  state: SkullState,
  action: SkullAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: SkullState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') {
    return { state, error: 'Match is already finished.' };
  }

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'round-over') return { state, error: 'Round is still active.' };
    return { state: resetForNextRound(state, state.highestBidderId ?? undefined) };
  }

  const current = state.players[state.currentTurnIndex];

  if (action.type === 'PLACE_DISC') {
    if (state.phase !== 'place-first' && state.phase !== 'place-or-bid') {
      return { state, error: 'Cannot place a disc right now.' };
    }
    const target =
      state.phase === 'place-first'
        ? state.players.find((p) => p.id === senderPlayerId)
        : current;
    if (!target || !target.isAlive) return { state, error: 'Not a valid player.' };
    if (state.phase === 'place-or-bid' && target.id !== senderPlayerId) {
      return { state, error: 'Wait for your turn.' };
    }
    if (state.phase === 'place-first' && target.stack.length > 0) {
      return { state, error: 'You already placed your opening coaster.' };
    }
    const discIdx = target.hand.indexOf(action.kind);
    if (discIdx === -1) return { state, error: `You have no ${action.kind} left in hand.` };

    const seq = state.seq + 1;
    const nextPlayers = state.players.map((p) => {
      if (p.id !== target.id) return p;
      const nextHand = [...p.hand];
      nextHand.splice(discIdx, 1);
      return {
        ...p,
        hand: nextHand,
        stack: [...p.stack, { id: `d_${seq}_${p.id}_${p.stack.length}`, kind: action.kind, revealed: false }],
      };
    });

    if (state.phase === 'place-first') {
      const everyonePlaced = nextPlayers.every((p) => !p.isAlive || p.stack.length >= 1);
      return {
        state: {
          ...state,
          players: nextPlayers,
          phase: everyonePlaced ? 'place-or-bid' : 'place-first',
          lastBanner: everyonePlaced
            ? `${nextPlayers[state.currentTurnIndex].nickname}: Place a coaster or start bidding!`
            : `${target.nickname} placed a coaster (${nextPlayers.filter((p) => p.isAlive && p.stack.length > 0).length}/${nextPlayers.filter((p) => p.isAlive).length} ready)`,
          seq,
        },
        events: [makeEvent(seq, 'PLACED', { actorName: target.nickname, actorColor: target.color })],
      };
    }

    const nextIdx = nextAliveIdx(nextPlayers, state.currentTurnIndex);
    return {
      state: {
        ...state,
        players: nextPlayers,
        currentTurnIndex: nextIdx,
        lastBanner: `${target.nickname} placed another coaster. ${nextPlayers[nextIdx].nickname}'s turn!`,
        seq,
      },
      events: [makeEvent(seq, 'PLACED', { actorName: target.nickname, actorColor: target.color })],
    };
  }

  if (action.type === 'BID') {
    if (state.phase !== 'place-or-bid' && state.phase !== 'bidding') {
      return { state, error: 'Bidding is not open right now.' };
    }
    if (!current || current.id !== senderPlayerId) {
      return { state, error: 'Wait for your turn.' };
    }
    const maxBid = totalPlacedDiscs(state.players);
    if (action.amount < 1 || action.amount > maxBid || action.amount <= state.highestBid) {
      return { state, error: `Bid must be between ${state.highestBid + 1} and ${maxBid}.` };
    }
    const seq = state.seq + 1;
    const isMax = action.amount === maxBid;
    const aliveIds = state.players.filter((p) => p.isAlive).map((p) => p.id);
    if (isMax || aliveIds.length <= 1) {
      return {
        state: {
          ...state,
          phase: 'flipping',
          highestBid: action.amount,
          highestBidderId: current.id,
          passedIds: aliveIds.filter((id) => id !== current.id),
          flippedRoses: 0,
          lastBanner: `🔥 ${current.nickname} bid MAX (${action.amount})! Flip your own discs first!`,
          seq,
        },
        events: [makeEvent(seq, 'BID', { actorName: current.nickname, actorColor: current.color, amount: action.amount })],
      };
    }
    const nextIdx = nextActiveBidderIdx(state.players, state.passedIds, state.currentTurnIndex);
    return {
      state: {
        ...state,
        phase: 'bidding',
        currentTurnIndex: nextIdx,
        highestBid: action.amount,
        highestBidderId: current.id,
        lastBanner: `🎯 ${current.nickname} bid ${action.amount} Roses! ${state.players[nextIdx].nickname}: Raise or Pass.`,
        seq,
      },
      events: [makeEvent(seq, 'BID', { actorName: current.nickname, actorColor: current.color, amount: action.amount })],
    };
  }

  if (action.type === 'PASS_BID') {
    if (state.phase !== 'bidding') return { state, error: 'No active bid to pass.' };
    if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn.' };
    const passed = Array.from(new Set([...state.passedIds, current.id]));
    const activeBidders = state.players.filter((p) => p.isAlive && !passed.includes(p.id));
    const seq = state.seq + 1;

    if (activeBidders.length === 1) {
      const challenger = activeBidders[0];
      const challIdx = state.players.findIndex((p) => p.id === challenger.id);
      return {
        state: {
          ...state,
          phase: 'flipping',
          passedIds: passed,
          highestBidderId: challenger.id,
          currentTurnIndex: challIdx,
          flippedRoses: 0,
          lastBanner: `🌹 ${challenger.nickname} must flip ${state.highestBid} Roses! Flip your own stack first.`,
          seq,
        },
        events: [makeEvent(seq, 'CHALLENGE', { actorName: challenger.nickname, actorColor: challenger.color, amount: state.highestBid })],
      };
    }

    const nextIdx = nextActiveBidderIdx(state.players, passed, state.currentTurnIndex);
    return {
      state: {
        ...state,
        passedIds: passed,
        currentTurnIndex: nextIdx,
        lastBanner: `${current.nickname} passed. ${state.players[nextIdx].nickname}'s turn!`,
        seq,
      },
    };
  }

  if (action.type === 'FLIP_PLAYER') {
    if (state.phase !== 'flipping' || state.highestBidderId !== senderPlayerId) {
      return { state, error: 'Not your turn to flip.' };
    }
    const challenger = state.players.find((p) => p.id === senderPlayerId)!;
    const challengerHasUnrevealed = challenger.stack.some((d) => !d.revealed);
    if (challengerHasUnrevealed && action.targetPlayerId !== challenger.id) {
      return { state, error: 'You must flip all of your own discs first!' };
    }
    const target = state.players.find((p) => p.id === action.targetPlayerId && p.isAlive);
    if (!target) return { state, error: 'Invalid player.' };

    // Flip top-most unrevealed disc
    const flipIdx = [...target.stack].map((d, i) => ({ d, i })).reverse().find((x) => !x.d.revealed)?.i;
    if (flipIdx === undefined) return { state, error: `${target.nickname} has no unrevealed discs left.` };

    const disc = target.stack[flipIdx];
    const seq = state.seq + 1;
    const nextPlayers = state.players.map((p) => {
      if (p.id !== target.id) return p;
      const nextStack = [...p.stack];
      nextStack[flipIdx] = { ...nextStack[flipIdx], revealed: true };
      return { ...p, stack: nextStack };
    });

    if (disc.kind === 'skull') {
      // Challenger loses 1 random disc permanently!
      const allOwned = [...challenger.hand, ...challenger.stack.map((d) => d.kind)];
      const removeIdx = Math.floor(rng() * allOwned.length);
      allOwned.splice(removeIdx, 1);

      const punishedPlayers = nextPlayers.map((p) => {
        if (p.id !== challenger.id) return p;
        return {
          ...p,
          hand: allOwned,
          stack: [],
          isAlive: allOwned.length > 0,
        };
      });
      const updated = checkWinner({
        ...state,
        players: punishedPlayers,
        phase: 'round-over',
        lastBanner:
          allOwned.length > 0
            ? `💀 SKULL! ${challenger.nickname} hit ${target.id === challenger.id ? 'their own' : `${target.nickname}'s`} Skull and lost 1 disc!`
            : `💀 SKULL! ${challenger.nickname} lost their last disc and is ELIMINATED!`,
        seq,
      });
      return {
        state: updated,
        events: [makeEvent(seq, 'SKULL_HIT', { actorName: challenger.nickname, actorColor: challenger.color, targetName: target.nickname })],
      };
    }

    // Rose!
    const nextRoses = state.flippedRoses + 1;
    if (nextRoses >= state.highestBid) {
      const scoredPlayers = nextPlayers.map((p) =>
        p.id === challenger.id ? { ...p, points: p.points + 1 } : p
      );
      const updated = checkWinner({
        ...state,
        players: scoredPlayers,
        flippedRoses: nextRoses,
        phase: 'round-over',
        lastBanner: `🌹 ${challenger.nickname} flipped ${nextRoses} Roses and scores +1 point!`,
        seq,
      });
      return {
        state: updated,
        events: [makeEvent(seq, 'ROUND_WON', { actorName: challenger.nickname, actorColor: challenger.color })],
      };
    }

    return {
      state: {
        ...state,
        players: nextPlayers,
        flippedRoses: nextRoses,
        lastBanner: `🌹 Safe! (${nextRoses}/${state.highestBid} Roses flipped)`,
        seq,
      },
      events: [makeEvent(seq, 'ROSE_FLIPPED', { actorName: challenger.nickname, targetName: target.nickname, count: nextRoses, goal: state.highestBid })],
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectSkullForPlayer(state: SkullState, playerId: string): SkullPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    round: state.round,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      handCount: p.hand.length,
      stackCount: p.stack.length,
      revealedDiscs: p.stack.filter((d) => d.revealed).map((d) => ({ id: d.id, kind: d.kind })),
      totalDiscs: p.hand.length + p.stack.length,
      points: p.points,
      isAlive: p.isAlive,
      hasPassed: state.passedIds.includes(p.id),
    })),
    myHand: me ? me.hand : [],
    myStack: me ? me.stack : [],
    currentTurnPlayerId:
      state.phase === 'flipping'
        ? state.highestBidderId
        : state.phase === 'place-first'
          ? state.players.find((p) => p.isAlive && p.stack.length === 0)?.id ?? null
          : state.phase === 'finished' || state.phase === 'round-over'
            ? null
            : state.players[state.currentTurnIndex]?.id ?? null,
    highestBid: state.highestBid,
    highestBidderId: state.highestBidderId,
    totalPlaced: totalPlacedDiscs(state.players),
    flippedRoses: state.flippedRoses,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getSkullCurrentTurnPlayerId(state: SkullState): string | null {
  if (state.phase === 'finished' || state.phase === 'round-over') return null;
  if (state.phase === 'place-first') {
    return state.players.find((p) => p.isAlive && p.stack.length === 0)?.id ?? null;
  }
  if (state.phase === 'flipping') return state.highestBidderId;
  return state.players[state.currentTurnIndex]?.id ?? null;
}

export function getSkullBotMove(state: SkullState, botId: string): SkullAction | null {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.isAlive) return null;

  if (state.phase === 'place-first' && bot.stack.length === 0) {
    const kind: DiscKind = bot.hand.includes('rose') && Math.random() < 0.72
      ? 'rose'
      : bot.hand.includes('skull')
        ? 'skull'
        : bot.hand[0];
    return kind ? { type: 'PLACE_DISC', kind } : null;
  }

  if (state.phase === 'place-or-bid' && state.players[state.currentTurnIndex]?.id === botId) {
    const maxBid = totalPlacedDiscs(state.players);
    if (bot.hand.length > 0 && Math.random() < 0.5) {
      const kind: DiscKind = bot.hand.includes('rose') && Math.random() < 0.7 ? 'rose' : bot.hand[0];
      return { type: 'PLACE_DISC', kind };
    }
    const bid = Math.min(maxBid, Math.max(1, Math.floor(maxBid * 0.45)));
    return { type: 'BID', amount: bid };
  }

  if (state.phase === 'bidding' && state.players[state.currentTurnIndex]?.id === botId) {
    const maxBid = totalPlacedDiscs(state.players);
    if (state.highestBid < Math.min(maxBid, 3) && Math.random() < 0.55) {
      return { type: 'BID', amount: state.highestBid + 1 };
    }
    return { type: 'PASS_BID' };
  }

  if (state.phase === 'flipping' && state.highestBidderId === botId) {
    if (bot.stack.some((d) => !d.revealed)) {
      return { type: 'FLIP_PLAYER', targetPlayerId: botId };
    }
    const others = state.players.filter(
      (p) => p.isAlive && p.id !== botId && p.stack.some((d) => !d.revealed)
    );
    if (others.length === 0) return null;
    const pick = others[Math.floor(Math.random() * others.length)];
    return { type: 'FLIP_PLAYER', targetPlayerId: pick.id };
  }

  return null;
}

export function formatSkullLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    const actorColor = p.actorColor as string | undefined;
    switch (e.type) {
      case 'SKULL_HIT':
        return { id: e.id, text: `💀 ${actor} hit ${p.targetName}'s Skull!`, tone: 'danger', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'ROUND_WON':
        return { id: e.id, text: `🌹 ${actor} won the round (+1 pt)!`, tone: 'success', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'BID':
        return { id: e.id, text: `🎯 ${actor} bid ${p.amount} Roses`, tone: 'info', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'PLACED':
        return { id: e.id, text: `${actor} placed a coaster face-down`, tone: 'neutral', actorName: actor, actorColor, timestamp: e.timestamp };
      default:
        return { id: e.id, text: `${actor ?? 'Player'}: ${e.type}`, tone: 'neutral', actorName: actor, actorColor, timestamp: e.timestamp };
    }
  });
}

