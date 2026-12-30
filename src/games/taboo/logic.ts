import { TABOO_PACKS, type TabooCard } from '../../data/party-packs/partyPacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface TabooConfig {
  packName: string;
  mode: 'voice' | 'silent';
  timerSec: 45 | 60 | 90;
}

export const DEFAULT_TABOO_CONFIG: TabooConfig = {
  packName: 'General',
  mode: 'silent',
  timerSec: 60,
};

export interface TabooState {
  config: TabooConfig;
  deck: TabooCard[];
  currentCard: TabooCard;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1 }>;
  giverIndex: number;
  scores: [number, number];
  clues: string[];
  history: Array<{ word: string; outcome: 'got-it' | 'buzzed' | 'pass' }>;
  winnerId: string | null;
  seq: number;
}

export type TabooAction =
  | { type: 'SEND_CLUE'; text: string }
  | { type: 'GOT_IT' }
  | { type: 'BUZZ' }
  | { type: 'PASS' }
  | { type: 'NEXT_TURN' };

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function containsForbidden(clue: string, card: TabooCard): string | null {
  const words = clue.toLowerCase().split(/\s+/).map(normalize).filter(Boolean);
  const target = normalize(card.word);
  for (const w of words) {
    if (w === target || (target.length >= 4 && w.includes(target))) return card.word;
    for (const f of card.forbidden) {
      const fn = normalize(f);
      if (w === fn || (fn.length >= 4 && w.startsWith(fn.slice(0, 4)))) return f;
    }
  }
  return null;
}

export function createInitialTabooState(
  roomPlayers: RoomPlayer[],
  config: TabooConfig = DEFAULT_TABOO_CONFIG,
  rng: () => number = Math.random
): TabooState {
  const safe = { ...DEFAULT_TABOO_CONFIG, ...config };
  const list = TABOO_PACKS[safe.packName] || TABOO_PACKS.General;
  const deck = shuffleCards(list, rng);
  const currentCard = deck.pop()!;
  return {
    config: safe,
    deck,
    currentCard,
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
    })),
    giverIndex: 0,
    scores: [0, 0],
    clues: [],
    history: [],
    winnerId: null,
    seq: 0,
  };
}

function drawNextCard(state: TabooState): { deck: TabooCard[]; card: TabooCard } {
  const list = TABOO_PACKS[state.config.packName] || TABOO_PACKS.General;
  const deck = state.deck.length > 0 ? [...state.deck] : shuffleCards(list);
  return { deck, card: deck.pop()! };
}

export function reduceTaboo(
  state: TabooState,
  action: TabooAction,
  senderPlayerId: string
): { state: TabooState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const giver = state.players[state.giverIndex];
  const sender = state.players.find((p) => p.id === senderPlayerId);
  if (!sender) return { state, error: 'Unknown player.' };

  if (action.type === 'SEND_CLUE') {
    if (sender.id !== giver.id) return { state, error: 'Only the clue-giver sends clues.' };
    const hit = containsForbidden(action.text, state.currentCard);
    if (hit) {
      const next = drawNextCard(state);
      const scores: [number, number] = [...state.scores];
      scores[giver.team] = Math.max(0, scores[giver.team] - 1);
      return {
        state: {
          ...state,
          scores,
          deck: next.deck,
          currentCard: next.card,
          clues: [],
          history: [...state.history, { word: `${state.currentCard.word} (auto-buzz: ${hit})`, outcome: 'buzzed' }],
          seq: state.seq + 1,
        },
        error: `TABOO! Clue used forbidden word "${hit}" (−1 pt).`,
      };
    }
    return { state: { ...state, clues: [...state.clues, action.text.trim()], seq: state.seq + 1 } };
  }

  if (action.type === 'BUZZ') {
    if (sender.team === giver.team) return { state, error: 'Only the opposing team can BUZZ.' };
    const next = drawNextCard(state);
    const scores: [number, number] = [...state.scores];
    scores[giver.team] = Math.max(0, scores[giver.team] - 1);
    return {
      state: {
        ...state,
        scores,
        deck: next.deck,
        currentCard: next.card,
        clues: [],
        history: [...state.history, { word: state.currentCard.word, outcome: 'buzzed' }],
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'GOT_IT') {
    const next = drawNextCard(state);
    const scores: [number, number] = [...state.scores];
    scores[giver.team] += 1;
    const won = scores[giver.team] >= 10;
    return {
      state: {
        ...state,
        scores,
        deck: next.deck,
        currentCard: next.card,
        clues: [],
        history: [...state.history, { word: state.currentCard.word, outcome: 'got-it' }],
        winnerId: won ? giver.id : null,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'PASS') {
    const next = drawNextCard(state);
    return {
      state: {
        ...state,
        deck: next.deck,
        currentCard: next.card,
        clues: [],
        history: [...state.history, { word: state.currentCard.word, outcome: 'pass' }],
        seq: state.seq + 1,
      },
    };
  }

  // NEXT_TURN
  const next = drawNextCard(state);
  return {
    state: {
      ...state,
      deck: next.deck,
      currentCard: next.card,
      clues: [],
      giverIndex: (state.giverIndex + 1) % state.players.length,
      seq: state.seq + 1,
    },
  };
}

export function projectTaboo(state: TabooState, playerId: string) {
  const giver = state.players[state.giverIndex];
  const me = state.players.find((p) => p.id === playerId);
  const canSeeCard = me?.id === giver.id || (me && me.team !== giver.team);
  return {
    config: state.config,
    giverId: giver.id,
    giverTeam: giver.team,
    canSeeCard: Boolean(canSeeCard),
    currentCard: canSeeCard ? state.currentCard : null,
    players: state.players,
    scores: state.scores,
    clues: state.clues,
    history: state.history.slice(-8),
    winnerId: state.winnerId,
  };
}

