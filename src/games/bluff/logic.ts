import type { GameEvent, RoomPlayer } from '../../types/protocol';

export const RANKS = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

export type CardRank = (typeof RANKS)[number];
export type CardSuit = 'S' | 'H' | 'D' | 'C';

export interface PlayingCard {
  id: string;
  rank: CardRank;
  suit: CardSuit;
}

export interface BluffConfig {
  autoAdvanceReveal: boolean;
}

export const DEFAULT_BLUFF_CONFIG: BluffConfig = {
  autoAdvanceReveal: true,
};

export interface BluffLastDrop {
  playerId: string;
  declaredRank: CardRank;
  cards: PlayingCard[];
}

export interface BluffLastDropSummary {
  playerId: string;
  declaredRank: CardRank;
  count: number;
}

export interface BluffRevealInfo {
  challengerId: string;
  dropperId: string;
  declaredRank: CardRank;
  revealedCards: PlayingCard[];
  wasBluff: boolean;
  pileSize: number;
  loserId: string;
  nextStarterId: string;
  pendingWinnerId: string | null;
}

export interface BluffPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: PlayingCard[];
}

export interface BluffPlayerPublic {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardCount: number;
  hasPassed: boolean;
}

export type BluffPhase = 'playing' | 'reveal' | 'finished';

export interface BluffState {
  phase: BluffPhase;
  deckCount: number;
  autoAdvanceReveal: boolean;
  players: BluffPlayerInternal[];
  currentTurnIndex: number;
  activeDeclaredRank: CardRank | null;
  centerPile: PlayingCard[];
  burnedCount: number;
  lastDrop: BluffLastDrop | null;
  passedPlayerIds: string[];
  revealInfo: BluffRevealInfo | null;
  winnerId: string | null;
  roundNumber: number;
  actionSeq: number;
}

export interface BluffPublicView {
  phase: BluffPhase;
  deckCount: number;
  autoAdvanceReveal: boolean;
  players: BluffPlayerPublic[];
  myHand: PlayingCard[];
  currentTurnPlayerId: string | null;
  activeDeclaredRank: CardRank | null;
  centerPileCount: number;
  burnedCount: number;
  lastDropSummary: BluffLastDropSummary | null;
  revealInfo: BluffRevealInfo | null;
  winnerId: string | null;
  roundNumber: number;
  canCallBluff: boolean;
  awaitingChallengeOnly: boolean;
  willBurnOnPass: boolean;
}

export type BluffAction =
  | { type: 'DROP_CARDS'; cardIds: string[]; declaredRank?: CardRank }
  | { type: 'PASS' }
  | { type: 'CALL_BLUFF' }
  | { type: 'ADVANCE_AFTER_REVEAL' };

export const SUIT_SYMBOL: Record<CardSuit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

const RANK_ORDER = new Map<CardRank, number>(RANKS.map((r, i) => [r, i]));
const SUIT_ORDER: Record<CardSuit, number> = { S: 0, H: 1, D: 2, C: 3 };

export function sortCards(cards: PlayingCard[]): PlayingCard[] {
  return [...cards].sort((a, b) => {
    const rDiff = (RANK_ORDER.get(a.rank) ?? 0) - (RANK_ORDER.get(b.rank) ?? 0);
    if (rDiff !== 0) return rDiff;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

export function buildDeck(deckCount: number): PlayingCard[] {
  const suits: CardSuit[] = ['S', 'H', 'D', 'C'];
  const deck: PlayingCard[] = [];
  for (let d = 0; d < deckCount; d++) {
    for (const suit of suits) {
      for (const rank of RANKS) {
        deck.push({
          id: `d${d}_${rank}${suit}`,
          rank,
          suit,
        });
      }
    }
  }
  return deck;
}

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialBluffState(
  roomPlayers: RoomPlayer[],
  config: BluffConfig,
  rng: () => number = Math.random
): BluffState {
  const deckCount = roomPlayers.length >= 5 ? 2 : 1;
  const deck = shuffleCards(buildDeck(deckCount), rng);

  const hands: PlayingCard[][] = roomPlayers.map(() => []);
  deck.forEach((card, idx) => {
    hands[idx % roomPlayers.length].push(card);
  });

  const players: BluffPlayerInternal[] = roomPlayers.map((p, idx) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: sortCards(hands[idx]),
  }));

  return {
    phase: 'playing',
    deckCount,
    autoAdvanceReveal: config?.autoAdvanceReveal ?? true,
    players,
    currentTurnIndex: 0,
    activeDeclaredRank: null,
    centerPile: [],
    burnedCount: 0,
    lastDrop: null,
    passedPlayerIds: [],
    revealInfo: null,
    winnerId: null,
    roundNumber: 1,
    actionSeq: 0,
  };
}

function findNextPlayerIndexWithCards(players: BluffPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx + step) % players.length;
    if (players[idx].hand.length > 0) return idx;
  }
  return fromIdx;
}

function playerIndexById(players: BluffPlayerInternal[], playerId: string): number {
  const idx = players.findIndex((p) => p.id === playerId);
  return idx === -1 ? 0 : idx;
}

function getEligiblePassers(state: BluffState): string[] {
  if (!state.lastDrop) return [];
  const dropperId = state.lastDrop.playerId;
  return state.players
    .filter((p) => p.id !== dropperId && p.hand.length > 0)
    .map((p) => p.id);
}

export function reduceBluff(
  state: BluffState,
  action: BluffAction,
  senderPlayerId: string,
  now = Date.now()
): { state: BluffState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished' || state.winnerId) {
    return { state, error: 'Match is already finished.' };
  }

  if (action.type === 'ADVANCE_AFTER_REVEAL') {
    if (state.phase !== 'reveal' || !state.revealInfo) {
      return { state };
    }
    const { pendingWinnerId, nextStarterId } = state.revealInfo;
    if (pendingWinnerId) {
      return {
        state: {
          ...state,
          phase: 'finished',
          winnerId: pendingWinnerId,
          revealInfo: null,
          actionSeq: state.actionSeq + 1,
        },
        events: [
          {
            id: `bluff_win_${state.actionSeq + 1}_${now}`,
            type: 'BLUFF_WIN',
            payload: { winnerId: pendingWinnerId },
            timestamp: now,
          },
        ],
      };
    }

    return {
      state: {
        ...state,
        phase: 'playing',
        currentTurnIndex: playerIndexById(state.players, nextStarterId),
        activeDeclaredRank: null,
        lastDrop: null,
        passedPlayerIds: [],
        revealInfo: null,
        roundNumber: state.roundNumber + 1,
        actionSeq: state.actionSeq + 1,
      },
      events: [
        {
          id: `bluff_round_${state.actionSeq + 1}_${now}`,
          type: 'BLUFF_NEW_ROUND',
          payload: { starterId: nextStarterId, roundNumber: state.roundNumber + 1 },
          timestamp: now,
        },
      ],
    };
  }

  if (state.phase !== 'playing') {
    return { state, error: 'Revealing cards — hold on!' };
  }

  if (action.type === 'CALL_BLUFF') {
    if (!state.lastDrop) {
      return { state, error: 'Nothing to challenge yet.' };
    }
    if (senderPlayerId === state.lastDrop.playerId) {
      return { state, error: 'You cannot call bluff on your own drop.' };
    }
    const challengerExists = state.players.some((p) => p.id === senderPlayerId);
    if (!challengerExists) {
      return { state, error: 'Unknown player.' };
    }

    const { dropperId, declaredRank, revealedCards } = {
      dropperId: state.lastDrop.playerId,
      declaredRank: state.lastDrop.declaredRank,
      revealedCards: state.lastDrop.cards,
    };

    const wasBluff = revealedCards.some((card) => card.rank !== declaredRank);
    const loserId = wasBluff ? dropperId : senderPlayerId;
    const nextStarterId = wasBluff ? senderPlayerId : dropperId;
    const pileSize = state.centerPile.length;

    const players = state.players.map((p) => {
      if (p.id === loserId) {
        return {
          ...p,
          hand: sortCards([...p.hand, ...state.centerPile]),
        };
      }
      return p;
    });

    // If dropper was honest and their hand is empty, they win after reveal!
    const dropperAfter = players.find((p) => p.id === dropperId);
    const pendingWinnerId =
      !wasBluff && dropperAfter && dropperAfter.hand.length === 0 ? dropperId : null;

    const revealInfo: BluffRevealInfo = {
      challengerId: senderPlayerId,
      dropperId,
      declaredRank,
      revealedCards,
      wasBluff,
      pileSize,
      loserId,
      nextStarterId,
      pendingWinnerId,
    };

    const seq = state.actionSeq + 1;
    return {
      state: {
        ...state,
        phase: 'reveal',
        players,
        centerPile: [],
        lastDrop: null,
        activeDeclaredRank: null,
        passedPlayerIds: [],
        revealInfo,
        actionSeq: seq,
      },
      events: [
        {
          id: `bluff_reveal_${seq}_${now}`,
          type: wasBluff ? 'BLUFF_CAUGHT' : 'BLUFF_HONEST',
          payload: revealInfo,
          timestamp: now,
        },
      ],
    };
  }

  // Turn-restricted actions below
  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.id !== senderPlayerId) {
    return { state, error: 'Not your turn.' };
  }

  const lastDropper = state.lastDrop
    ? state.players.find((p) => p.id === state.lastDrop!.playerId)
    : null;
  const awaitingChallengeOnly = Boolean(lastDropper && lastDropper.hand.length === 0);

  if (action.type === 'DROP_CARDS') {
    if (awaitingChallengeOnly) {
      return {
        state,
        error: `${lastDropper!.nickname} played their last cards! Call Bluff or Pass.`,
      };
    }

    const uniqueIds = Array.from(new Set(action.cardIds || []));
    if (uniqueIds.length < 1 || uniqueIds.length > 4) {
      return { state, error: 'Select between 1 and 4 cards.' };
    }

    const handMap = new Map(currentPlayer.hand.map((c) => [c.id, c]));
    const droppedCards: PlayingCard[] = [];
    for (const id of uniqueIds) {
      const card = handMap.get(id);
      if (!card) {
        return { state, error: 'Selected card is not in your hand.' };
      }
      droppedCards.push(card);
    }

    let declaredRank: CardRank;
    if (state.activeDeclaredRank === null) {
      if (!action.declaredRank || !RANKS.includes(action.declaredRank)) {
        return { state, error: 'Pick a declared rank for the new round.' };
      }
      declaredRank = action.declaredRank;
    } else {
      declaredRank = state.activeDeclaredRank;
    }

    const droppedSet = new Set(uniqueIds);
    const players = state.players.map((p, idx) =>
      idx === state.currentTurnIndex
        ? { ...p, hand: p.hand.filter((c) => !droppedSet.has(c.id)) }
        : p
    );

    const nextTurnIndex = findNextPlayerIndexWithCards(players, state.currentTurnIndex);
    const seq = state.actionSeq + 1;

    return {
      state: {
        ...state,
        players,
        currentTurnIndex: nextTurnIndex,
        activeDeclaredRank: declaredRank,
        centerPile: [...state.centerPile, ...droppedCards],
        lastDrop: {
          playerId: currentPlayer.id,
          declaredRank,
          cards: droppedCards,
        },
        passedPlayerIds: [],
        actionSeq: seq,
      },
      events: [
        {
          id: `bluff_drop_${seq}_${now}`,
          type: 'BLUFF_DROP',
          payload: {
            playerId: currentPlayer.id,
            count: droppedCards.length,
            declaredRank,
            isFinalDrop: players[state.currentTurnIndex].hand.length === 0,
          },
          timestamp: now,
        },
      ],
    };
  }

  if (action.type === 'PASS') {
    if (!state.activeDeclaredRank || !state.lastDrop) {
      return { state, error: 'You must start the round by dropping 1–4 cards.' };
    }

    const passedSet = new Set([...state.passedPlayerIds, currentPlayer.id]);
    const eligible = getEligiblePassers(state);
    const allPassed = eligible.every((id) => passedSet.has(id));
    const seq = state.actionSeq + 1;

    if (allPassed) {
      const dropperId = state.lastDrop.playerId;
      const dropper = state.players.find((p) => p.id === dropperId);
      const burnedCount = state.burnedCount + state.centerPile.length;

      // If the unchallenged dropper emptied their hand, they win!
      if (dropper && dropper.hand.length === 0) {
        return {
          state: {
            ...state,
            phase: 'finished',
            winnerId: dropper.id,
            centerPile: [],
            burnedCount,
            lastDrop: null,
            activeDeclaredRank: null,
            passedPlayerIds: [],
            actionSeq: seq,
          },
          events: [
            {
              id: `bluff_burn_win_${seq}_${now}`,
              type: 'BLUFF_WIN',
              payload: { winnerId: dropper.id, burnedCount: state.centerPile.length },
              timestamp: now,
            },
          ],
        };
      }

      // Auto-Burn: discard pile and let last dropper start a fresh round
      return {
        state: {
          ...state,
          centerPile: [],
          burnedCount,
          lastDrop: null,
          activeDeclaredRank: null,
          passedPlayerIds: [],
          currentTurnIndex: playerIndexById(state.players, dropperId),
          roundNumber: state.roundNumber + 1,
          actionSeq: seq,
        },
        events: [
          {
            id: `bluff_burn_${seq}_${now}`,
            type: 'BLUFF_BURN',
            payload: { starterId: dropperId, count: state.centerPile.length },
            timestamp: now,
          },
        ],
      };
    }

    const nextTurnIndex = findNextPlayerIndexWithCards(state.players, state.currentTurnIndex);
    return {
      state: {
        ...state,
        currentTurnIndex: nextTurnIndex,
        passedPlayerIds: Array.from(passedSet),
        actionSeq: seq,
      },
      events: [
        {
          id: `bluff_pass_${seq}_${now}`,
          type: 'BLUFF_PASS',
          payload: { playerId: currentPlayer.id },
          timestamp: now,
        },
      ],
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectBluffForPlayer(state: BluffState, playerId: string): BluffPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const lastDropper = state.lastDrop
    ? state.players.find((p) => p.id === state.lastDrop!.playerId)
    : null;
  const awaitingChallengeOnly = Boolean(
    state.phase === 'playing' && lastDropper && lastDropper.hand.length === 0
  );

  const eligiblePassers = getEligiblePassers(state);
  const willBurnOnPass = Boolean(
    state.phase === 'playing' &&
      state.lastDrop !== null &&
      eligiblePassers.length > 0 &&
      eligiblePassers.every((id) => id === playerId || state.passedPlayerIds.includes(id))
  );

  // SECURITY: Never send opponent hands or face-down centerPile cards!
  return {
    phase: state.phase,
    deckCount: state.deckCount,
    autoAdvanceReveal: state.autoAdvanceReveal,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      hasPassed: state.passedPlayerIds.includes(p.id),
    })),
    myHand: me ? me.hand : [],
    currentTurnPlayerId:
      state.phase === 'playing'
        ? state.players[state.currentTurnIndex]?.id ?? null
        : null,
    activeDeclaredRank: state.activeDeclaredRank,
    centerPileCount: state.centerPile.length,
    burnedCount: state.burnedCount,
    lastDropSummary: state.lastDrop
      ? {
          playerId: state.lastDrop.playerId,
          declaredRank: state.lastDrop.declaredRank,
          count: state.lastDrop.cards.length,
        }
      : null,
    revealInfo: state.phase === 'reveal' ? state.revealInfo : null,
    winnerId: state.winnerId,
    roundNumber: state.roundNumber,
    canCallBluff:
      state.phase === 'playing' &&
      state.lastDrop !== null &&
      state.lastDrop.playerId !== playerId,
    awaitingChallengeOnly,
    willBurnOnPass,
  };
}
