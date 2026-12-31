import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export interface MemoryCardsConfig {
  gridSize: '4x4' | '6x4';
  teams2v2: boolean;
}

export const DEFAULT_MEMORY_CONFIG: MemoryCardsConfig = { gridSize: '4x4', teams2v2: false };

const ICONS = ['🔥', '⚡', '💎', '🚀', '🎯', '🌟', '🍀', '🐙', '🎸', '🍕', '🦊', '🏆'];

export interface MemoryCardsState {
  config: MemoryCardsConfig;
  cards: Array<{ icon: string; matched: boolean; matchedBy: string | null }>;
  revealed: number[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number; team: 0 | 1 }>;
  turnIndex: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type MemoryCardsAction = { type: 'FLIP'; index: number };

export function createInitialMemoryState(
  roomPlayers: RoomPlayer[],
  config: MemoryCardsConfig = DEFAULT_MEMORY_CONFIG,
  rng: () => number = Math.random
): MemoryCardsState {
  const safe = { ...DEFAULT_MEMORY_CONFIG, ...config };
  const pairCount = safe.gridSize === '6x4' ? 12 : 8;
  const deck = [...ICONS.slice(0, pairCount), ...ICONS.slice(0, pairCount)];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    config: safe,
    cards: deck.map((icon) => ({ icon, matched: false, matchedBy: null })),
    revealed: [],
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      team: (i % 2) as 0 | 1,
    })),
    turnIndex: 0,
    lastBanner: 'Flip 2 cards — matching pairs score +1 and grant an extra turn!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceMemoryCards(
  state: MemoryCardsState,
  action: MemoryCardsAction,
  senderPlayerId: string
): { state: MemoryCardsState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const cur = state.players[state.turnIndex];
  if (!cur || cur.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  const card = state.cards[action.index];
  if (!card || card.matched || state.revealed.includes(action.index)) {
    return { state, error: 'Card already flipped.' };
  }

  // If 2 mismatched cards were showing, clear them on the new flip
  const baseRevealed = state.revealed.length === 2 ? [] : state.revealed;
  const revealed = [...baseRevealed, action.index];

  if (revealed.length < 2) {
    return {
      state: {
        ...state,
        revealed,
        seq: state.seq + 1,
      },
    };
  }

  const [a, b] = revealed;
  const isMatch = state.cards[a].icon === state.cards[b].icon;
  const cards = state.cards.map((c, idx) =>
    isMatch && (idx === a || idx === b) ? { ...c, matched: true, matchedBy: cur.id } : c
  );
  const players = state.players.map((p) =>
    p.id === cur.id && isMatch ? { ...p, score: p.score + 1 } : p
  );
  const allMatched = cards.every((c) => c.matched);
  let winnerId: string | null = null;
  if (allMatched) {
    if (state.config.teams2v2 && players.length >= 4) {
      const t0 = players.filter((p) => p.team === 0).reduce((s, p) => s + p.score, 0);
      const t1 = players.filter((p) => p.team === 1).reduce((s, p) => s + p.score, 0);
      winnerId = players.find((p) => p.team === (t0 >= t1 ? 0 : 1))?.id ?? players[0].id;
    } else {
      winnerId = [...players].sort((x, y) => y.score - x.score)[0]?.id ?? null;
    }
  }
  const nextTurn = isMatch ? state.turnIndex : (state.turnIndex + 1) % players.length;

  return {
    state: {
      ...state,
      cards,
      revealed: isMatch ? [] : revealed,
      players,
      turnIndex: winnerId ? state.turnIndex : nextTurn,
      lastBanner: isMatch
        ? `✨ MATCH! ${cur.nickname} found ${state.cards[a].icon} (+1 & extra turn!)`
        : `No match — ${players[nextTurn]?.nickname}'s turn.`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getMemoryBotAction(
  state: MemoryCardsState,
  botId: string,
  _difficulty: BotDifficulty = 'normal'
): MemoryCardsAction | null {
  if (state.winnerId || state.players[state.turnIndex]?.id !== botId) return null;
  const hidden = state.cards
    .map((c, idx) => ({ c, idx }))
    .filter((x) => !x.c.matched && !state.revealed.includes(x.idx));
  if (hidden.length === 0) return null;
  return { type: 'FLIP', index: hidden[Math.floor(Math.random() * hidden.length)].idx };
}

export function projectMemoryCards(state: MemoryCardsState) {
  return {
    ...state,
    cards: state.cards.map((c, idx) => ({
      matched: c.matched,
      matchedBy: c.matchedBy,
      icon: c.matched || state.revealed.includes(idx) ? c.icon : null,
    })),
  };
}

