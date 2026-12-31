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
  mismatchLockUntilMs: number;
  knownByBot: Record<string, Array<{ idx: number; icon: string }>>; // bot memory buffer
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number; team: 0 | 1 }>;
  turnIndex: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type MemoryCardsAction =
  | { type: 'FLIP'; index: number }
  | { type: 'HIDE_MISMATCH' };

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
    mismatchLockUntilMs: 0,
    knownByBot: {},
    players: roomPlayers.slice(0, 4).map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      team: (i % 2) as 0 | 1,
    })),
    turnIndex: 0,
    lastBanner: 'Flip 2 cards — matching pairs score +1 and grant another turn!',
    winnerId: null,
    seq: 0,
  };
}

function recordSighting(
  knownByBot: MemoryCardsState['knownByBot'],
  players: MemoryCardsState['players'],
  idx: number,
  icon: string
): MemoryCardsState['knownByBot'] {
  const next = { ...knownByBot };
  for (const p of players) {
    const list = (next[p.id] || []).filter((x) => x.idx !== idx);
    list.push({ idx, icon });
    next[p.id] = list.slice(-14); // keep up to smart capacity
  }
  return next;
}

export function reduceMemoryCards(
  state: MemoryCardsState,
  action: MemoryCardsAction,
  senderPlayerId: string
): { state: MemoryCardsState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'HIDE_MISMATCH') {
    if (state.revealed.length !== 2) return { state };
    const nextTurn = (state.turnIndex + 1) % state.players.length;
    return {
      state: {
        ...state,
        revealed: [],
        mismatchLockUntilMs: 0,
        turnIndex: nextTurn,
        lastBanner: `${state.players[nextTurn]?.nickname}'s turn!`,
        seq: state.seq + 1,
      },
    };
  }

  const cur = state.players[state.turnIndex];
  if (!cur || cur.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  if (state.revealed.length === 2) return { state, error: 'Cards closing — wait a moment.' };
  const card = state.cards[action.index];
  if (!card || card.matched || state.revealed.includes(action.index)) {
    return { state, error: 'Card already flipped.' };
  }

  const knownByBot = recordSighting(state.knownByBot, state.players, action.index, card.icon);
  const revealed = [...state.revealed, action.index];

  if (revealed.length < 2) {
    return {
      state: { ...state, revealed, knownByBot, seq: state.seq + 1 },
    };
  }

  const [a, b] = revealed;
  const isMatch = state.cards[a].icon === state.cards[b].icon;
  if (!isMatch) {
    return {
      state: {
        ...state,
        revealed,
        knownByBot,
        mismatchLockUntilMs: Date.now() + 950,
        lastBanner: 'No match — memorize both positions!',
        seq: state.seq + 1,
      },
    };
  }

  const cards = state.cards.map((c, idx) =>
    idx === a || idx === b ? { ...c, matched: true, matchedBy: cur.id } : c
  );
  const players = state.players.map((p) =>
    p.id === cur.id ? { ...p, score: p.score + 1 } : p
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

  return {
    state: {
      ...state,
      cards,
      revealed: [],
      knownByBot,
      players,
      lastBanner: `✨ MATCH! ${cur.nickname} found ${state.cards[a].icon} (+1 & extra turn!)`,
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function getMemoryBotAction(
  state: MemoryCardsState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): MemoryCardsAction | null {
  if (state.winnerId) return null;
  if (state.revealed.length === 2) return { type: 'HIDE_MISMATCH' };
  if (state.players[state.turnIndex]?.id !== botId) return null;

  const hidden = state.cards
    .map((c, idx) => ({ c, idx }))
    .filter((x) => !x.c.matched && !state.revealed.includes(x.idx));
  if (hidden.length === 0) return null;

  const cap = difficulty === 'smart' ? 14 : difficulty === 'normal' ? 7 : 3;
  const mem = (state.knownByBot[botId] || [])
    .slice(-cap)
    .filter((m) => !state.cards[m.idx].matched && !state.revealed.includes(m.idx));

  // If 1 card is flipped, check memory for its exact match!
  if (state.revealed.length === 1) {
    const firstIcon = state.cards[state.revealed[0]].icon;
    const hit = mem.find((m) => m.icon === firstIcon);
    if (hit) return { type: 'FLIP', index: hit.idx };
  }

  // Otherwise check for any known pair in memory
  for (let i = 0; i < mem.length; i++) {
    for (let j = i + 1; j < mem.length; j++) {
      if (mem[i].icon === mem[j].icon) {
        return { type: 'FLIP', index: mem[i].idx };
      }
    }
  }

  return { type: 'FLIP', index: hidden[Math.floor(Math.random() * hidden.length)].idx };
}

export function projectMemoryCards(state: MemoryCardsState) {
  return {
    config: state.config,
    revealed: state.revealed,
    mismatchLockUntilMs: state.mismatchLockUntilMs,
    players: state.players,
    turnIndex: state.turnIndex,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    cards: state.cards.map((c, idx) => ({
      matched: c.matched,
      matchedBy: c.matchedBy,
      icon: c.matched || state.revealed.includes(idx) ? c.icon : null,
    })),
  };
}
