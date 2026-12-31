import {
  RANK_POWER,
  createDeck,
  shuffleCards,
  type Card,
} from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export const BOOT_ANTE = 10;
export const START_CHIPS = 500;

export interface TeenPattiConfig {
  bootAnte: 10 | 20 | 50;
  startingChips: 500 | 1000 | 2000;
  sideShowEnabled: boolean;
  maxChaal: 160 | 320 | 640;
}

export const DEFAULT_TEEN_PATTI_CONFIG: TeenPattiConfig = {
  bootAnte: 10,
  startingChips: 500,
  sideShowEnabled: true,
  maxChaal: 320,
};

export interface TeenPattiSideShow {
  requesterId: string;
  targetId: string;
  cost: number;
}

export interface TeenPattiSideShowReveal {
  pairIds: [string, string];
  winnerId: string;
  loserId: string;
  hands: Record<string, Card[]>;
}

export interface TeenPattiPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  chips: number;
  seen: boolean;
  packed: boolean;
}

export interface TeenPattiState {
  config: TeenPattiConfig;
  players: TeenPattiPlayerInternal[];
  pot: number;
  currentStake: number;
  currentTurnIndex: number;
  pendingSideShow: TeenPattiSideShow | null;
  lastSideShowReveal: TeenPattiSideShowReveal | null;
  lastBanner: string | null;
  revealedIds: string[];
  winnerId: string | null;
  seq: number;
}

export interface TeenPattiPublicView {
  config: TeenPattiConfig;
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    chips: number;
    seen: boolean;
    packed: boolean;
    revealedHand: Card[] | null;
  }>;
  myHand: Card[] | null; // null if still blind
  pot: number;
  currentStake: number;
  currentTurnPlayerId: string | null;
  pendingSideShow: TeenPattiSideShow | null;
  sideShowTargetId: string | null;
  mySideShowReveal: { winnerId: string; loserId: string; hands: Record<string, Card[]> } | null;
  lastBanner: string | null;
  winnerId: string | null;
  canShow: boolean;
  canSideShow: boolean;
  aliveCount: number;
}

export type TeenPattiAction =
  | { type: 'SEE' }
  | { type: 'CHAAL'; raise?: boolean }
  | { type: 'PACK' }
  | { type: 'SHOW' }
  | { type: 'SIDE_SHOW_REQUEST' }
  | { type: 'SIDE_SHOW_RESPOND'; accept: boolean };

/** Evaluate 3-card Teen Patti hand: Trail(6) > PureSeq(5) > Seq(4) > Color(3) > Pair(2) > High(1) */
export function scoreTeenPattiHand(cards: Card[]): number {
  const powers = cards.map((c) => RANK_POWER[c.rank]).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const flush = suits[0] === suits[1] && suits[1] === suits[2];
  const isSeq =
    (powers[0] - 1 === powers[1] && powers[1] - 1 === powers[2]) ||
    (powers[0] === 14 && powers[1] === 3 && powers[2] === 2);
  const tie = powers[0] * 10000 + powers[1] * 100 + powers[2];

  if (powers[0] === powers[1] && powers[1] === powers[2]) return 6_000_000 + tie;
  if (isSeq && flush) return 5_000_000 + tie;
  if (isSeq) return 4_000_000 + tie;
  if (flush) return 3_000_000 + tie;
  if (powers[0] === powers[1] || powers[1] === powers[2]) return 2_000_000 + tie;
  return 1_000_000 + tie;
}

function nextActive(players: TeenPattiPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx + step) % players.length;
    if (!players[idx].packed) return idx;
  }
  return fromIdx;
}

function prevActive(players: TeenPattiPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx - step + players.length) % players.length;
    if (!players[idx].packed) return idx;
  }
  return fromIdx;
}

function getEligibleSideShowTarget(state: TeenPattiState, requesterIdx: number): TeenPattiPlayerInternal | null {
  if (!state.config.sideShowEnabled || state.pendingSideShow || state.winnerId) return null;
  const alive = state.players.filter((p) => !p.packed);
  if (alive.length < 3) return null;
  const requester = state.players[requesterIdx];
  if (!requester || requester.packed || !requester.seen) return null;
  const prevIdx = prevActive(state.players, requesterIdx);
  const prev = state.players[prevIdx];
  if (!prev || prev.id === requester.id || prev.packed || !prev.seen) return null;
  return prev;
}

export function createInitialTeenPattiState(
  roomPlayers: RoomPlayer[],
  configOrRng: TeenPattiConfig | (() => number) = DEFAULT_TEEN_PATTI_CONFIG,
  maybeRng?: () => number
): TeenPattiState {
  const rng = typeof configOrRng === 'function' ? configOrRng : maybeRng ?? Math.random;
  const rawCfg = typeof configOrRng === 'object' ? configOrRng : undefined;
  const config: TeenPattiConfig = {
    bootAnte: rawCfg?.bootAnte === 20 || rawCfg?.bootAnte === 50 ? rawCfg.bootAnte : 10,
    startingChips:
      rawCfg?.startingChips === 1000 || rawCfg?.startingChips === 2000 ? rawCfg.startingChips : 500,
    sideShowEnabled: rawCfg?.sideShowEnabled !== false,
    maxChaal: rawCfg?.maxChaal === 160 || rawCfg?.maxChaal === 640 ? rawCfg.maxChaal : 320,
  };
  const deck = shuffleCards(createDeck(1), rng);
  const players = roomPlayers.slice(0, 6).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: deck.splice(0, 3),
    chips: Math.max(0, config.startingChips - config.bootAnte),
    seen: false,
    packed: false,
  }));
  return {
    config,
    players,
    pot: players.length * config.bootAnte,
    currentStake: config.bootAnte,
    currentTurnIndex: 0,
    pendingSideShow: null,
    lastSideShowReveal: null,
    lastBanner: `Boot ante ${config.bootAnte} virtual chips in pot!`,
    revealedIds: [],
    winnerId: null,
    seq: 0,
  };
}

export function reduceTeenPatti(
  state: TeenPattiState,
  action: TeenPattiAction,
  senderPlayerId: string
): { state: TeenPattiState; error?: string } {
  if (state.winnerId) return { state, error: 'Hand finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };

  if (action.type === 'SEE') {
    if (state.players[pIdx].packed) return { state, error: 'Already packed.' };
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, seen: true } : p));
    return {
      state: {
        ...state,
        players,
        lastBanner: `${state.players[pIdx].nickname} looked at their cards (Seen).`,
        seq: state.seq + 1,
      },
    };
  }

  // Handle Side-Show response from the challenged previous Seen player
  if (action.type === 'SIDE_SHOW_RESPOND') {
    const pending = state.pendingSideShow;
    if (!pending) return { state, error: 'No Side-Show pending.' };
    if (pending.targetId !== senderPlayerId) {
      return { state, error: 'Waiting for the challenged player to respond.' };
    }
    const requester = state.players.find((p) => p.id === pending.requesterId)!;
    const target = state.players.find((p) => p.id === pending.targetId)!;
    if (!action.accept) {
      return {
        state: {
          ...state,
          pendingSideShow: null,
          lastBanner: `🙅 ${target.nickname} declined Side-Show! ${requester.nickname} plays on.`,
          seq: state.seq + 1,
        },
      };
    }

    const reqScore = scoreTeenPattiHand(requester.hand);
    const tgtScore = scoreTeenPattiHand(target.hand);
    // Classic Teen Patti: tie goes to the player who accepted (defender).
    const winner = reqScore > tgtScore ? requester : target;
    const loser = winner.id === requester.id ? target : requester;
    const players = state.players.map((p) =>
      p.id === loser.id ? { ...p, packed: true } : { ...p }
    );
    const reveal: TeenPattiSideShowReveal = {
      pairIds: [requester.id, target.id],
      winnerId: winner.id,
      loserId: loser.id,
      hands: {
        [requester.id]: requester.hand,
        [target.id]: target.hand,
      },
    };
    const reqIdx = players.findIndex((p) => p.id === requester.id);
    const alive = players.filter((p) => !p.packed);
    if (alive.length === 1) {
      const champ = alive[0];
      champ.chips += state.pot;
      return {
        state: {
          ...state,
          players,
          pendingSideShow: null,
          lastSideShowReveal: reveal,
          revealedIds: alive.map((p) => p.id),
          winnerId: champ.id,
          lastBanner: `🤝 Side-Show! ${winner.nickname} beat ${loser.nickname} and wins ${state.pot} chips!`,
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        players,
        pendingSideShow: null,
        lastSideShowReveal: reveal,
        currentTurnIndex: nextActive(players, reqIdx),
        lastBanner: `🤝 Side-Show! ${winner.nickname} beat ${loser.nickname} — ${loser.nickname} packed!`,
        seq: state.seq + 1,
      },
    };
  }

  // Block regular turn actions while a Side-Show response is pending
  if (state.pendingSideShow) {
    return { state, error: 'Wait for the Side-Show response.' };
  }

  if (pIdx !== state.currentTurnIndex) return { state, error: 'Not your turn.' };
  const active = state.players[pIdx];
  const players = state.players.map((p) => ({ ...p }));

  if (action.type === 'PACK') {
    players[pIdx].packed = true;
    const alive = players.filter((p) => !p.packed);
    if (alive.length === 1) {
      const winner = alive[0];
      winner.chips += state.pot;
      return {
        state: {
          ...state,
          players,
          winnerId: winner.id,
          lastBanner: `${winner.nickname} wins ${state.pot} virtual chips!`,
          seq: state.seq + 1,
        },
      };
    }
    return {
      state: {
        ...state,
        players,
        currentTurnIndex: nextActive(players, pIdx),
        lastBanner: `${active.nickname} packed.`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'CHAAL') {
    const rawBase = active.seen ? state.currentStake * 2 : state.currentStake;
    const base = Math.min(state.config.maxChaal, rawBase);
    const cost = action.raise ? Math.min(state.config.maxChaal, base * 2) : base;
    const nextStake = action.raise
      ? Math.min(Math.floor(state.config.maxChaal / 2), state.currentStake * 2)
      : state.currentStake;
    players[pIdx].chips = Math.max(0, players[pIdx].chips - cost);
    return {
      state: {
        ...state,
        players,
        pot: state.pot + cost,
        currentStake: Math.max(state.currentStake, nextStake),
        currentTurnIndex: nextActive(players, pIdx),
        lastBanner: `${active.nickname} ${action.raise ? 'raised' : 'called'} ${cost} (${active.seen ? 'Seen' : 'Blind'})`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'SIDE_SHOW_REQUEST') {
    const target = getEligibleSideShowTarget(state, pIdx);
    if (!target) {
      return { state, error: 'Side-Show needs 3+ active players and both you & the previous player Seen.' };
    }
    const cost = Math.min(state.config.maxChaal, state.currentStake * 2);
    players[pIdx].chips = Math.max(0, players[pIdx].chips - cost);
    return {
      state: {
        ...state,
        players,
        pot: state.pot + cost,
        pendingSideShow: { requesterId: active.id, targetId: target.id, cost },
        lastBanner: `🤝 ${active.nickname} requested a Side-Show with ${target.nickname}!`,
        seq: state.seq + 1,
      },
    };
  }

  // SHOW (available when 2 active players remain)
  const alive = players.filter((p) => !p.packed);
  if (alive.length !== 2) return { state, error: 'Show is available when 2 players remain.' };
  const cost = Math.min(state.config.maxChaal, active.seen ? state.currentStake * 2 : state.currentStake);
  players[pIdx].chips = Math.max(0, players[pIdx].chips - cost);
  const finalPot = state.pot + cost;
  const sorted = [...alive].sort((a, b) => scoreTeenPattiHand(b.hand) - scoreTeenPattiHand(a.hand));
  const winner = sorted[0];
  winner.chips += finalPot;
  return {
    state: {
      ...state,
      players,
      pot: finalPot,
      revealedIds: alive.map((p) => p.id),
      winnerId: winner.id,
      lastBanner: `SHOW! ${winner.nickname} wins ${finalPot} virtual chips!`,
      seq: state.seq + 1,
    },
  };
}

export function getTeenPattiBotMove(state: TeenPattiState, botId: string): TeenPattiAction | null {
  if (state.winnerId) return null;
  if (state.pendingSideShow) {
    if (state.pendingSideShow.targetId === botId) {
      const me = state.players.find((p) => p.id === botId);
      const strength = me ? scoreTeenPattiHand(me.hand) : 0;
      const accept = strength >= 2_000_000 || Math.random() < 0.65;
      return { type: 'SIDE_SHOW_RESPOND', accept };
    }
    return null;
  }
  const p = state.players[state.currentTurnIndex];
  if (!p || p.id !== botId) return null;
  if (!p.seen && Math.random() < 0.35) return { type: 'SEE' };
  const alive = state.players.filter((x) => !x.packed).length;
  if (alive === 2 && Math.random() < 0.45) return { type: 'SHOW' };
  if (getEligibleSideShowTarget(state, state.currentTurnIndex) && Math.random() < 0.25) {
    return { type: 'SIDE_SHOW_REQUEST' };
  }
  const strength = scoreTeenPattiHand(p.hand);
  if (p.seen && strength < 1_080_000 && Math.random() < 0.35) return { type: 'PACK' };
  return { type: 'CHAAL', raise: p.seen && strength >= 3_000_000 && Math.random() < 0.35 };
}

export function projectTeenPatti(state: TeenPattiState, playerId: string): TeenPattiPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const aliveCount = state.players.filter((p) => !p.packed).length;
  const sideShowTarget = getEligibleSideShowTarget(state, state.currentTurnIndex);
  const reveal = state.lastSideShowReveal;
  // SECURITY: Only the 2 players involved in a Side-Show see those revealed cards!
  const mySideShowReveal =
    reveal && reveal.pairIds.includes(playerId)
      ? { winnerId: reveal.winnerId, loserId: reveal.loserId, hands: reveal.hands }
      : null;

  return {
    config: state.config,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      chips: p.chips,
      seen: p.seen,
      packed: p.packed,
      revealedHand: state.revealedIds.includes(p.id) ? p.hand : null,
    })),
    myHand: me && me.seen ? me.hand : null,
    pot: state.pot,
    currentStake: state.currentStake,
    currentTurnPlayerId: state.winnerId
      ? null
      : state.pendingSideShow
        ? state.pendingSideShow.targetId
        : state.players[state.currentTurnIndex]?.id ?? null,
    pendingSideShow: state.pendingSideShow,
    sideShowTargetId: sideShowTarget?.id ?? null,
    mySideShowReveal,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    canShow: aliveCount === 2 && !state.pendingSideShow,
    canSideShow: Boolean(sideShowTarget),
    aliveCount,
  };
}
