import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type LlRole =
  | 'guard'
  | 'priest'
  | 'baron'
  | 'handmaid'
  | 'prince'
  | 'king'
  | 'countess'
  | 'princess';

export const LL_META: Record<LlRole, { value: number; label: string; emoji: string; desc: string; color: string }> = {
  guard: { value: 1, label: 'Guard', emoji: '⚔️', desc: 'Guess a rival’s card (not Guard) to eliminate.', color: '#94A3B8' },
  priest: { value: 2, label: 'Priest', emoji: '🔮', desc: 'Secretly peek at a rival’s card.', color: '#A78BFA' },
  baron: { value: 3, label: 'Baron', emoji: '⚖️', desc: 'Compare hands; lower value is out!', color: '#FBBF24' },
  handmaid: { value: 4, label: 'Handmaid', emoji: '🛡️', desc: 'Immune until your next turn.', color: '#34D399' },
  prince: { value: 5, label: 'Prince', emoji: '👑', desc: 'Force a player to discard & redraw.', color: '#38BDF8' },
  king: { value: 6, label: 'King', emoji: '🎭', desc: 'Trade hands with a rival.', color: '#FB923C' },
  countess: { value: 7, label: 'Countess', emoji: '💃', desc: 'Must discard if held with King or Prince.', color: '#E879F9' },
  princess: { value: 8, label: 'Princess', emoji: '💎', desc: 'If discarded, you are eliminated!', color: '#FB7185' },
};

export interface LlPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: LlRole[];
  discards: LlRole[];
  protected: boolean;
  eliminated: boolean;
  tokens: number; // first to 3 tokens wins!
}

export interface LlState {
  phase: 'turn' | 'round-over' | 'finished';
  round: number;
  players: LlPlayerInternal[];
  deck: LlRole[];
  burnedCard: LlRole | null;
  currentTurnIndex: number;
  priestPeek: { viewerId: string; targetName: string; card: LlRole } | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface LlPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardCount: number;
  discards: LlRole[];
  protected: boolean;
  eliminated: boolean;
  tokens: number;
}

export interface LlPublicView {
  phase: LlState['phase'];
  round: number;
  players: LlPublicPlayer[];
  myHand: LlRole[];
  deckCount: number;
  currentTurnPlayerId: string | null;
  myPriestPeek: { targetName: string; card: LlRole } | null;
  lastBanner: string;
  winnerId: string | null;
}

export type LlAction =
  | { type: 'PLAY'; role: LlRole; targetPlayerId?: string; guessRole?: LlRole }
  | { type: 'NEXT_ROUND' };

const DECK_COMPOSITION: LlRole[] = [
  'guard', 'guard', 'guard', 'guard', 'guard',
  'priest', 'priest',
  'baron', 'baron',
  'handmaid', 'handmaid',
  'prince', 'prince',
  'king',
  'countess',
  'princess',
];

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `ll_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function setupRound(players: LlPlayerInternal[], _round: number, startIdx: number, rng: () => number): { players: LlPlayerInternal[]; deck: LlRole[]; burnedCard: LlRole } {
  const deck = shuffleCards([...DECK_COMPOSITION], rng);
  const burnedCard = deck.pop()!;
  const dealt = players.map((p) => ({
    ...p,
    hand: [deck.pop()!],
    discards: [],
    protected: false,
    eliminated: false,
  }));
  // Active player starts with 2 cards!
  const starter = dealt[startIdx % dealt.length];
  starter.hand.push(deck.pop()!);
  return { players: dealt, deck, burnedCard };
}

export function createInitialLlState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): LlState {
  const base: LlPlayerInternal[] = roomPlayers.slice(0, 4).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    hand: [],
    discards: [],
    protected: false,
    eliminated: false,
    tokens: 0,
  }));
  const { players, deck, burnedCard } = setupRound(base, 1, 0, rng);
  return {
    phase: 'turn',
    round: 1,
    players,
    deck,
    burnedCard,
    currentTurnIndex: 0,
    priestPeek: null,
    lastBanner: `Round 1: ${players[0]?.nickname ?? 'Player'}'s turn! First to 3 tokens wins.`,
    winnerId: null,
    seq: 1,
  };
}

function endRound(state: LlState, roundWinnerId: string, reason: string): LlState {
  const players = state.players.map((p) =>
    p.id === roundWinnerId ? { ...p, tokens: p.tokens + 1 } : p
  );
  const rw = players.find((p) => p.id === roundWinnerId);
  if (rw && rw.tokens >= 3) {
    return {
      ...state,
      players,
      phase: 'finished',
      winnerId: rw.id,
      priestPeek: null,
      lastBanner: `🏆 ${rw.nickname} won 3 royal tokens! (${reason})`,
    };
  }
  return {
    ...state,
    players,
    phase: 'round-over',
    priestPeek: null,
    lastBanner: `💌 ${rw?.nickname ?? 'Player'} won Round ${state.round}! (${reason})`,
  };
}

function advanceTurn(state: LlState, seq: number): LlState {
  const alive = state.players.filter((p) => !p.eliminated);
  if (alive.length === 1) {
    return endRound({ ...state, seq }, alive[0].id, 'last standing');
  }
  if (state.deck.length === 0) {
    const winner = [...alive].sort(
      (a, b) => LL_META[b.hand[0]].value - LL_META[a.hand[0]].value
    )[0];
    return endRound(
      { ...state, seq },
      winner.id,
      `highest card: ${LL_META[winner.hand[0]].label}`
    );
  }
  let nextIdx = state.currentTurnIndex;
  for (let s = 1; s <= state.players.length; s++) {
    const i = (state.currentTurnIndex + s) % state.players.length;
    if (!state.players[i].eliminated) {
      nextIdx = i;
      break;
    }
  }
  const deck = [...state.deck];
  const drawn = deck.pop()!;
  const players = state.players.map((p, i) =>
    i === nextIdx ? { ...p, hand: [...p.hand, drawn], protected: false } : p
  );
  return {
    ...state,
    players,
    deck,
    currentTurnIndex: nextIdx,
    priestPeek: state.priestPeek?.viewerId === players[nextIdx].id ? null : state.priestPeek,
    seq,
  };
}

export function reduceLl(
  state: LlState,
  action: LlAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: LlState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Game over!' };
  const seq = state.seq + 1;

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'round-over') return { state, error: 'Round still active.' };
    const startIdx = state.currentTurnIndex % state.players.length;
    const { players, deck, burnedCard } = setupRound(state.players, state.round + 1, startIdx, rng);
    return {
      state: {
        ...state,
        phase: 'turn',
        round: state.round + 1,
        players,
        deck,
        burnedCard,
        priestPeek: null,
        lastBanner: `Round ${state.round + 1}: ${players[startIdx].nickname}'s turn!`,
        seq,
      },
    };
  }

  if (state.phase !== 'turn') return { state, error: 'Start the next round first.' };
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn.' };

  const cardIdx = current.hand.indexOf(action.role);
  if (cardIdx === -1) return { state, error: 'You do not hold that card.' };

  // Countess rule
  if (
    (action.role === 'king' || action.role === 'prince') &&
    current.hand.includes('countess')
  ) {
    return { state, error: 'You must discard the Countess when holding King or Prince!' };
  }

  let players = state.players.map((p, i) => {
    if (i !== state.currentTurnIndex) return p;
    const nextHand = [...p.hand];
    nextHand.splice(cardIdx, 1);
    return { ...p, hand: nextHand, discards: [...p.discards, action.role] };
  });

  if (action.role === 'princess') {
    players = players.map((p, i) =>
      i === state.currentTurnIndex ? { ...p, eliminated: true, hand: [] } : p
    );
    return {
      state: advanceTurn({ ...state, players, lastBanner: `💎 ${current.nickname} discarded Princess and is OUT!` }, seq),
      events: [makeEvent(seq, 'ELIMINATED', { actorName: current.nickname, actorColor: current.color })],
    };
  }

  if (action.role === 'handmaid') {
    players = players.map((p, i) => (i === state.currentTurnIndex ? { ...p, protected: true } : p));
    return {
      state: advanceTurn({ ...state, players, lastBanner: `🛡️ ${current.nickname} is protected by Handmaid!` }, seq),
      events: [makeEvent(seq, 'PLAY', { actorName: current.nickname, actorColor: current.color, role: 'Handmaid' })],
    };
  }

  if (action.role === 'countess') {
    return {
      state: advanceTurn({ ...state, players, lastBanner: `💃 ${current.nickname} discarded Countess.` }, seq),
      events: [makeEvent(seq, 'PLAY', { actorName: current.nickname, actorColor: current.color, role: 'Countess' })],
    };
  }

  const validTargets = players.filter(
    (p) => !p.eliminated && !p.protected && (action.role === 'prince' ? true : p.id !== current.id)
  );
  if (validTargets.length === 0) {
    return {
      state: advanceTurn({ ...state, players, lastBanner: `${current.nickname} played ${LL_META[action.role].label} (no valid target).` }, seq),
    };
  }

  const target = action.targetPlayerId
    ? validTargets.find((p) => p.id === action.targetPlayerId)
    : undefined;
  if (!target) {
    return { state, error: `Pick a target for ${LL_META[action.role].label}.` };
  }

  if (action.role === 'guard') {
    if (!action.guessRole || action.guessRole === 'guard') {
      return { state, error: 'Guess a non-Guard role (2–8).' };
    }
    const hit = target.hand[0] === action.guessRole;
    if (hit) {
      players = players.map((p) =>
        p.id === target.id ? { ...p, eliminated: true, discards: [...p.discards, ...p.hand], hand: [] } : p
      );
      return {
        state: advanceTurn({ ...state, players, lastBanner: `⚔️ HIT! ${current.nickname} guessed ${target.nickname} held ${LL_META[action.guessRole].label}!` }, seq),
        events: [makeEvent(seq, 'ELIMINATED', { actorName: target.nickname, by: current.nickname })],
      };
    }
    return {
      state: advanceTurn({ ...state, players, lastBanner: `⚔️ ${current.nickname} guessed ${target.nickname} held ${LL_META[action.guessRole].label} — miss!` }, seq),
    };
  }

  if (action.role === 'priest') {
    return {
      state: advanceTurn({
        ...state,
        players,
        priestPeek: { viewerId: current.id, targetName: target.nickname, card: target.hand[0] },
        lastBanner: `🔮 ${current.nickname} secretly peeked at ${target.nickname}'s card.`,
      }, seq),
    };
  }

  if (action.role === 'baron') {
    const myCard = players[state.currentTurnIndex].hand[0];
    const oppCard = target.hand[0];
    const myVal = LL_META[myCard].value;
    const oppVal = LL_META[oppCard].value;
    if (myVal > oppVal) {
      players = players.map((p) => (p.id === target.id ? { ...p, eliminated: true, discards: [...p.discards, ...p.hand], hand: [] } : p));
      return {
        state: advanceTurn({ ...state, players, lastBanner: `⚖️ ${current.nickname} won the Baron duel vs ${target.nickname}!` }, seq),
      };
    }
    if (oppVal > myVal) {
      players = players.map((p, i) => (i === state.currentTurnIndex ? { ...p, eliminated: true, discards: [...p.discards, ...p.hand], hand: [] } : p));
      return {
        state: advanceTurn({ ...state, players, lastBanner: `⚖️ ${target.nickname} won the Baron duel vs ${current.nickname}!` }, seq),
      };
    }
    return {
      state: advanceTurn({ ...state, players, lastBanner: `⚖️ Baron duel tied between ${current.nickname} and ${target.nickname}!` }, seq),
    };
  }

  if (action.role === 'prince') {
    const discarded = target.hand[0];
    if (discarded === 'princess') {
      players = players.map((p) => (p.id === target.id ? { ...p, eliminated: true, discards: [...p.discards, discarded], hand: [] } : p));
      return {
        state: advanceTurn({ ...state, players, lastBanner: `👑 ${current.nickname} forced ${target.nickname} to discard PRINCESS!` }, seq),
      };
    }
    const deck = [...state.deck];
    const nextCard = deck.pop() ?? state.burnedCard!;
    players = players.map((p) =>
      p.id === target.id ? { ...p, discards: [...p.discards, discarded], hand: [nextCard] } : p
    );
    return {
      state: advanceTurn({ ...state, players, deck, lastBanner: `👑 ${target.nickname} discarded ${LL_META[discarded].label} & redrew.` }, seq),
    };
  }

  if (action.role === 'king') {
    const myCard = players[state.currentTurnIndex].hand[0];
    const oppCard = target.hand[0];
    players = players.map((p, i) => {
      if (i === state.currentTurnIndex) return { ...p, hand: [oppCard] };
      if (p.id === target.id) return { ...p, hand: [myCard] };
      return p;
    });
    return {
      state: advanceTurn({ ...state, players, lastBanner: `🎭 ${current.nickname} traded hands with ${target.nickname}!` }, seq),
    };
  }

  return { state, error: 'Unknown card.' };
}

export function projectLlForPlayer(state: LlState, playerId: string): LlPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    round: state.round,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      discards: p.discards,
      protected: p.protected,
      eliminated: p.eliminated,
      tokens: p.tokens,
    })),
    myHand: me ? me.hand : [],
    deckCount: state.deck.length,
    currentTurnPlayerId: state.phase === 'turn' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    myPriestPeek:
      state.priestPeek && state.priestPeek.viewerId === playerId
        ? { targetName: state.priestPeek.targetName, card: state.priestPeek.card }
        : null,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getLlBotMove(state: LlState, botId: string): LlAction | null {
  if (state.phase !== 'turn') return null;
  const bot = state.players[state.currentTurnIndex];
  if (!bot || bot.id !== botId || bot.hand.length < 2) return null;

  const hasCountess = bot.hand.includes('countess');
  if (hasCountess && (bot.hand.includes('king') || bot.hand.includes('prince'))) {
    return { type: 'PLAY', role: 'countess' };
  }
  // Never discard princess if avoidable
  const playable = bot.hand.filter((r) => r !== 'princess');
  const role = playable[0] ?? bot.hand[0];
  const targets = state.players.filter(
    (p) => !p.eliminated && !p.protected && (role === 'prince' ? true : p.id !== botId)
  );
  const target = targets[Math.floor(Math.random() * targets.length)];
  if (role === 'guard') {
    const guesses: LlRole[] = ['priest', 'baron', 'handmaid', 'prince', 'king', 'countess', 'princess'];
    return {
      type: 'PLAY',
      role,
      targetPlayerId: target?.id,
      guessRole: guesses[Math.floor(Math.random() * guesses.length)],
    };
  }
  return { type: 'PLAY', role, targetPlayerId: target?.id };
}

export function formatLlLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return {
      id: e.id,
      text: e.type === 'ELIMINATED' ? `💀 ${p.actorName} was eliminated!` : `${p.actorName} played ${p.role}`,
      tone: e.type === 'ELIMINATED' ? 'danger' : 'neutral',
      timestamp: e.timestamp,
    };
  });
}
