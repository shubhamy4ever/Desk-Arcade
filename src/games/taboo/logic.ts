import { TABOO_PACKS, type TabooCard } from '../../data/party-packs/partyPacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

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
  turnDeadline: number;
  scores: [number, number];
  clues: string[];
  history: Array<{ word: string; outcome: 'got-it' | 'buzzed' | 'pass' }>;
  lastBanner: string;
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
  const players = roomPlayers.map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    team: (i % 2) as 0 | 1,
  }));
  return {
    config: safe,
    deck,
    currentCard,
    players,
    giverIndex: 0,
    turnDeadline: Date.now() + safe.timerSec * 1000,
    scores: [0, 0],
    clues: [],
    history: [],
    lastBanner: `${players[0]?.nickname ?? 'Clue-giver'} (Team A) starts! First team to 10 wins.`,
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
): { state: TabooState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const giver = state.players[state.giverIndex];
  const sender = state.players.find((p) => p.id === senderPlayerId);
  if (!sender) return { state, error: 'Unknown player.' };
  const seq = state.seq + 1;
  const now = Date.now();

  if (action.type === 'SEND_CLUE') {
    if (sender.id !== giver.id) return { state, error: 'Only the clue-giver sends clues.' };
    const clean = action.text.trim().slice(0, 100);
    if (!clean) return { state, error: 'Type a clue first.' };
    const hit = containsForbidden(clean, state.currentCard);
    if (hit) {
      // IMPORTANT: Do NOT set `error` here or hostEngine discards the penalty & card skip!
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
          lastBanner: `🚨 AUTO-BUZZ! "${hit}" is forbidden (−1 pt) — next card drawn!`,
          seq,
        },
        events: [{ id: `tab_${seq}_abuz`, type: 'BUZZ', payload: { message: `AUTO-BUZZ on "${hit}" (−1 pt)` }, timestamp: now }],
      };
    }
    return {
      state: {
        ...state,
        clues: [...state.clues, clean],
        lastBanner: `${giver.nickname}: "${clean}"`,
        seq,
      },
      events: [{ id: `tab_${seq}_clue`, type: 'CLUE', payload: { message: `${giver.nickname} sent clue` }, timestamp: now }],
    };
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
        lastBanner: `🚨 ${sender.nickname} BUZZED "${state.currentCard.word}" (−1 pt)!`,
        seq,
      },
      events: [{ id: `tab_${seq}_buz`, type: 'BUZZ', payload: { message: `${sender.nickname} BUZZED (−1 pt)` }, timestamp: now }],
    };
  }

  if (action.type === 'GOT_IT') {
    if (sender.team !== giver.team) return { state, error: 'Only the clue-giver’s team can mark Got It.' };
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
        lastBanner: won
          ? `🏆 Team ${giver.team === 0 ? 'A' : 'B'} wins Taboo!`
          : `✅ Got "${state.currentCard.word}"! (+1 Team ${giver.team === 0 ? 'A' : 'B'})`,
        winnerId: won ? giver.id : null,
        seq,
      },
      events: [{ id: `tab_${seq}_got`, type: 'GOT_IT', payload: { message: `Team ${giver.team === 0 ? 'A' : 'B'} got "${state.currentCard.word}" (+1)` }, timestamp: now }],
    };
  }

  if (action.type === 'PASS') {
    if (sender.id !== giver.id && sender.team !== giver.team) {
      return { state, error: 'Only the active team can pass.' };
    }
    const next = drawNextCard(state);
    return {
      state: {
        ...state,
        deck: next.deck,
        currentCard: next.card,
        clues: [],
        history: [...state.history, { word: state.currentCard.word, outcome: 'pass' }],
        lastBanner: `⏭️ Skipped "${state.currentCard.word}"`,
        seq,
      },
      events: [{ id: `tab_${seq}_pass`, type: 'PASS', payload: { message: `Passed "${state.currentCard.word}"` }, timestamp: now }],
    };
  }

  // NEXT_TURN
  const next = drawNextCard(state);
  const nextIndex = (state.giverIndex + 1) % state.players.length;
  const nextGiver = state.players[nextIndex];
  return {
    state: {
      ...state,
      deck: next.deck,
      currentCard: next.card,
      clues: [],
      giverIndex: nextIndex,
      turnDeadline: now + state.config.timerSec * 1000,
      lastBanner: `🔄 Next turn: ${nextGiver.nickname} (Team ${nextGiver.team === 0 ? 'A' : 'B'})!`,
      seq,
    },
    events: [{ id: `tab_${seq}_turn`, type: 'NEXT_TURN', payload: { message: `Next giver: ${nextGiver.nickname}` }, timestamp: now }],
  };
}

export function projectTaboo(state: TabooState, playerId: string) {
  const giver = state.players[state.giverIndex];
  const me = state.players.find((p) => p.id === playerId);
  const canSeeCard = me?.id === giver.id || (me && me.team !== giver.team);
  return {
    config: state.config,
    giverId: giver.id,
    giverName: giver.nickname,
    giverTeam: giver.team,
    turnDeadline: state.turnDeadline,
    canSeeCard: Boolean(canSeeCard),
    currentCard: canSeeCard ? state.currentCard : null,
    players: state.players,
    scores: state.scores,
    clues: state.clues,
    history: state.history.slice(-8),
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function formatTabooLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return {
      id: e.id,
      text: String(p.message || e.type),
      tone: e.type === 'BUZZ' ? 'danger' : e.type === 'GOT_IT' ? 'success' : e.type === 'PASS' ? 'warning' : 'info',
      timestamp: e.timestamp,
    };
  });
}
