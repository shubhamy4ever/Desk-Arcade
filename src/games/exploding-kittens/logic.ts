import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type EkCardKind =
  | 'explode'
  | 'defuse'
  | 'attack'
  | 'skip'
  | 'shuffle'
  | 'future'
  | 'favor'
  | 'nope'
  | 'cat-taco'
  | 'cat-melon'
  | 'cat-beard'
  | 'cat-potato'
  | 'cat-rainbow';

export interface EkCard {
  id: string;
  kind: EkCardKind;
}

export interface EkCardMeta {
  kind: EkCardKind;
  label: string;
  emoji: string;
  shortDesc: string;
  color: string;
  bg: string;
  isCat?: boolean;
}

export const EK_CARD_META: Record<EkCardKind, EkCardMeta> = {
  explode: {
    kind: 'explode',
    label: 'Exploding Kitten',
    emoji: '💣',
    shortDesc: 'BOOM! Out unless you Defuse it.',
    color: '#FB7185',
    bg: 'rgba(244,63,94,0.18)',
  },
  defuse: {
    kind: 'defuse',
    label: 'Defuse',
    emoji: '🧯',
    shortDesc: 'Saves you & lets you re-bury the Kitten.',
    color: '#34D399',
    bg: 'rgba(16,185,129,0.18)',
  },
  attack: {
    kind: 'attack',
    label: 'Attack',
    emoji: '⚡',
    shortDesc: 'End turn without drawing. Next takes 2 turns.',
    color: '#FBBF24',
    bg: 'rgba(245,158,11,0.18)',
  },
  skip: {
    kind: 'skip',
    label: 'Skip',
    emoji: '⏭️',
    shortDesc: 'End your turn without drawing a card.',
    color: '#38BDF8',
    bg: 'rgba(56,189,248,0.18)',
  },
  shuffle: {
    kind: 'shuffle',
    label: 'Shuffle',
    emoji: '🔀',
    shortDesc: 'Randomly shuffle the draw pile.',
    color: '#A78BFA',
    bg: 'rgba(139,92,246,0.18)',
  },
  future: {
    kind: 'future',
    label: 'See Future',
    emoji: '🔮',
    shortDesc: 'Secretly peek at the top 3 cards.',
    color: '#E879F9',
    bg: 'rgba(217,70,239,0.18)',
  },
  favor: {
    kind: 'favor',
    label: 'Favor',
    emoji: '🤝',
    shortDesc: 'Force a player to give you 1 card.',
    color: '#FB923C',
    bg: 'rgba(249,115,22,0.18)',
  },
  nope: {
    kind: 'nope',
    label: 'Nope!',
    emoji: '🛑',
    shortDesc: 'Cancel any action (even another Nope!).',
    color: '#F43F5E',
    bg: 'rgba(225,29,72,0.18)',
  },
  'cat-taco': {
    kind: 'cat-taco',
    label: 'Taco Cat',
    emoji: '🌮',
    shortDesc: 'Play 2 matching cats to steal a random card.',
    color: '#FCD34D',
    bg: 'rgba(251,191,36,0.14)',
    isCat: true,
  },
  'cat-melon': {
    kind: 'cat-melon',
    label: 'Melon Cat',
    emoji: '🍉',
    shortDesc: 'Play 2 matching cats to steal a random card.',
    color: '#4ADE80',
    bg: 'rgba(74,222,128,0.14)',
    isCat: true,
  },
  'cat-beard': {
    kind: 'cat-beard',
    label: 'Beard Cat',
    emoji: '🧔',
    shortDesc: 'Play 2 matching cats to steal a random card.',
    color: '#94A3B8',
    bg: 'rgba(148,163,184,0.14)',
    isCat: true,
  },
  'cat-potato': {
    kind: 'cat-potato',
    label: 'Potato Cat',
    emoji: '🥔',
    shortDesc: 'Play 2 matching cats to steal a random card.',
    color: '#D6D3D1',
    bg: 'rgba(168,162,158,0.14)',
    isCat: true,
  },
  'cat-rainbow': {
    kind: 'cat-rainbow',
    label: 'Rainbow Cat',
    emoji: '🌈',
    shortDesc: 'Play 2 matching cats to steal a random card.',
    color: '#67E8F9',
    bg: 'rgba(34,211,238,0.14)',
    isCat: true,
  },
};

export interface EkConfig {
  includeNope: boolean;
  startingCards: 5 | 7;
}

export const DEFAULT_EK_CONFIG: EkConfig = {
  includeNope: true,
  startingCards: 7,
};

export interface EkPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: EkCard[];
  isAlive: boolean;
}

export type EkPhase =
  | 'turn'
  | 'nope-window'
  | 'favor-give'
  | 'insert-kitten'
  | 'finished';

export interface EkPendingAction {
  actorId: string;
  kind: 'attack' | 'skip' | 'shuffle' | 'future' | 'favor' | 'cat-pair';
  targetId?: string;
  label: string;
  isCanceled: boolean;
  nopeCount: number;
  lastNoperId?: string;
  passedPlayerIds: string[];
}

export interface EkState {
  config: EkConfig;
  phase: EkPhase;
  players: EkPlayerInternal[];
  currentTurnIndex: number;
  turnsRemaining: number;
  drawPile: EkCard[];
  discardPile: EkCard[];
  pendingAction: EkPendingAction | null;
  favorFromId: string | null;
  favorTargetId: string | null;
  insertPlayerId: string | null;
  pendingKittenCard: EkCard | null;
  futureViewerId: string | null;
  futureCards: EkCard[] | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface EkPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardCount: number;
  isAlive: boolean;
}

export interface EkPublicView {
  config: EkConfig;
  phase: EkPhase;
  players: EkPublicPlayer[];
  currentTurnPlayerId: string | null;
  turnsRemaining: number;
  drawPileCount: number;
  kittenCount: number;
  topDiscard: EkCard | null;
  discardCount: number;
  myHand: EkCard[];
  myFutureCards: EkCard[] | null;
  pendingAction: EkPendingAction | null;
  canINope: boolean;
  haveIPassedNope: boolean;
  favorFromId: string | null;
  favorTargetId: string | null;
  insertPlayerId: string | null;
  lastBanner: string;
  winnerId: string | null;
}

export type EkAction =
  | { type: 'PLAY_CARD'; cardId: string; targetPlayerId?: string }
  | { type: 'PLAY_CAT_PAIR'; cardIds: [string, string]; targetPlayerId: string }
  | { type: 'DRAW' }
  | { type: 'NOPE' }
  | { type: 'PASS_NOPE' }
  | { type: 'RESOLVE_PENDING' }
  | { type: 'GIVE_FAVOR_CARD'; cardId: string }
  | { type: 'INSERT_KITTEN'; position: number }; // 0 = top, drawPile.length = bottom

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `ek_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function buildStarterDeck(config: EkConfig, rng: () => number): EkCard[] {
  let n = 0;
  const card = (kind: EkCardKind): EkCard => ({ id: `ekc_${++n}_${kind}`, kind });
  const cards: EkCard[] = [];

  for (let i = 0; i < 4; i++) cards.push(card('attack'));
  for (let i = 0; i < 4; i++) cards.push(card('skip'));
  for (let i = 0; i < 4; i++) cards.push(card('shuffle'));
  for (let i = 0; i < 5; i++) cards.push(card('future'));
  for (let i = 0; i < 4; i++) cards.push(card('favor'));
  if (config.includeNope) {
    for (let i = 0; i < 5; i++) cards.push(card('nope'));
  }

  const catKinds: EkCardKind[] = [
    'cat-taco',
    'cat-melon',
    'cat-beard',
    'cat-potato',
    'cat-rainbow',
  ];
  for (const ck of catKinds) {
    for (let i = 0; i < 4; i++) cards.push(card(ck));
  }

  return shuffleCards(cards, rng);
}

function findNextAliveIndex(players: EkPlayerInternal[], fromIndex: number): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (players[idx].isAlive) return idx;
  }
  return fromIndex;
}

function alivePlayers(state: EkState): EkPlayerInternal[] {
  return state.players.filter((p) => p.isAlive);
}

function maybeCheckWinner(state: EkState): EkState {
  const alive = alivePlayers(state);
  if (alive.length <= 1) {
    const winner = alive[0];
    return {
      ...state,
      phase: 'finished',
      winnerId: winner?.id ?? null,
      lastBanner: winner
        ? `🏆 ${winner.nickname} survived the Exploding Kittens!`
        : 'All kittens exploded!',
    };
  }
  return state;
}

function eligibleNopers(state: EkState, pending: EkPendingAction): string[] {
  if (!state.config.includeNope) return [];
  return state.players
    .filter(
      (p) =>
        p.isAlive &&
        p.id !== pending.lastNoperId &&
        (pending.nopeCount === 0 ? p.id !== pending.actorId : true) &&
        p.hand.some((c) => c.kind === 'nope')
    )
    .map((p) => p.id);
}

function clearFutureIfEnded(state: EkState): EkState {
  return {
    ...state,
    futureViewerId: null,
    futureCards: null,
  };
}

function advanceTurn(
  state: EkState,
  nextRemainingForNextPlayer?: number
): EkState {
  const alive = alivePlayers(state);
  if (alive.length <= 1) return maybeCheckWinner(state);

  if (nextRemainingForNextPlayer !== undefined) {
    const nextIdx = findNextAliveIndex(state.players, state.currentTurnIndex);
    return clearFutureIfEnded({
      ...state,
      phase: 'turn',
      currentTurnIndex: nextIdx,
      turnsRemaining: nextRemainingForNextPlayer,
      pendingAction: null,
    });
  }

  if (state.turnsRemaining > 1) {
    return {
      ...state,
      phase: 'turn',
      turnsRemaining: state.turnsRemaining - 1,
      pendingAction: null,
    };
  }

  const nextIdx = findNextAliveIndex(state.players, state.currentTurnIndex);
  return clearFutureIfEnded({
    ...state,
    phase: 'turn',
    currentTurnIndex: nextIdx,
    turnsRemaining: 1,
    pendingAction: null,
  });
}

function applyResolvedPending(
  state: EkState,
  pending: EkPendingAction,
  rng: () => number
): { state: EkState; events: GameEvent[] } {
  let seq = state.seq + 1;
  const actor = state.players.find((p) => p.id === pending.actorId);
  const target = pending.targetId
    ? state.players.find((p) => p.id === pending.targetId)
    : undefined;

  if (pending.isCanceled) {
    return {
      state: {
        ...state,
        phase: 'turn',
        pendingAction: null,
        lastBanner: `🛑 ${pending.label} was NOPED!`,
        seq,
      },
      events: [makeEvent(seq, 'ACTION_NOPED', { label: pending.label })],
    };
  }

  switch (pending.kind) {
    case 'attack': {
      const carry = state.turnsRemaining > 1 ? state.turnsRemaining + 2 : 2;
      const next = advanceTurn(state, carry);
      const victim = next.players[next.currentTurnIndex];
      return {
        state: {
          ...next,
          lastBanner: `⚡ ${actor?.nickname ?? 'Player'} played Attack! ${victim?.nickname ?? 'Next'} takes ${carry} turns!`,
          seq,
        },
        events: [
          makeEvent(seq, 'ATTACK', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
            victimName: victim?.nickname,
            turns: carry,
          }),
        ],
      };
    }
    case 'skip': {
      const next = advanceTurn(state);
      return {
        state: {
          ...next,
          lastBanner: `⏭️ ${actor?.nickname ?? 'Player'} skipped their turn.`,
          seq,
        },
        events: [
          makeEvent(seq, 'SKIP', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
          }),
        ],
      };
    }
    case 'shuffle': {
      return {
        state: {
          ...state,
          phase: 'turn',
          pendingAction: null,
          drawPile: shuffleCards(state.drawPile, rng),
          futureCards: null,
          futureViewerId: null,
          lastBanner: `🔀 ${actor?.nickname ?? 'Player'} shuffled the deck!`,
          seq,
        },
        events: [
          makeEvent(seq, 'SHUFFLE', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
          }),
        ],
      };
    }
    case 'future': {
      return {
        state: {
          ...state,
          phase: 'turn',
          pendingAction: null,
          futureViewerId: pending.actorId,
          futureCards: state.drawPile.slice(0, 3),
          lastBanner: `🔮 ${actor?.nickname ?? 'Player'} peeked at the top 3 cards!`,
          seq,
        },
        events: [
          makeEvent(seq, 'FUTURE', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
          }),
        ],
      };
    }
    case 'favor': {
      if (!target || !target.isAlive || target.hand.length === 0) {
        return {
          state: {
            ...state,
            phase: 'turn',
            pendingAction: null,
            lastBanner: `🤝 ${target?.nickname ?? 'Target'} had no cards to give.`,
            seq,
          },
          events: [],
        };
      }
      return {
        state: {
          ...state,
          phase: 'favor-give',
          pendingAction: null,
          favorFromId: pending.actorId,
          favorTargetId: target.id,
          lastBanner: `🤝 ${target.nickname} must give 1 card to ${actor?.nickname ?? 'player'}!`,
          seq,
        },
        events: [
          makeEvent(seq, 'FAVOR', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
            targetName: target.nickname,
          }),
        ],
      };
    }
    case 'cat-pair': {
      if (!target || !target.isAlive || target.hand.length === 0) {
        return {
          state: {
            ...state,
            phase: 'turn',
            pendingAction: null,
            lastBanner: `🐱 ${target?.nickname ?? 'Target'} had no cards to steal.`,
            seq,
          },
          events: [],
        };
      }
      const stealIdx = Math.floor(rng() * target.hand.length);
      const stolen = target.hand[stealIdx];
      const nextPlayers = state.players.map((p) => {
        if (p.id === target.id) {
          return { ...p, hand: p.hand.filter((_, i) => i !== stealIdx) };
        }
        if (p.id === pending.actorId) {
          return { ...p, hand: [...p.hand, stolen] };
        }
        return p;
      });
      return {
        state: {
          ...state,
          players: nextPlayers,
          phase: 'turn',
          pendingAction: null,
          lastBanner: `🐱 ${actor?.nickname ?? 'Player'} stole a random card from ${target.nickname}!`,
          seq,
        },
        events: [
          makeEvent(seq, 'CAT_STEAL', {
            actorName: actor?.nickname,
            actorColor: actor?.color,
            targetName: target.nickname,
          }),
        ],
      };
    }
  }
}

export function createInitialEkState(
  roomPlayers: RoomPlayer[],
  config: EkConfig = DEFAULT_EK_CONFIG,
  rng: () => number = Math.random
): EkState {
  const safeConfig: EkConfig = {
    includeNope: config.includeNope ?? true,
    startingCards: config.startingCards === 5 ? 5 : 7,
  };
  const group = roomPlayers.slice(0, 5);
  const deck = buildStarterDeck(safeConfig, rng);
  let defuseSeq = 0;

  const players: EkPlayerInternal[] = group.map((rp) => {
    const dealt = deck.splice(0, safeConfig.startingCards);
    const defuseCard: EkCard = { id: `ek_defuse_${++defuseSeq}`, kind: 'defuse' };
    return {
      id: rp.playerId,
      nickname: rp.nickname,
      color: rp.color,
      emoji: rp.emoji,
      hand: [...dealt, defuseCard],
      isAlive: true,
    };
  });

  // Add extra Defuse card(s) to the draw pile
  const extraDefuses = Math.max(1, 6 - group.length - 2);
  for (let i = 0; i < extraDefuses; i++) {
    deck.push({ id: `ek_defuse_extra_${i + 1}`, kind: 'defuse' });
  }

  // Insert (players - 1) Exploding Kittens into the draw pile
  const kittenCount = Math.max(1, group.length - 1);
  for (let i = 0; i < kittenCount; i++) {
    deck.push({ id: `ek_kitten_${i + 1}`, kind: 'explode' });
  }

  const drawPile = shuffleCards(deck, rng);

  return {
    config: safeConfig,
    phase: 'turn',
    players,
    currentTurnIndex: 0,
    turnsRemaining: 1,
    drawPile,
    discardPile: [],
    pendingAction: null,
    favorFromId: null,
    favorTargetId: null,
    insertPlayerId: null,
    pendingKittenCard: null,
    futureViewerId: null,
    futureCards: null,
    lastBanner: `${players[0]?.nickname ?? 'Player'}'s turn — play a card or draw!`,
    winnerId: null,
    seq: 1,
  };
}

export function reduceEk(
  state: EkState,
  action: EkAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: EkState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') {
    return { state, error: 'Game is already over.' };
  }

  const currentPlayer = state.players[state.currentTurnIndex];

  // --- NOPE WINDOW ---
  if (action.type === 'NOPE') {
    if (state.phase !== 'nope-window' || !state.pendingAction) {
      return { state, error: 'Nothing to Nope right now.' };
    }
    const sender = state.players.find((p) => p.id === senderPlayerId);
    if (!sender || !sender.isAlive) {
      return { state, error: 'Only alive players can play Nope.' };
    }
    const nopeIdx = sender.hand.findIndex((c) => c.kind === 'nope');
    if (nopeIdx === -1) {
      return { state, error: 'You do not have a Nope card.' };
    }
    const nopeCard = sender.hand[nopeIdx];
    const nextPending: EkPendingAction = {
      ...state.pendingAction,
      isCanceled: !state.pendingAction.isCanceled,
      nopeCount: state.pendingAction.nopeCount + 1,
      lastNoperId: sender.id,
      passedPlayerIds: [],
    };
    const nextPlayers = state.players.map((p) =>
      p.id === sender.id ? { ...p, hand: p.hand.filter((_, i) => i !== nopeIdx) } : p
    );
    const nextState: EkState = {
      ...state,
      players: nextPlayers,
      discardPile: [nopeCard, ...state.discardPile],
      pendingAction: nextPending,
      lastBanner: nextPending.isCanceled
        ? `🛑 ${sender.nickname} played NOPE on ${nextPending.label}!`
        : `🔥 ${sender.nickname} played YUP (counter-Nope) on ${nextPending.label}!`,
      seq: state.seq + 1,
    };
    // If nobody else holds a Nope, resolve immediately
    if (eligibleNopers(nextState, nextPending).length === 0) {
      const resolved = applyResolvedPending(nextState, nextPending, rng);
      return {
        state: resolved.state,
        events: [makeEvent(nextState.seq, 'NOPE', { actorName: sender.nickname, actorColor: sender.color, canceled: nextPending.isCanceled }), ...resolved.events],
      };
    }
    return {
      state: nextState,
      events: [makeEvent(nextState.seq, 'NOPE', { actorName: sender.nickname, actorColor: sender.color, canceled: nextPending.isCanceled })],
    };
  }

  if (action.type === 'PASS_NOPE') {
    if (state.phase !== 'nope-window' || !state.pendingAction) {
      return { state };
    }
    const passed = new Set([...state.pendingAction.passedPlayerIds, senderPlayerId]);
    const nextPending: EkPendingAction = {
      ...state.pendingAction,
      passedPlayerIds: Array.from(passed),
    };
    const nextState: EkState = { ...state, pendingAction: nextPending };
    const remaining = eligibleNopers(nextState, nextPending).filter((id) => !passed.has(id));
    if (remaining.length === 0) {
      return applyResolvedPending(nextState, nextPending, rng);
    }
    return { state: nextState };
  }

  if (action.type === 'RESOLVE_PENDING') {
    if (state.phase !== 'nope-window' || !state.pendingAction) return { state };
    return applyResolvedPending(state, state.pendingAction, rng);
  }

  // --- FAVOR GIVE ---
  if (action.type === 'GIVE_FAVOR_CARD') {
    if (state.phase !== 'favor-give' || state.favorTargetId !== senderPlayerId) {
      return { state, error: 'It is not your turn to give a card.' };
    }
    const giver = state.players.find((p) => p.id === senderPlayerId);
    const receiver = state.players.find((p) => p.id === state.favorFromId);
    if (!giver || !receiver) return { state, error: 'Invalid favor state.' };
    const cardIdx = giver.hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) return { state, error: 'Card not found in your hand.' };
    const chosen = giver.hand[cardIdx];
    const nextPlayers = state.players.map((p) => {
      if (p.id === giver.id) return { ...p, hand: p.hand.filter((_, i) => i !== cardIdx) };
      if (p.id === receiver.id) return { ...p, hand: [...p.hand, chosen] };
      return p;
    });
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        players: nextPlayers,
        phase: 'turn',
        favorFromId: null,
        favorTargetId: null,
        lastBanner: `🤝 ${giver.nickname} gave a card to ${receiver.nickname}.`,
        seq,
      },
      events: [makeEvent(seq, 'FAVOR_DONE', { actorName: giver.nickname, targetName: receiver.nickname })],
    };
  }

  // --- INSERT KITTEN AFTER DEFUSE ---
  if (action.type === 'INSERT_KITTEN') {
    if (state.phase !== 'insert-kitten' || state.insertPlayerId !== senderPlayerId || !state.pendingKittenCard) {
      return { state, error: 'Not inserting an Exploding Kitten right now.' };
    }
    const clampedPos = Math.max(0, Math.min(state.drawPile.length, Math.floor(action.position)));
    const nextDeck = [...state.drawPile];
    nextDeck.splice(clampedPos, 0, state.pendingKittenCard);
    const seq = state.seq + 1;
    const baseState: EkState = {
      ...state,
      drawPile: nextDeck,
      insertPlayerId: null,
      pendingKittenCard: null,
      futureCards: null,
      futureViewerId: null,
      seq,
    };
    const advanced = advanceTurn(baseState);
    const placer = state.players.find((p) => p.id === senderPlayerId);
    return {
      state: {
        ...advanced,
        lastBanner: `🧯 ${placer?.nickname ?? 'Player'} defused & secretly re-buried the Kitten!`,
      },
      events: [
        makeEvent(seq, 'KITTEN_BURIED', {
          actorName: placer?.nickname,
          actorColor: placer?.color,
        }),
      ],
    };
  }

  // --- NORMAL TURN ACTIONS ---
  if (state.phase !== 'turn') {
    return { state, error: 'Finish the current prompt first.' };
  }
  if (!currentPlayer || currentPlayer.id !== senderPlayerId) {
    return { state, error: 'Wait for your turn!' };
  }

  if (action.type === 'PLAY_CARD') {
    const cardIdx = currentPlayer.hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) return { state, error: 'Card not in your hand.' };
    const card = currentPlayer.hand[cardIdx];

    if (
      card.kind !== 'attack' &&
      card.kind !== 'skip' &&
      card.kind !== 'shuffle' &&
      card.kind !== 'future' &&
      card.kind !== 'favor'
    ) {
      return { state, error: 'That card cannot be played alone. Cat cards need a matching pair!' };
    }

    let targetId = action.targetPlayerId;
    if (card.kind === 'favor') {
      const validTargets = state.players.filter(
        (p) => p.isAlive && p.id !== currentPlayer.id && p.hand.length > 0
      );
      if (validTargets.length === 0) {
        return { state, error: 'No opponent has cards to give.' };
      }
      if (!targetId || !validTargets.some((t) => t.id === targetId)) {
        return { state, error: 'Pick an opponent for Favor.' };
      }
    }

    const nextPlayers = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, hand: p.hand.filter((_, i) => i !== cardIdx) } : p
    );
    const meta = EK_CARD_META[card.kind];
    const targetName = targetId
      ? state.players.find((p) => p.id === targetId)?.nickname
      : undefined;
    const pending: EkPendingAction = {
      actorId: currentPlayer.id,
      kind: card.kind,
      targetId,
      label: targetName ? `${meta.label} → ${targetName}` : meta.label,
      isCanceled: false,
      nopeCount: 0,
      passedPlayerIds: [],
    };
    const nextState: EkState = {
      ...state,
      players: nextPlayers,
      discardPile: [card, ...state.discardPile],
      pendingAction: pending,
      seq: state.seq + 1,
    };

    if (eligibleNopers(nextState, pending).length > 0) {
      return {
        state: {
          ...nextState,
          phase: 'nope-window',
          lastBanner: `${currentPlayer.nickname} played ${pending.label} — Nope window open!`,
        },
        events: [makeEvent(nextState.seq, 'CARD_PLAYED', { actorName: currentPlayer.nickname, label: pending.label })],
      };
    }

    return applyResolvedPending(nextState, pending, rng);
  }

  if (action.type === 'PLAY_CAT_PAIR') {
    const [idA, idB] = action.cardIds;
    if (idA === idB) return { state, error: 'Pick 2 different cards of the same cat type.' };
    const cardA = currentPlayer.hand.find((c) => c.id === idA);
    const cardB = currentPlayer.hand.find((c) => c.id === idB);
    if (!cardA || !cardB) return { state, error: 'Cards not found in your hand.' };
    if (cardA.kind !== cardB.kind || !EK_CARD_META[cardA.kind].isCat) {
      return { state, error: 'Select 2 matching Cat cards to steal.' };
    }
    const target = state.players.find(
      (p) => p.isAlive && p.id !== currentPlayer.id && p.id === action.targetPlayerId
    );
    if (!target || target.hand.length === 0) {
      return { state, error: 'Pick an alive opponent with at least 1 card.' };
    }

    const nextPlayers = state.players.map((p) =>
      p.id === currentPlayer.id
        ? { ...p, hand: p.hand.filter((c) => c.id !== idA && c.id !== idB) }
        : p
    );
    const pending: EkPendingAction = {
      actorId: currentPlayer.id,
      kind: 'cat-pair',
      targetId: target.id,
      label: `${EK_CARD_META[cardA.kind].label} Pair → ${target.nickname}`,
      isCanceled: false,
      nopeCount: 0,
      passedPlayerIds: [],
    };
    const nextState: EkState = {
      ...state,
      players: nextPlayers,
      discardPile: [cardA, cardB, ...state.discardPile],
      pendingAction: pending,
      seq: state.seq + 1,
    };

    if (eligibleNopers(nextState, pending).length > 0) {
      return {
        state: {
          ...nextState,
          phase: 'nope-window',
          lastBanner: `${currentPlayer.nickname} played ${pending.label} — Nope window open!`,
        },
        events: [makeEvent(nextState.seq, 'CARD_PLAYED', { actorName: currentPlayer.nickname, label: pending.label })],
      };
    }

    return applyResolvedPending(nextState, pending, rng);
  }

  if (action.type === 'DRAW') {
    if (state.drawPile.length === 0) {
      const advanced = advanceTurn(state);
      return {
        state: {
          ...advanced,
          lastBanner: 'Deck is empty — turn passed.',
        },
      };
    }
    const [drawn, ...restDeck] = state.drawPile;
    const seq = state.seq + 1;

    if (drawn.kind === 'explode') {
      const defuseIdx = currentPlayer.hand.findIndex((c) => c.kind === 'defuse');
      if (defuseIdx !== -1) {
        const defuseCard = currentPlayer.hand[defuseIdx];
        const nextPlayers = state.players.map((p) =>
          p.id === currentPlayer.id
            ? { ...p, hand: p.hand.filter((_, i) => i !== defuseIdx) }
            : p
        );
        return {
          state: {
            ...state,
            players: nextPlayers,
            drawPile: restDeck,
            discardPile: [defuseCard, ...state.discardPile],
            phase: 'insert-kitten',
            insertPlayerId: currentPlayer.id,
            pendingKittenCard: drawn,
            lastBanner: `💣 ${currentPlayer.nickname} drew an Exploding Kitten — DEFUSED! Re-burying it...`,
            seq,
          },
          events: [
            makeEvent(seq, 'DEFUSED', {
              actorName: currentPlayer.nickname,
              actorColor: currentPlayer.color,
            }),
          ],
        };
      }

      // BOOM — eliminated!
      const nextPlayers = state.players.map((p) =>
        p.id === currentPlayer.id ? { ...p, isAlive: false, hand: [] } : p
      );
      const afterBoom: EkState = {
        ...state,
        players: nextPlayers,
        drawPile: restDeck,
        discardPile: [drawn, ...currentPlayer.hand, ...state.discardPile],
        lastBanner: `💥 BOOM! ${currentPlayer.nickname} exploded!`,
        seq,
      };
      const checked = maybeCheckWinner(afterBoom);
      const finalState =
        checked.phase === 'finished' ? checked : advanceTurn(checked, 1);
      return {
        state: finalState,
        events: [
          makeEvent(seq, 'EXPLODED', {
            actorName: currentPlayer.nickname,
            actorColor: currentPlayer.color,
          }),
        ],
      };
    }

    // Safe draw!
    const nextPlayers = state.players.map((p) =>
      p.id === currentPlayer.id ? { ...p, hand: [...p.hand, drawn] } : p
    );
    const baseState: EkState = {
      ...state,
      players: nextPlayers,
      drawPile: restDeck,
      seq,
    };
    const advanced = advanceTurn(baseState);
    return {
      state: {
        ...advanced,
        lastBanner: `${currentPlayer.nickname} drew safely (${restDeck.length} cards left).`,
      },
      events: [
        makeEvent(seq, 'SAFE_DRAW', {
          actorName: currentPlayer.nickname,
          actorColor: currentPlayer.color,
        }),
      ],
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectEkForPlayer(state: EkState, playerId: string): EkPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const current = state.players[state.currentTurnIndex];
  const canINope =
    state.phase === 'nope-window' &&
    state.pendingAction !== null &&
    eligibleNopers(state, state.pendingAction).includes(playerId);
  const haveIPassedNope =
    state.phase === 'nope-window' &&
    state.pendingAction !== null &&
    state.pendingAction.passedPlayerIds.includes(playerId);

  return {
    config: state.config,
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      isAlive: p.isAlive,
    })),
    currentTurnPlayerId: state.phase === 'finished' ? null : current?.id ?? null,
    turnsRemaining: state.turnsRemaining,
    drawPileCount: state.drawPile.length,
    kittenCount: state.drawPile.filter((c) => c.kind === 'explode').length,
    topDiscard: state.discardPile[0] ?? null,
    discardCount: state.discardPile.length,
    myHand: me ? me.hand : [],
    myFutureCards: state.futureViewerId === playerId ? state.futureCards : null,
    pendingAction: state.pendingAction,
    canINope,
    haveIPassedNope,
    favorFromId: state.favorFromId,
    favorTargetId: state.favorTargetId,
    insertPlayerId: state.insertPlayerId,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getEkCurrentTurnPlayerId(state: EkState): string | null {
  if (state.phase === 'finished') return null;
  if (state.phase === 'favor-give') return state.favorTargetId;
  if (state.phase === 'insert-kitten') return state.insertPlayerId;
  if (state.phase === 'nope-window' && state.pendingAction) {
    const waiting = eligibleNopers(state, state.pendingAction).filter(
      (id) => !state.pendingAction!.passedPlayerIds.includes(id)
    );
    return waiting[0] ?? state.players[state.currentTurnIndex]?.id ?? null;
  }
  return state.players[state.currentTurnIndex]?.id ?? null;
}

export function getEkBotMove(state: EkState, botId: string): EkAction | null {
  if (state.phase === 'finished') return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.isAlive) return null;

  if (state.phase === 'nope-window' && state.pendingAction) {
    const canNope = eligibleNopers(state, state.pendingAction).includes(botId);
    if (!canNope || state.pendingAction.passedPlayerIds.includes(botId)) return null;
    // Nope if targeted by Favor/Cat Pair or occasionally on Attack
    const targeted = state.pendingAction.targetId === botId;
    if (targeted && !state.pendingAction.isCanceled && Math.random() < 0.65) {
      return { type: 'NOPE' };
    }
    return { type: 'PASS_NOPE' };
  }

  if (state.phase === 'favor-give' && state.favorTargetId === botId) {
    if (bot.hand.length === 0) return null;
    // Give away a cat card first, never Defuse if avoidable
    const priority = [...bot.hand].sort((a, b) => {
      const score = (k: EkCardKind) =>
        k === 'defuse' ? 10 : k === 'nope' ? 7 : k === 'attack' || k === 'skip' ? 5 : 1;
      return score(a.kind) - score(b.kind);
    });
    return { type: 'GIVE_FAVOR_CARD', cardId: priority[0].id };
  }

  if (state.phase === 'insert-kitten' && state.insertPlayerId === botId) {
    const pos = Math.floor(Math.random() * (state.drawPile.length + 1));
    return { type: 'INSERT_KITTEN', position: pos };
  }

  if (state.phase !== 'turn') return null;
  if (state.players[state.currentTurnIndex]?.id !== botId) return null;

  const danger = state.drawPile.length > 0
    ? state.drawPile.filter((c) => c.kind === 'explode').length / state.drawPile.length
    : 0;

  // If bot peeked and top card is a Kitten, try to avoid drawing it!
  const knowsTopIsKitten =
    state.futureViewerId === botId && state.futureCards?.[0]?.kind === 'explode';

  if (knowsTopIsKitten || danger >= 0.45) {
    const escape = bot.hand.find((c) => c.kind === 'skip')
      || bot.hand.find((c) => c.kind === 'attack')
      || bot.hand.find((c) => c.kind === 'shuffle');
    if (escape) return { type: 'PLAY_CARD', cardId: escape.id };
  }

  // Occasionally play See Future when not already peeking
  const futureCard = bot.hand.find((c) => c.kind === 'future');
  if (futureCard && state.futureViewerId !== botId && Math.random() < 0.35) {
    return { type: 'PLAY_CARD', cardId: futureCard.id };
  }

  // Occasionally play a matching cat pair to steal
  const catGroups = new Map<EkCardKind, EkCard[]>();
  for (const c of bot.hand) {
    if (EK_CARD_META[c.kind].isCat) {
      catGroups.set(c.kind, [...(catGroups.get(c.kind) ?? []), c]);
    }
  }
  const targets = state.players.filter((p) => p.isAlive && p.id !== botId && p.hand.length > 0);
  if (targets.length > 0 && Math.random() < 0.35) {
    for (const [, cards] of catGroups) {
      if (cards.length >= 2) {
        const tgt = targets[Math.floor(Math.random() * targets.length)];
        return { type: 'PLAY_CAT_PAIR', cardIds: [cards[0].id, cards[1].id], targetPlayerId: tgt.id };
      }
    }
  }

  return { type: 'DRAW' };
}

export function formatEkLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((evt) => {
    const p = (evt.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    const actorColor = p.actorColor as string | undefined;
    switch (evt.type) {
      case 'EXPLODED':
        return {
          id: evt.id,
          text: `💥 ${actor ?? 'Player'} exploded!`,
          tone: 'danger',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'DEFUSED':
        return {
          id: evt.id,
          text: `🧯 ${actor ?? 'Player'} defused an Exploding Kitten!`,
          tone: 'success',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'ATTACK':
        return {
          id: evt.id,
          text: `⚡ ${actor ?? 'Player'} attacked ${p.victimName ?? 'next'} (${p.turns} turns)`,
          tone: 'warning',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'NOPE':
        return {
          id: evt.id,
          text: p.canceled
            ? `🛑 ${actor ?? 'Player'} played NOPE!`
            : `🔥 ${actor ?? 'Player'} countered with YUP!`,
          tone: 'warning',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'ACTION_NOPED':
        return {
          id: evt.id,
          text: `🛑 ${p.label ?? 'Action'} was canceled`,
          tone: 'info',
          timestamp: evt.timestamp,
        };
      case 'CAT_STEAL':
        return {
          id: evt.id,
          text: `🐱 ${actor ?? 'Player'} stole a card from ${p.targetName ?? 'rival'}`,
          tone: 'info',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'SHUFFLE':
        return {
          id: evt.id,
          text: `🔀 ${actor ?? 'Player'} shuffled the deck`,
          tone: 'neutral',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'FUTURE':
        return {
          id: evt.id,
          text: `🔮 ${actor ?? 'Player'} peeked at the top 3 cards`,
          tone: 'info',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      case 'SAFE_DRAW':
        return {
          id: evt.id,
          text: `🃏 ${actor ?? 'Player'} drew safely`,
          tone: 'neutral',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
      default:
        return {
          id: evt.id,
          text: `${actor ?? 'Player'}: ${evt.type}`,
          tone: 'neutral',
          actorName: actor,
          actorColor,
          timestamp: evt.timestamp,
        };
    }
  });
}

